import {
  Application, BaseTexture, BLEND_MODES, Container, Graphics, SCALE_MODES, Sprite, TilingSprite, Texture, type DisplayObject,
} from 'pixi.js';
import {
  BIOMES, FIRE, MATERIALS, WORLD, burntAt, chunkKey, classifyBiome, fireDistance, fireEdgeAt, fireHeatingAt, fireShape,
  fireSignature, generateChunk,
  FAUNA, FAUNA_SPECIES, faunaIndex, faunaSignature, facingToward, grazeLoss, groundShapeOf, groundSignature,
  heapBaseM,
  heightAt, heightWith, herdAt, herdLand, herdsNear, latitudeAt, lossAt, pickIndex, pickSignature, pickedIn, smoothstep,
  tileAt, waterAt, weatherAt, worldTime,
  type Chunk, type ClimateForcing, type FaunaMark, type FaunaSpecies, type Fire, type GroundShift, type Herd,
  type HerdLand, type PickMark, type SpawnPoint, type Tile, type Weather,
  type WorldClock, type Ephemeris, type BiomeId, type MaterialId,
  type TechniqueView,
} from '@ais/world';
import { Art, buildTextures, isSnowyBiome, waterTint, GROUND_VARIANTS, SHADOW_RADIUS, type TextureAsset } from './textures';
import { FLAME_REPAINT_MS, SCAR_CHUNKS_PER_FRAME, burnPaintDue } from './burn';
import { SCAR, charGround, faceTint, groundTint, scarDecals, type ScarTileInput } from './scar';
import { groundWash, pickClearDue, pickPaintDue, visibleMarks } from './pick';
import { DEFAULT_ZOOM, DEPTH_LAYERS, DEPTH_PER_TILE, GROUND_ANCHOR_Y, HUMAN_HEIGHT_PX, TILE_W, TILE_H, LEVEL_PX, ZOOM_LEVELS, bodyScreenPx, clampZoom, defaultZoomFor, depthOf, groundRunToScreen, isOverviewZoom, isoX, isoY, screenToTileLevelled, type ZoomLevel } from './iso';
import { PEOPLE_CLUSTER_TILES, peopleAnchors, type PeopleAnchor } from './people';
import { SHADOW_MIN_LENGTH, deckShadow, skyLight, skyState, skyWarpBlend, type SkyPhase, type SkyState } from './sky';
import { NIGHT_HAZE_RGB, nightHaze, nightVeil, stormVeil } from './grade';
import { veilRect } from './veilrect';
import { coverOf, coverTint, faceTone } from './face';
import { hillshade, hillshadeRange, lightRun, slopeShade } from './hillshade';
import { CLOUD_LAYER, cloudSpots, cloudTint, wrapInTorus, type CloudSpot } from './clouds';
import {
  DROPS_MAX, FLAKES_MAX, HAIL_FALL_PX_S, RAIN_ALPHA_MAX, RAIN_FALL_PX_S, SNOW_ALPHA_MAX,
  SNOW_FALL_PX_S, SPLASHES_MAX, SPLASH_LIFE_MS, dropsFor, flakesFor, groundSheen, precipLook,
  rainLean, rainStrength, scatter, snowDrift, snowStrength, splashesFor,
} from './precip';
import { BOULDER_FOOT_RADIUS, ROCK_SHADOW_FLATTEN, ROCK_SHADOW_STRETCH, TREE_SHADOW_FLATTEN, TREE_SHADOW_STRETCH, objectShadowPose } from './boulder';
import { heapFrame, heapShadowFrame, paintHeap, paintHeapShadow } from './structureart';
import { seedAt, treeFrame, treeScale, treeSpecimen, undergrowthCount } from './flora';
import { followStep } from './follow';
import { FPS_DEFAULT, createFrameMeter, fpsValue, tickerMaxFPS } from './framerate';
import { decayAlpha, decaySinkPx, decayTint } from './decay';
import { fireAt, forcingAt, orderAt, shiftAt, type WorldHit } from './hit';
import { bodyFrame, bodyKey, paintBody, paintBodyFootprint, poseFor, standingShadow, type BodyLook, type BodyPose } from './bodysprite';
import { animalFrame, animalView, paintAnimal, type AnimalLook, type AnimalView } from './faunaart';
import type { CampView, FaunaMarkView, OrderView, StructureView } from '../types';
import { mapLight, mapTexelFor, paintChunkMap, type ChunkMap, type MapLight } from './farmap';
import {
  BUILD_BUDGET_MS, KEEP_PX, MAX_ARRIVED, MAX_INFLIGHT, MIN_CHUNK_CACHE, PREFETCH_PX,
  candidateChunks, chunkScreenBox, overlaps, type Box,
} from './stream';

const CHUNK = WORLD.CHUNK_TILES;
/**
 * How thick the ground cover is on this patch of meadow, 0..1.
 *
 * One dice per seven-by-seven tiles: cover thins out and thickens back the way
 * grass does, instead of one sprite on every tile of the screen — the uniform
 * sprinkle of four repeated shapes is what made the meadow look printed. It is
 * a pure function of the tile coordinates, so the same patch grows the same way
 * on every client and in every replay.
 */
function patchDensity(x: number, y: number): number {
  const ix = Math.floor(x / 7);
  const iy = Math.floor(y / 7);
  let h = Math.imul(ix * 374761393 + iy * 668265263, 1274126177);
  h ^= h >>> 13;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/**
 * What a heap record *is*, for the renderer's diff: its footprint, its height,
 * its substance and where it stands. Two polls carrying the same heap share a
 * signature and the sprite is kept; a heap that changed needs a new silhouette.
 */
function heapSignature(v: StructureView): string {
  // The base is derived from the mass and the bulk, so the signature carries
  // both: a heap whose mass or density changed is a different heap to draw.
  return `${v.matterKg}|${v.densityKgM3 ?? ''}|${v.heightM.toFixed(3)}|${v.material ?? ''}|${v.x}|${v.y}`;
}

/** Degrees of sun azimuth change that justify repainting the overview maps. */
const MAP_REPAINT_DEGREES = 12;
/**
 * How far the camera may travel before the air it draws is re-sampled at once
 * instead of being eased across (`snapWeather`). A follow walks a body a few
 * tiles, a pan walks the map; a jump — the chronicle's "centre on this place", a
 * spawn, a screenshot — is a different sky.
 */
const WEATHER_SNAP_TILES = 8;
/**
 * How often the drawn weather re-reads the sky of its own place, in wall-clock
 * milliseconds of the renderer (not simulated minutes: it is a smoothing clock).
 * The simulated weather moves on the scale of minutes, so nine tenths of a
 * second is finer than the state it follows; a camera that *arrives* somewhere
 * else does not wait for it (`snapWeather`).
 */
const WEATHER_REFRESH_MS = 900;
/**
 * How often the plants on screen are re-read for the herd grazing them, in
 * wall-clock milliseconds of the renderer.
 *
 * Grazing is a slow fact — a herd walks a few tiles an hour — but a pan asks for
 * the herds of a new country eight times a second, and walking every plant of
 * nine chunks that often is what makes a drag stutter. At 400 ms a herd that
 * arrives under the camera reads within the same frame or the next, and a long
 * pan costs two sweeps a second instead of sixty.
 */
const GRAZE_SWEEP_MS = 400;
/**
 * How far the ground's wetness may drift before the visible tiles are re-lit.
 *
 * The shadow pass repaints the ground every twelve seconds of wall clock; a
 * shower moves the sheen faster than that, and a quarter of it arriving in one
 * step reads as the meadow being switched rather than soaked. At 0.04 a
 * transition re-lights the ground a few times and a settled sky never does.
 */
const WET_RELIGHT_STEP = 0.04;
/** A colour in 0..255 per channel, as PixiJS wants it. */
function rgbOf(c: readonly [number, number, number]): number {
  return (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);
}
/** A press that travels further than this is a drag, not a tap. */
const TAP_SLOP_PX = 8;
/** Two taps closer than this in time and space are a double tap. */
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_RADIUS_PX = 24;
/**
 * A finger held still this long asks the world what is under it.
 *
 * The gesture a phone has instead of the right button: a press that does not
 * travel, long enough that it cannot be a tap and is not yet a walk of the hand.
 * It is short enough to feel immediate and long enough that a slow tap does not
 * open the menu by accident.
 */
const LONG_PRESS_MS = 460;
/** A finger that slides further than this was dragging, not holding. */
const LONG_PRESS_SLOP_PX = 10;

/**
 * Turn a painted chunk map into the single sprite that stands for that chunk in
 * the overview band. LINEAR: the map is a downscaled image, not pixel art.
 */
function mapSprite(map: ChunkMap): Sprite | null {
  const canvas = document.createElement('canvas');
  canvas.width = map.width;
  canvas.height = map.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(new ImageData(map.data, map.width, map.height), 0, 0);
  const tex = Texture.from(canvas);
  tex.baseTexture.scaleMode = SCALE_MODES.LINEAR;
  const sprite = new Sprite(tex);
  sprite.anchor.set(0, 0);
  sprite.position.set(map.x, map.y);
  // The scale is exact: one texel is `map.texel` world px, no more. The old
  // 0.6 % "hair of overlap" stretched every chunk about its own corner, which
  // moved the content of a chunk up to 12 world px off the tiles it paints — a
  // body zoomed out stood beside its own ground (s89, the owner's report). The
  // diamond of one chunk meets the next along the same line the tiles do; the
  // linear filter has the one-texel bleed of `bleed` to sample at the edge.
  sprite.scale.set(map.texel);
  return sprite;
}

/**
 * The map is drawn by a 2D sprite pipeline over WebGL2. If the browser hands back
 * a software rasteriser (headless CI, a blocklisted driver) the world still
 * renders, but at a fraction of the frame rate; the backend is therefore named in
 * the diagnostics instead of being guessed. A Canvas2D or `(software)` line here
 * is the observable form of "the GPU is not being used".
 */
function describeRenderer(app: Application): string {
  const r = app.renderer as unknown as { gl?: WebGL2RenderingContext | WebGLRenderingContext };
  const gl = r.gl;
  if (!gl) return 'Canvas2D (no WebGL)';
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'WebGL';
  const version = String(gl.getParameter(gl.VERSION) ?? '');
  const api = version.indexOf('2.0') >= 0 ? 'WebGL2' : 'WebGL1';
  const software = /swiftshader|llvmpipe|softwarerasterizer|basic render/i.test(gpu);
  // One line in a 382 px drawer: the device, not the whole driver string. The
  // full string goes to the console, where a bug report can quote it.
  const known = gpu.match(
    /(SwiftShader|llvmpipe|GeForce[^,)]*|Radeon[^,)]*|Arc[^,)]*|Intel[^,)]*|Apple[^,)]*|Mali[^,)]*|Adreno[^,)]*|VideoCore[^,)]*|NVIDIA[^,)]*|AMD[^,)]*)/i,
  );
  let device = known ? known[0].split('(')[0].trim() : gpu.slice(0, 32);
  if (/^Radeon/i.test(device) && /AMD/i.test(gpu)) device = `AMD ${device}`;
  else if (/^GeForce/i.test(device)) device = `NVIDIA ${device}`;
  if (device.length > 34) device = `${device.slice(0, 33)}…`;
  console.info('[world] renderer:', api, gpu, `(${software ? 'software' : 'gpu'})`);
  return `${api} · ${device}${software ? ' (software)' : ''}`;
}

interface WaterAnim {
  sprite: Sprite;
  /** The tint that came from the tile's water depth; the frame swap must not
   * touch it, or the sea changes colour three times a second. */
  tone: number;
  mask: number;
  retreat: number;
}

interface FallAnim {
  sprite: Sprite;
  levels: number;
  dir: 'se' | 'sw';
}

/** The whitewash a fall lands in: one band on the water sheet per poured edge. */
interface PlungeAnim {
  sprite: Sprite;
  edge: 'ne' | 'nw';
  x: number;
  y: number;
}

interface SwayItem {
  sprite: Sprite;
  phase: number;
  sway: number;
}

/**
 * One heap on the map: the record it draws, its sprite, and its shadow.
 *
 * A heap is a structure the world raised (`packages/world/src/structure.ts`) —
 * matter a body lifted off the ground and stood on its own base. Nothing else is
 * drawn from it: the drawing reads the record's footprint, its height in metres
 * and the substance it was raised from. It is the same product as the terrain it
 * stands on — a 2D isometric sprite, y-sorted on its footprint, its shade cast
 * from the same ephemeris as every stone and tree — so a heap is neither a decal
 * nor a different kind of thing from the rest of the map.
 */
interface HeapSprite {
  view: StructureView;
  sprite: Sprite;
  shadow: Sprite;
  /** Footprint centre on the screen, world px (where the ground meets the pile). */
  centreX: number;
  centreY: number;
  /** Half the heap's own base, in tiles: what it occupies, sorts by and shades. */
  baseTiles: number;
  /** Half that base's projected width, world px: the shadow's own reach. */
  radius: number;
}

interface ShadowItem {
  sprite: Sprite;
  baseX: number;
  baseY: number;
  /** Half-width of the object's ground footprint, world px. */
  radius: number;
  /** Sprite scale of the baked footprint at that radius. */
  base: number;
  /** How far this kind stretches per unit of shadow length. */
  stretch: number;
  /** How flat its footprint lies on the 2:1 ground plane. */
  flatten: number;
  alpha: number;
  kind: 'tree' | 'rock';
}

interface GroundItem {
  sprite: Sprite;
  /**
   * The neighbouring biome's ground laid over this tile's at the weight of the
   * ecotone (`Tile.ecotone`), or absent in the interior of a biome. It is part of
   * the ground and not a decal: it takes the tile's own tint in the lighting pass,
   * so the band is lit by the same sun as the two grounds it mixes and cannot
   * drift from them as the hour moves.
   */
  blend?: Sprite;
  /** The tile's low-passed height gradient (m per tile), the slope the light reads. */
  reliefX: number;
  reliefY: number;
  /** Base tint from the tile's own tone, before the sun is applied. */
  base: number;
  /** How sun-dried the ground there is, 0..1: a continuous warm shift of the tint. */
  dry: number;
  /**
   * The bed of a water tile. Its ground is normally under the water and never
   * seen; it shows only where the shore cut exposes it, and what the cut
   * exposes is sediment the water is standing on, not the dry beach behind it.
   * Drawn in the dry tone those slivers read as sand islands floating in the
   * pond — one per tile, so the pond came out in a zig-zag of wedges.
   */
  wet: boolean;
  /** The tile this ground covers, so a fire can find it again. */
  x: number;
  y: number;
  /** The tile's own dice, so the rim of a scar can be ragged (see `keptFor`). */
  seed: number;
  /**
   * What is left of its colour after the fire (`groundChar`): 1 untouched.
   * The lighting pass multiplies by it, the same way it multiplies by the sun.
   */
  kept: number;
}

interface ChunkView {
  key: string;
  cx: number;
  cy: number;
  /** Whether the chunk is inside the screen and therefore drawn. */
  onScreen: boolean;
  /** Drawn as one painted map sprite (overview band) instead of its tiles. */
  map: boolean;
  chunk: Chunk;
  sprites: DisplayObject[];
  water: WaterAnim[];
  falls: FallAnim[];
  plunges: PlungeAnim[];
  sway: SwayItem[];
  shadows: ShadowItem[];
  detail: Sprite[];
  ground: GroundItem[];
  /**
   * The plants of the chunk with the tile they stand on: what a fire takes.
   *
   * Kept beside `detail` rather than derived from a sprite's position, because a
   * sprite's y carries its elevation (`isoY` subtracts the level), so the inverse
   * projection of a sprite two terraces up lands on a tile two terraces down.
   */
  vege: VegeItem[];
  /**
   * The vertical faces of the chunk — the risers of every terrace — with the
   * tile each belongs to and the colour it was born with.
   *
   * A face is ground too. A fire chars the grass on the top of a scarp and ashes
   * the bank under it, so a scar must not be crossed by green cliffs; but a face
   * is neither a ground diamond nor a plant: it is a bank textured from the cover
   * and a body textured from the material, both already tinted when they are
   * built, and the lighting pass never touches them. Kept here so the scar sweep
   * can darken them from the same `kept` the ground above them takes.
   */
  faces: FaceItem[];
  /**
   * The scar signature the painted map of this chunk was made with. Only a map
   * view has one: the strategic image carries the burn of its ground (see
   * `paintChunkMap`), and the sweep repaints a chunk when the fire over it has
   * changed by a tile — the same question, and the same budget, as the ash of
   * the play band.
   */
  mapSig?: string;
}

type VegeItem = {
  s: Sprite;
  x: number;
  y: number;
  kind: 'tree' | 'plant';
  /** The burnt/eaten value it was last coloured with, so a sweep touches only what changed. */
  b?: number;
};

/** One vertical face of a chunk, as the scar found it. */
type FaceItem = {
  s: Sprite;
  x: number;
  y: number;
  /** The unburnt tint this face was drawn with. */
  base: number;
  /** The tile's own dice, so the face takes the same value as the ground above it. */
  seed: number;
  /** The `kept` it was last coloured with, so a sweep touches only what changed. */
  kept?: number;
};

/** One tile a flame front is standing on, as the scar pass left it. */
interface FlameTile {
  /** Screen position of the tile's north vertex. */
  sx: number;
  sy: number;
  /** The tile's own dice: the tongues' number, size, place and flicker. */
  seed: number;
  /** 0 on the inner edge of the band of flames, 1 on the front itself. */
  inner: number;
  /** How far inside the front's own coordinate: 0 at the ignition, 1 on it. */
  q: number;
  /** The front's strength where it runs downwind, 0.55..1. */
  along: number;
  /** The record's head, unit: the direction the tongues lean. */
  dx: number;
}

/** A chunk's scar: its decals, the value it was painted from, its flames. */
interface ScarChunk {
  c: Container;
  sig: string;
  flames: FlameTile[];
}

export interface FrameInfo {
  fps: number;
  /**
   * The frame rate the map is allowed to draw at, `Infinity` for no limit — the
   * setting in force, next to the measured `fps`. Diagnostics show both: a screen
   * reading 30 with a cap of 30 is the player's choice, and a screen reading 12
   * with a cap of 30 is a machine that cannot keep up.
   */
  cap: number;
  chunks: number;
  /** World display objects that exist in memory (kept chunks included). */
  sprites: number;
  /** Chunks inside the screen: what is actually drawn. */
  drawnChunks: number;
  /** Which 2D backend is drawing: the GPU one, or the software fallback. */
  renderer: string;
  tiles: number;
  camera: { x: number; y: number; level: number; height: number; biome: BiomeId };
  /**
   * The minute of the world this frame drew, in the units `weatherAt` takes.
   * A panel that wants the same sky as the header asks for this number — not
   * `clock.totalMinutes`, which is the local minute of the camera with the
   * epoch of the calendar already folded in.
   */
  simMinutes: number;
  weather: Weather;
  clock: WorldClock;
  sun: Ephemeris;
  moon: Ephemeris;
  moonIllumination: number;
  /** Light of the sun on the ground, 0..1 — the sky's own number. */
  daylight: number;
  /** Light of the moon on the ground, 0..1 — zero whenever the moon is down. */
  moonlight: number;
  /**
   * The phase the map is actually lit by. At warp this is the phase of the day's
   * exposure (`SkyState.phase`), not the clock's hour, so the header cannot say
   * "night" over a sunlit world.
   */
  phase: SkyPhase;
  /** 0..1: how much of the light is the mean of the day rather than the instant. */
  warp: number;
  zoom: number;
  humanPx: number;
  /**
   * Where the living are, most populated first — the places the home control
   * goes and the secondary control cycles. Empty when nobody is alive (a fresh
   * planet, a preview), which is when home falls back to the spawn.
   */
  people: PeopleAnchor[];
  /** Which anchor the camera last went to (0 until the player cycles). */
  peopleAt: number;
}

/** One inhabitant as the map needs it: a body on the ground, nothing more. */
export interface BodyView {
  id: string;
  /**
   * What the world calls this body, or null while nobody has named it. It is
   * the name a band gave, printed as it was said — the id is the engine's, this
   * is the world's.
   */
  name?: string | null;
  x: number;
  y: number;
  level: number;
  sex: 'female' | 'male';
  ageYears: number;
  heightM: number;
  massKg: number;
  skin: number;
  hair: number;
  hairStyle: number;
  build: number;
  /** Flesh, lean mass, leg length and stoop: the shape of the person. */
  frame?: number;
  muscle?: number;
  legRatio?: number;
  posture?: number;
  facing: number;
  action: string;
  /**
   * Who this body is speaking with at this minute, or null. A conversation is
   * not an action: the body is standing and turned to the other one, and the map
   * draws the exchange from this field (see `ActionBadges`).
   */
  talkWith?: string | null;
  /**
   * Whose death this body is standing by, or null — the person, not the record.
   * The hold itself (where it began, when it ends) stays in the simulation; what
   * the screen is given is only the id, which is what lets a badge or a sheet
   * name somebody the world has a name for.
   */
  mournsFor?: string | null;
  /**
   * Whom a `share` errand is for, or null (S4, session 115): the person the body
   * is carrying the meal to. An id like `mournsFor`, so the sheet can name them.
   */
  shareOf?: string | null;
  alive: boolean;
  cause: string | null;
  /** What the air has taken back of a dead body, 0..1 (state of the world). */
  decay?: number;
  /**
   * On the ground — lying or dead — as the world itself says it (`postureOf`).
   * The sprite, its shadow and its hit box all read this one flag, so a body
   * that has decided to sleep but is still walking to its bed is drawn, shaded
   * and picked as the walking body it is.
   */
  onGround: boolean;
  energy: number;
  reserve: number;
  /**
   * Food in the hands, kcal: a meal kept for a body this one owes and not yet
   * handed over (S4, session 113). It is a store beside the stomach, so the
   * sheet prints it in kcal and only when there is something to carry.
   */
  handKcal?: number;
  /**
   * Food kept beside the body, kcal (S6): the surplus a good day left, which the
   * body eats from before it walks hungry and gives away when somebody beside it
   * is going under. Printed in kcal and only when there is something kept.
   */
  storeKcal?: number;
  /**
   * What the air has taken out of what the body keeps, kcal (S6): the price of
   * keeping, so a bundle in the heat reads as a bundle that will not be there.
   */
  storeSpoiledKcal?: number;
  /**
   * The heat the moving air is taking from this body, kcal per simulated day:
   * the burden a lee of earth is raised against, shown as the measurement it is.
   */
  windKcal?: number;
  /**
   * What this body has learned by repeating a primitive act (S6): the act and
   * the level its practice stands at this minute, after what the days without
   * it took back. Empty when the body has repeated nothing yet.
   */
  skills?: Array<{ task: string; level: number; bonus: number }>;
  water: number;
  warmth: number;
  fatigue: number;
  health: number;
  injury: number;
  coreC: number;
  livedMinutes: number;
  /** Days of a pregnancy in progress, or null. */
  pregnancyDays: number | null;
  /** Length of a human gestation, so the sheet never invents the denominator. */
  gestationDays: number;
  /** Mother's id while this body is young enough to nurse, else null. */
  motherId: string | null;
  /** Whether this body could conceive or father a child at this age and state. */
  fertile: boolean;
  /** What this body perceives, most urgent first: its attention, drawn as it is. */
  aware: Array<{
    id: string;
    distance: number;
    bearing: number;
    posture: 'standing' | 'walking' | 'lying' | 'dead';
    cry: number;
    kin: 'child' | 'mother' | null;
    heard: boolean;
  }>;
  /** How far it is from what it needs, and how much harm it expects. 0..1. */
  distress: number;
  fear: number;
  /**
   * What this body has learned from its own life (S5): its own before/after
   * comparison and the explicit verdict. "Not yet demonstrated" is a state of
   * the world, not an empty field.
   */
  learning: {
    acts: number;
    samples: number;
    first: number;
    recent: number;
    demonstrated: boolean;
    verdict: string;
  } | null;
  /** What it has learned about the people it met, strongest bond first. */
  bonds: Array<{
    id: string;
    trust: number;
    fear: number;
    affection: number;
    resentment: number;
    debtKcal: number;
    dead: boolean;
  }>;
  /** How many bonds it holds in all: the list above is cut for the payload. */
  knows: number;
  /** The intention in force on this body, or null: an order, never a goal. */
  intent: {
    action: string;
    until: number;
    because: string;
    sharedBy: number;
    need?: string | null;
    hops?: number;
    carriedBy?: string | null;
  } | null;
  /**
   * How many records this body holds in all. The records themselves are not on
   * the live view: they are fetched per body when the sheet opens
   * (`BodySheetView`), because a mind holds hundreds and only one body is
   * selected at a time.
   */
  techniqueCount: number;
  /**
   * The places this body goes back to with its people (S4). A practice is a
   * place and a count of hands, never a rule: the band walked there for the same
   * reason often enough to remember it. Most recently taken part in first.
   */
  practices?: Array<{
    need: string;
    action: string;
    times: number;
    since: number;
    lastAt: number;
    x: number;
    y: number;
  }>;
}

/**
 * One body with its own sheet: the live view plus what it has worked out.
 *
 * Read from `GET /api/world/body/:id/sheet` when a body is selected, never from
 * the per-second feed: the records of a mind are hundreds, they change at the
 * pace of invention, and only one sheet is open at a time.
 */
export interface BodySheetView extends BodyView {
  techniques: TechniqueView[];
}

export type { WorldHit };

export interface EngineOptions {
  seed: number;
  spawn: SpawnPoint;
  simMinutes: number;
  /**
   * Tiles across one grouping cell of the people anchors (`PEOPLE_CLUSTER_TILES`
   * when absent). A parameter and not a constant inside the engine, because the
   * size of a "group" is a product decision: a huddle around a fire is one cell,
   * and two bands a walk apart must stay two.
   */
  peopleClusterTiles?: number;
  /**
   * Frames per second the map may draw, `Infinity` for as many as the machine
   * can. It defaults to `FPS_DEFAULT` (30): the cap is the player's setting, and
   * the first frames of a world must already respect it rather than wait for the
   * screen to say so. It costs frames only — the clock and every animation
   * advance on elapsed time, so the world runs identically at 30 and at 144.
   */
  maxFPS?: number;
  onFrame?: (info: FrameInfo) => void;
  onLoading?: (loading: boolean, progress: number) => void;
  /** Raised when the player picks a body on the map, or taps empty ground. */
  onSelect?: (id: string | null) => void;
  /**
   * Raised when the player asks what is under a point: the right button, a held
   * finger, or the keyboard's own menu key. The engine never opens anything
   * itself — it answers with the world, and the screen decides what to offer.
   */
  onContext?: (hit: WorldHit) => void;
  /**
   * Raised while a hand draws on the ground with a tool in hand: the tile the
   * pointer is on, and whether the gesture just began, is continuing or ended.
   * The engine only reports **where the hand is**; what a stroke paints is the
   * screen's answer, through the same `setGroundPreview` the circle tool uses.
   */
  onPaint?: (stroke: PaintStroke) => void;
}

/**
 * The colour of each verb's preview, and why it is not decoration.
 *
 * Five acts land on the same ground and a player must tell them apart **before**
 * pressing: what goes down is dark navy, what comes up warm amber, a terrace
 * chalky blue, a filling pale mint, a rake violet.
 *
 * The separation is of **luminance**, not only of hue, because the ground under
 * the preview is grass: a mid-tone blue or a mid-green at a third of an alpha
 * vanishes into it, and a preview nobody can see is not a preview (measured on
 * the captures of this session — the first three tints read as an outline and
 * nothing else). So the two acts that *quiet* the ground are dark, the two that
 * *lift* it are pale, and the rake is the one saturated hue of the five. A pale
 * wash takes a dark rim and a dark wash a light one, for the same reason.
 */
const GROUND_TINTS: Record<string, { wash: number; alpha: number; rim: number }> = {
  dig: { wash: 0x0d2436, alpha: 0.42, rim: 0xbfe8f6 },
  raise: { wash: 0xe8c07a, alpha: 0.4, rim: 0xf7dc9a },
  level: { wash: 0xd6e8f5, alpha: 0.42, rim: 0x2f6f96 },
  fill: { wash: 0xdcf3d2, alpha: 0.42, rim: 0x3f7a45 },
  smooth: { wash: 0x9a7fc4, alpha: 0.46, rim: 0xf0e6ff },
};

/**
 * What the map draws where a hand is about to move ground: the painted
 * footprint, where the matter will be laid, and what the water will do.
 *
 * `cells` and `mode` are required, and that is a decision, not a detail: a
 * preview without a footprint was the circle tool's bowl — a ring drawn in the
 * middle of the map with nothing tying it to the ground the hand had pointed at,
 * which is exactly the "strange circle" a player reported. There is no longer a
 * shape that can be previewed without the tiles it will take.
 */
export interface GroundPreview {
  x: number;
  y: number;
  radiusTiles: number;
  spreadTiles: number;
  /** The tiles the brush will take: the footprint the act will record. */
  cells: readonly number[];
  /** Which way the painted ground moves; the paint follows it. */
  mode: 'dig' | 'raise' | 'level' | 'fill' | 'smooth' | 'pour' | 'drain';
  /**
   * The tiles of the act's own ground that will stand under water after it.
   *
   * It is what replaced the ring. The old preview drew an ellipse where the
   * matter would land — a circle in the middle of the map with nothing to
   * connect it to the stroke the hand had drawn, which is exactly the "strange
   * circle" a player reported. A shape is not a promise about a *place*; the
   * water is a promise about *this ground*, and it is painted where it will be,
   * brighter than anything else on the map because it is the only thing the
   * hand cannot see for itself.
   */
  wet?: readonly number[];
  /** The surface that water will stand at, in metres: the line the shore makes. */
  waterM?: number | null;
  /** The tiles that are under water now and will be dry after the act. */
  drained?: readonly number[];
}

/** One report of a hand drawing on the ground: where, and in which phase. */
export interface PaintStroke {
  phase: 'start' | 'move' | 'end';
  x: number;
  y: number;
  /** The gesture comes from a finger rather than a mouse. */
  finger: boolean;
}

interface BodySprite {
  view: BodyView;
  sprite: Sprite;
  shadow: Sprite;
  marker: Graphics;
  /** The look *and* pose the two canvases currently hold; '' forces a repaint. */
  key: string;
  /**
   * Each body owns its two canvases and their textures. A body is repainted in
   * place when its pose, its wound or the zoom band changes — the previous
   * implementation cached textures by key and evicted them without destroying
   * the GPU allocation, so panning across a band of people leaked a texture per
   * step until the renderer was killed (the map went blank and the pointer went
   * dead). One body, one canvas, two textures: nothing to cache, nothing to leak.
   */
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: Texture;
  shadowCanvas: HTMLCanvasElement;
  shadowCtx: CanvasRenderingContext2D;
  shadowTex: Texture;
  prevX: number;
  prevY: number;
  moving: boolean;
  /**
   * Where the simulation says the body is, and where the screen is drawing it.
   *
   * The server is authoritative and speaks four times a second; a body that
   * walked a third of a metre between two snapshots would hop. The drawn
   * position eases toward the authoritative one over a few frames, so the walk
   * reads as a walk without the picture ever disagreeing with the state it is
   * a picture of.
   */
  targetX: number;
  targetY: number;
  renderX: number;
  renderY: number;
  /**
   * The shadow's offset from the body's drawn foot (a lying body throws its
   * shade a hair away from the light). Kept so the ease that walks the sprite
   * walks its ground truth with it — a shadow placed from the *simulated*
   * position sits one snapshot behind the body it belongs to, which is what
   * "the shadow lets go of the feet while the body is walking" was.
   */
  shadowDX: number;
  shadowDY: number;
}

/**
 * One animal of a herd on the map.
 *
 * A herd is not stored by the world (it is a pure function of the seed, the
 * territory cell and the minute), so this is only the *sprite* of an animal:
 * its two canvases, the look and pose they hold, and where it is drawn. The
 * count is never truncated by the drawing — `FAUNA.DRAWN_MAX` says how many of a
 * herd are pictured, and the population every sense and every take reads is the
 * herd's own number.
 */
interface FaunaSprite {
  /** The species it draws: the capture script's audit reads it, nothing else. */
  species: FaunaSpecies;
  /** The look and pose the two canvases currently hold; '' forces a repaint. */
  key: string;
  sprite: Sprite;
  shadow: Sprite;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: Texture;
  shadowCanvas: HTMLCanvasElement;
  shadowCtx: CanvasRenderingContext2D;
  shadowTex: Texture;
  /** Where the simulation puts it, and where the ease is drawing it. */
  targetX: number;
  targetY: number;
  renderX: number;
  renderY: number;
  /** Whether the animal moved since the last frame: a standing herd has still legs. */
  moving: boolean;
}

export class WorldEngine {
  readonly app: Application;
  readonly seed: number;
  readonly spawn: SpawnPoint;
  private opts: EngineOptions;
  private asset: TextureAsset;
  private art: Art;
  private worldLayer = new Container();
  /**
   * The world is painted in three bands, in this order and never mixed:
   * the ground (tiles, cliff faces, water), the shadows lying on it, and the
   * things that stand on it (trees, stones, undergrowth, bodies).
   *
   * A shadow *must* be between the two. Sorted into the same painter order as
   * the tiles, a shadow that reaches onto the tile in front was covered by that
   * tile's ground — the shade of a tree was cut off at its own tile border and
   * popped at every chunk seam. As a band of its own it lies on all the ground
   * and under everything standing, which is where a shadow belongs.
   */
  private groundLayer = new Container();
  private shadowLayer = new Container();
  private objectLayer = new Container();
  private cloudShadowLayer = new Container();
  private cloudLayer = new Container();
  private rainLayer = new Container();
  /**
   * Where the drops land, in the camera's own pixels.
   *
   * A splash is the only part of the weather that happens *on the ground*, and
   * it is what makes a rain read as water arriving rather than as streaks on
   * the glass: it lives for `SPLASH_LIFE_MS`, opens as a ring and fades. It is
   * drawn in screen space because it is a 6 px contact mark, not an object of
   * the world that must be occluded; its density is the rain's own
   * (`splashesFor`).
   */
  private splashLayer = new Container();
  private snowLayer = new Container();
  /**
   * The light of the hour and the weather, inside the scene.
   *
   * Two multiply veils and one additive lift, in the world layer, covering the
   * viewport in world units: the night's blue, the storm's slate and the air's
   * own light under them (`grade.ts` owns the colours and the floor). They sit
   * *above* the ground, the shade, the things that stand on it and the deck, and
   * *below* everything that emits light — a flame, the hand's preview, the
   * selection — which is the whole reason they are drawn here and not in the CSS:
   * a veil over the canvas dims the fire too, and then a night has no warm light
   * in it at all.
   */
  private nightVeil!: Sprite;
  private stormVeil!: Sprite;
  private nightHaze!: Sprite;
  private veilSet = '';
  /** The viewport as the veils were last given it: three numbers rewritten per
   * frame are cheaper than three sprite resizes that changed nothing. */
  private veilPlaced = '';
  private fogSprite: TilingSprite;
  private flash: Graphics;
  private views = new Map<string, ChunkView>();
  /** Memoised screen boxes of chunks: the streaming decision, not a cache of state. */
  private boxes = new Map<string, Box>();
  /**
   * Terrain generation happens off the frame thread; see chunkWorker.ts.
   *
   * A pool, not one worker: generation is a pure function of (seed, cx, cy), so
   * which worker runs a chunk cannot change the world — and the overview band
   * needs ~300 chunks at once, which one thread fills in ~15 s on the RPi5.
   * Sized from `hardwareConcurrency` (capped), so the weakest host simply uses
   * fewer threads and fills more slowly.
   */
  private workers: Worker[] = [];
  private nextWorker = 0;
  private workerBroken = false;
  private requestSeq = 0;
  /** key -> request id, for the chunks the worker is generating right now. */
  private inflight = new Map<string, number>();
  /** Chunks inside the screen: the ones actually drawn this frame. */
  private drawnChunks = 0;
  /** Generated chunks waiting to be built into sprites, nearest first. */
  private arrived: { cx: number; cy: number; chunk: Chunk }[] = [];
  private chunkCache = new Map<string, Chunk>();
  /** Generated chunks kept for reuse; grows with the view (see `MIN_CHUNK_CACHE`). */
  private cacheLimit = MIN_CHUNK_CACHE;
  private pending = new Set<string>();
  private zoom: ZoomLevel = DEFAULT_ZOOM;
  /**
   * The living, grouped into the places the camera can go, recomputed from the
   * bodies of every tick. They are not stored in the world and not sent by the
   * server: the positions already travel with the tick, and an anchor is a way of
   * looking at them, not a fact the world has to keep.
   */
  private anchors: PeopleAnchor[] = [];
  /** Which anchor the camera last went to; 0 is the most populated group. */
  private peopleAt = 0;
  /** Tiles across one grouping cell (`PEOPLE_CLUSTER_TILES` unless the screen says otherwise). */
  private readonly clusterTiles: number;
  private camX: number;
  private camY: number;
  private camLevel: number;
  private simMinutes: number;
  private waterFrame = 0;
  private fallFrame = 0;
  private foamFrame = 0;
  private waterTimer = 0;
  private fallTimer = 0;
  private swayTimer = 0;
  private shadowTimer = 0;
  /** The wetness the ground on screen was last lit at; -1 forces a re-light. */
  private litWet = -1;
  /** Sun azimuth the overview maps were last painted at. */
  private mapAngle = Number.NaN;
  private statusTimer = 0;
  /**
   * The frames this map actually drew. Pixi's own `FPS` counts the animation
   * frames the cap skips, so it can read 60 on a map capped at 30; this meter
   * counts only the frames that ran, and is what Diagnostics reports.
   */
  private frameMeter = createFrameMeter();
  private weatherTimer = 0;
  private targetWeather: Weather;
  /**
   * What the screen is easing toward: the air of the place, not its history.
   *
   * `wet` is the ground's own wetness and it eases more slowly than the rain
   * above it — a meadow does not dry the instant a shower passes, and a heavy
   * rain wets it over minutes. It is the same `Weather.wetness` the bodies, the
   * fire and the soil read (`weather.ts`), so the map never has a second opinion
   * about whether the ground is wet.
   */
  private smooth = { cloud: 0, rain: 0, snow: 0, fog: 0, precip: 0, wet: 0 };
  private lastWeather: Weather;
  private drag: { id: number; x: number; y: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch: { dist: number; zoom: ZoomLevel; x: number; y: number } | null = null;
  /** Where the current press went down, to tell a tap from a drag. */
  private tapStart: { x: number; y: number } | null = null;
  /** The previous tap, for double-tap. `dblclick` never arrives for a touch, so
   * the gesture is detected on pointer events and works with a finger and a
   * mouse alike. */
  private lastTap: { t: number; x: number; y: number } | null = null;
  /** The finger the long press is waiting on, if one is down. */
  private hold: { timer: number; x: number; y: number } | null = null;
  /** The menu has already been asked for by this press: the lift is not a tap. */
  private holdFired = false;
  /** When the held finger last asked, so the platform's own `contextmenu` (which
   * some phones fire for the same gesture) does not ask again. */
  private holdAt = 0;
  /**
   * The falling water, built once and *shown* by intensity.
   *
   * Every particle is born at a place `scatter(seed, …)` chose, so two runs of
   * the same seed draw the same first frame of rain — the layer used to place
   * itself with `Math.random`, which no replay could repeat. `r` is the
   * particle's own variation (length, speed, opacity) and `seed` is the small
   * generator it respawns with at the top of the frame.
   */
  private rainDrops: { s: Sprite; vx: number; vy: number; r: number; seed: number }[] = [];
  private snowFlakes: { s: Sprite; vx: number; vy: number; phase: number; r: number; seed: number }[] = [];
  private splashes: { s: Sprite; life: number; r: number; seed: number }[] = [];
  /**
   * The deck (S10 art, session 47): every cloud with the shade it lays.
   *
   * A cloud is an object of the world at a documented height over the ground it
   * belongs to, and its shadow is that ground point moved by the one ephemeris —
   * not a second sprite drifting on its own paces. `x`/`y` are the cloud's own
   * ground point in the world's projected pixels at 1×; the shadows are read
   * from it every frame and never stored.
   */
  private deck: { cloud: Sprite; shadow: Sprite; spot: CloudSpot; x: number; y: number }[] = [];
  private started = false;
  private destroyed = false;
  private loading = true;
  private clockTimer = 0;
  private clockAnchor = { real: 0, minutes: 0 };
  private timeFrozen = false;
  private speed = 1;
  private paused = false;
  private showWeather = true;
  /** The band on the ground, by body id, and who is selected or followed. */
  private bodies = new Map<string, BodySprite>();
  /**
   * Texel density of the body sprites for the current zoom band. A body is
   * painted at the size it is drawn, so at 2× the figure has twice the pixels
   * instead of a 72 px sprite blown up into a blur. It is quantised in quarters
   * so scrolling through the zoom levels does not repaint on every step.
   */
  private bodyScale = 1;
  private selectedId: string | null = null;
  /**
   * The body a hand is asking about without having opened its sheet. A right
   * click asks a question about somebody — it does not ask to read their whole
   * sheet, and a panel that appears uninvited takes the map away from the
   * player. The mark is the ring selection uses, so the answer and the question
   * are visibly about the same body.
   */
  private askedId: string | null = null;
  private followId: string | null = null;
  /**
   * The heaps the world has raised, by id. A heap is a 2D isometric sprite whose
   * silhouette is the record's own footprint and height, and whose shade is cast
   * from the same ephemeris as every other object. It survives the streaming of
   * chunks (a heap is a place, not a chunk) and is repositioned when the ground
   * it stands on moves.
   */
  private heaps = new Map<string, HeapSprite>();
  /** Smoothing of the follow camera: the screen never snaps between bodies. */
  private followAnchor: { x: number; y: number } | null = null;
  /**
   * Screen height covered by a panel at the bottom of the viewport (the
   * inhabitant sheet on a phone). The camera centres in the *free* part of the
   * screen, so following a body never parks it behind the sheet that describes
   * it. It is a viewport fact, not a world fact.
   */
  private viewInsetBottom = 0;
  private bodyTimer = 0;
  private showClouds = true;
  private showShadows = true;
  private reducedMotion = false;
  /** Which backend is drawing, named for the diagnostics panel. */
  private rendererName: string;
  /**
   * The perturbations the world is under, as the server's state hands them over:
   * the sky the player sees is the sky that is simulated, read through the same
   * `weatherAt` the server reads.
   */
  private forcings: readonly ClimateForcing[] = [];
  /** The air in force, by content, for the same reason as `shiftsSig`. */
  private forcingsSig = '';
  /**
   * The ground this world has moved, as the server's state hands it over. The
   * tiles the map draws, the water it shows and the air above them are derived
   * from it, so a hill the player moved is the hill the simulation stands on.
   */
  private shifts: readonly GroundShift[] = [];
  /** The ground this engine is drawing, by content: the caches are keyed by it. */
  private shiftsSig = '';
  /**
   * The requests a hand has left on the ground, as the server's state hands them
   * over. A request is state, not decoration: it is drawn where it stands so the
   * player can read the ask the band has not yet answered, and taken back there.
   */
  private orders: readonly OrderView[] = [];
  /** The requests this engine is drawing, by content, for the same reason. */
  private ordersSig = '';
  /**
   * The places the band holds, as the server's state hands them over (S6). A
   * place that has become a settlement has a footprint with an elevation level
   * per tile, and the map draws that ground where the record says it stands.
   */
  private places: readonly CampView[] = [];
  /** The places this engine is drawing, by content, for the same reason. */
  private placesSig = '';
  /**
   * A number that changes when the ground changes. A chunk generated for an
   * older ground must not be built: it would draw a landscape the water and the
   * walk have already left.
   */
  private groundEpoch = 0;
  /** Where a hand is about to act, drawn on the ground before it acts. */
  private forcePreview: { x: number; y: number; radiusTiles: number | null } | null = null;
  private groundPreview: GroundPreview | null = null;
  private firePreview: { x: number; y: number } | null = null;
  /** A tool that draws on the ground is in the hand: a press is a stroke. */
  private paintMode = false;
  /** The stroke in progress: the pointer that owns it and the last tile it hit. */
  private paint: { id: number; x: number; y: number; finger: boolean } | null = null;
  /** The elevation level of the tiles a preview already read (a pure-function cache). */
  private previewLevels = new Map<string, number>();
  private previewGfx!: Graphics;
  /**
   * The fronts the world has burning (S10), as the server's state hands them
   * over. The scar the map paints is derived from these records with the same
   * functions the simulation reads, so the burnt ground on the screen is the
   * barren ground the bodies forage on.
   */
  private fires: readonly Fire[] = [];
  private firesSig = '';
  /**
   * The scar, **one geometry per chunk**.
   *
   * It used to be one `Graphics` holding every diamond of every scar on screen,
   * rebuilt from the fire records whenever the camera moved or a quarter of a
   * second went by. With a front that had crossed a sixth of the map — thirteen
   * records, each with twenty-four radii — that rebuild asked `burntAt` for
   * ~12 000 tiles × 13 fires four times a second: measured at **267 ms per
   * repaint** on the GPU host, i.e. a quarter-second freeze every quarter of a
   * second, which is exactly the "very laggy" the operator saw.
   *
   * A chunk of tiles is now the unit: its scar is built once, kept, and rebuilt
   * only when the fires over *it* changed by a tile or the ash grew back by a
   * visible step (`scarSignature`). Panning costs nothing, a frame rebuilds at
   * most `SCAR_CHUNKS_PER_FRAME` chunks, and the flames are drawn from the tiles
   * the scar pass already found instead of looking for them again.
   */
  private scarLayer = new Container();
  private scar = new Map<string, ScarChunk>();
  /** The last sweep ran out of its budget: a chunk is still waiting. */
  private scarPending = false;
  /**
   * The flames themselves, on an additive layer: burnt ground is a *darkening*
   * of the ground and a flame is *light*, and one multiply-style fill cannot be
   * both. Additive is also what makes the front glow at night and read warm at
   * noon instead of turning into a band of tan paint.
   */
  private fireGlow!: Graphics;
  /** Real milliseconds of the last flame redraw (the flicker is its own pace). */
  private flameReal = 0;
  /**
   * Whether the scar must be swept before the next frame. A dirty flag and not
   * a sentinel minute, because `Math.abs(minute - NaN)` is `NaN` and `NaN >= 1`
   * is false: with a `NaN` marker a fire lit in front of the camera was never
   * painted at all.
   */
  private fireDirty = true;
  /** When the scar was last swept, in real milliseconds. */
  private fireSweptReal = 0;
  /**
   * The ground the band has eaten (S0/S4). The same marks the body layer senses,
   * drawn as the ground cover the band has taken: a wash of sun-dried straw over
   * the tiles a patch has been stripped of, thinning as the patch grows back.
   *
   * An overlay and not a repaint of the tiles, for the reason the scar is an
   * overlay too: a mark changes every simulated minute and rebuilding the chunks
   * of a whole meadow that often is how a map drops frames. It sits *under* the
   * ash, because a burnt meadow is the fire's and not the band's.
   */
  private picks: readonly PickMark[] = [];
  private picksSig = '';
  /** The marks indexed by tile: the plants are thinned by the same reading. */
  private pickIdx = new Map<string, PickMark>();
  private pickGfx!: Graphics;
  /** The simulated minute the eaten ground was last painted: it grows back. */
  private pickPaintedMinute = Number.NaN;
  /** Whether a mark arrived or was taken again since the last paint. */
  private pickDirty = true;
  /** Where the camera was when the patches were last painted, and when, in ms. */
  private pickPaintedCamX = Number.NaN;
  private pickPaintedCamY = Number.NaN;
  private pickPaintedZoom = 0;
  private pickPaintedReal = 0;

  /**
   * The herds the band has taken from, and the animals on the map around the
   * camera (unit 2 of the real-world programme).
   *
   * None of the population is sent by the server and none of it is stored here:
   * a herd is `herdAt(seed, cell, minute)` — the same function the body layer
   * senses with — so the animals drawn are the animals a body standing there
   * would find. What the state carries is only where the band has eaten
   * (`FaunaMark`), and that is what tells the drawing how thin a herd is.
   *
   * The *set* of herds around the camera is queried every `REFRESH_MINUTES` of
   * simulated time (or when the camera walks away from the block it asked for);
   * the position of each animal is recomputed every frame from the minute, so a
   * herd walks smoothly instead of stepping 20 minutes at a time.
   */
  private herdMarks: readonly FaunaMark[] = [];
  private herdMarksSig = '';
  private herdIdx = new Map<string, FaunaMark>();
  private herdLandCache = new Map<string, HerdLand>();
  /** The herds near the camera now: the animals drawn, and the grazing the plants read. */
  private herdNear: readonly Herd[] = [];
  private herdQueryMinute = -Infinity;
  private herdQueryX = Number.NaN;
  private herdQueryY = Number.NaN;
  private fauna = new Map<string, FaunaSprite>();
  /** Repaint budget of the animals, in real milliseconds: feet do not need 60 Hz. */
  private faunaTimer = 0;
  /** When the plants were last re-read for grazing, real ms: a sweep budget, not a cap. */
  private grazeSweptReal = 0;

  constructor(app: Application, opts: EngineOptions) {
    this.app = app;
    // The first frame opens at the default the screen calls for (0.75× on a
    // phone, 1× on the desk). The field's initialiser is the desktop number; the
    // camera is chosen here because only now is the surface's width known.
    this.zoom = defaultZoomFor(app.screen.width);
    this.opts = opts;
    this.seed = opts.seed;
    this.spawn = opts.spawn;
    this.clusterTiles = opts.peopleClusterTiles ?? PEOPLE_CLUSTER_TILES;
    this.simMinutes = opts.simMinutes;
    this.asset = buildTextures();
    this.art = new Art(this.asset);
    this.rendererName = describeRenderer(app);
    if (!this.rendererName.startsWith('WebGL2') || this.rendererName.includes('software')) {
      console.warn('[world] the map is not on the GPU:', this.rendererName);
    }

    // The order of this container *is* the drawing order, and it is a rule:
    // the ground and its marks, the shade that lies on it, the things that stand
    // on it, the deck, the light of the hour, and last what must stay above the
    // light — the hand's preview, the flames, the selection.
    this.worldLayer.addChild(this.groundLayer);
    this.worldLayer.addChild(this.shadowLayer);
    this.worldLayer.addChild(this.objectLayer);
    // The deck is part of the world, not of the camera: a cloud hangs over a
    // piece of ground, so it pans and zooms with it, and its shadow can never be
    // left behind under a camera that moved. The shade lies over the things that
    // stand on the ground (a cloud's shade darkens the canopy too) and the
    // clouds are drawn above everything of the world but the light itself: a
    // cloud at night is a dark cloud, not a white one.
    this.worldLayer.addChild(this.cloudShadowLayer);
    this.worldLayer.addChild(this.cloudLayer);
    for (const band of [this.groundLayer, this.shadowLayer, this.objectLayer]) band.sortableChildren = true;
    app.stage.addChild(this.worldLayer);
    // The splash is under the streak that caused it, and both are above the
    // world: they are the air between the camera and the ground.
    this.app.stage.addChild(this.splashLayer);
    this.app.stage.addChild(this.rainLayer);
    this.app.stage.addChild(this.snowLayer);

    this.fogSprite = new TilingSprite(this.art.tex('fog'), app.screen.width, app.screen.height);
    this.fogSprite.alpha = 0;
    this.fogSprite.blendMode = BLEND_MODES.SCREEN;
    app.stage.addChild(this.fogSprite);

    this.flash = new Graphics();
    this.flash.beginFill(0xdfefff);
    this.flash.drawRect(0, 0, app.screen.width, app.screen.height);
    this.flash.endFill();
    this.flash.alpha = 0;
    this.flash.blendMode = BLEND_MODES.ADD;
    app.stage.addChild(this.flash);

    // The three bands keep their order; sorting happens inside each of them.
    this.worldLayer.sortableChildren = false;
    this.worldLayer.position.set(0, 0);
    this.worldLayer.scale.set(1);

    // The light of the hour, over the world it lights and under the light the
    // world makes. A white texture, one tint and one alpha each: the whole cost
    // is three draw calls on the batch, and nothing is rendered twice.
    const veil = (blend: BLEND_MODES): Sprite => {
      const s = new Sprite(Texture.WHITE);
      s.blendMode = blend;
      s.eventMode = 'none';
      s.alpha = 0;
      this.worldLayer.addChild(s);
      return s;
    };
    this.nightVeil = veil(BLEND_MODES.MULTIPLY);
    this.stormVeil = veil(BLEND_MODES.MULTIPLY);
    this.nightHaze = veil(BLEND_MODES.ADD);

    // Where a hand is about to act: a soft ring on the ground, drawn above the
    // tile bands, above the night and under nothing. It is a preview of a real
    // footprint, not a form field, and it disappears the moment the hand closes.
    this.previewGfx = new Graphics();
    this.previewGfx.zIndex = 1e6;
    this.previewGfx.eventMode = 'none';
    this.worldLayer.addChild(this.previewGfx);

    // The burnt ground: above the tiles it discolours, below the shadows and the
    // things that stand on it. It is painted per tile, at the tile's own level,
    // so a scar on a hillside follows the hill instead of floating over it.
    // The eaten ground first, then the ash over it: a burnt meadow is the fire's
    // and not the band's, and the two layers must not fight for the same tile.
    this.pickGfx = new Graphics();
    this.pickGfx.eventMode = 'none';
    this.worldLayer.addChildAt(this.pickGfx, 1);
    this.scarLayer.eventMode = 'none';
    this.worldLayer.addChildAt(this.scarLayer, 2);
    // The flames last of all: fire is *light*, so it is drawn after the veil of
    // the hour and is never darkened by the night it is lighting.
    this.fireGlow = new Graphics();
    this.fireGlow.eventMode = 'none';
    this.fireGlow.blendMode = BLEND_MODES.ADD;
    this.worldLayer.addChild(this.fireGlow);
    this.cloudShadowLayer.eventMode = 'none';
    this.cloudLayer.eventMode = 'none';
    this.rainLayer.eventMode = 'none';
    this.splashLayer.eventMode = 'none';
    this.snowLayer.eventMode = 'none';
    this.fogSprite.eventMode = 'none';
    this.flash.eventMode = 'none';
    this.worldLayer.eventMode = 'none';

    const spawnTile = tileAt(this.seed, this.spawn.x, this.spawn.y, this.shifts);
    this.camX = this.spawn.x;
    this.camY = this.spawn.y;
    this.camLevel = spawnTile.level;
    this.simMinutes = opts.simMinutes;

    const w = this.weatherAtCamera(this.simMinutes);
    this.targetWeather = w;
    this.lastWeather = w;
    this.smooth.cloud = w.cloud;
    this.smooth.fog = w.fog;
    this.smooth.precip = w.precipitation;
    this.smooth.rain = rainStrength(w.precipKind, w.precipitation);
    this.smooth.snow = snowStrength(w.precipKind, w.precipitation);
    this.smooth.wet = Math.max(0, Math.min(1, w.wetness));

    this.buildClouds();
    this.buildPrecipitation();
    this.focus(this.spawn.x, this.spawn.y, this.camLevel, true);

    this.startWorkers();
    this.attachInput();
    // The frame rate is the player's, not the machine's. Pixi's ticker limit is
    // what keeps a full isometric scene from spending a Raspberry Pi 5's whole
    // budget; the default is 30 (see `framerate.ts`), so the very first frames
    // of a world are already capped and no session can draw the map at 144 by
    // forgetting to ask.
    this.setMaxFPS(opts.maxFPS ?? fpsValue(FPS_DEFAULT));
    app.ticker.add(this.tick);
    this.started = true;
  }

  get stage(): Container {
    return this.app.stage;
  }

  /**
   * The moved ground the map is drawing.
   *
   * The same records the water, the pick and the walk read: a diagnostic or a
   * harness asks the map what it believes the ground is, and compares it with
   * the state the server holds. A map drawing ground the world does not have —
   * or missing ground it does — is the one failure a screenshot cannot show.
   */
  get movedGround(): readonly GroundShift[] {
    return this.shifts;
  }

  private weatherAtCamera(minutes: number): Weather {
    const height = this.shifts.length
      ? heightWith(this.seed, this.camX, this.camY, this.shifts)
      : undefined;
    return weatherAt(this.seed, minutes, this.camX, this.camY, height, this.forcings);
  }

  /**
   * The air of the place the camera just arrived at, at once.
   *
   * `updateWeather` refreshes its target once every nine ticks of the ticker and
   * the screen eases toward it, which is right for walking and wrong for a jump:
   * a camera that goes from a downpour to a clear valley would paint the valley
   * with the weather it left behind for as long as the ease takes — and a
   * screenshot, a follow that teleports or a `focus` from the chronicle would be
   * a picture of a place under a sky it is not under.
   */
  private snapWeather(): void {
    const w = this.weatherAtCamera(this.simMinutes);
    this.targetWeather = w;
    this.lastWeather = w;
    this.smooth.cloud = w.cloud;
    this.smooth.fog = w.fog;
    this.smooth.precip = w.precipitation;
    this.smooth.rain = rainStrength(w.precipKind, w.precipitation);
    this.smooth.snow = snowStrength(w.precipKind, w.precipitation);
    this.smooth.wet = Math.max(0, Math.min(1, w.wetness));
    this.weatherTimer = WEATHER_REFRESH_MS;
    // The deck and the rain are placed from the new air on the next frame, and
    // the ground is lit again at the wetness of the place just arrived at.
    this.litWet = -1;
    this.veilSet = '';
  }

  /**
   * Take the ground the world has moved. Every chunk on screen was generated
   * from the ground of a moment ago, so they are all dropped and asked for
   * again: a moved hill is a different landscape, not a decal on the old one.
   * The camera's own tile is re-read with it, because the ground under the camera
   * may be what moved.
   */
  setShifts(shifts: readonly GroundShift[]): void {
    const next = shifts ?? [];
    // The ground is compared by *what it is*, not by the identity of the array:
    // every state poll hands a fresh list with the same records, and a reference
    // test made each poll rebuild the whole landscape — the map went blank and
    // re-streamed forever on a world whose ground had moved once.
    const sig = groundSignature(next);
    if (sig === this.shiftsSig) {
      this.shifts = next;
      return;
    }
    this.shiftsSig = sig;
    this.shifts = next;
    this.groundEpoch++;
    // A heap stands on the ground, and a moved ground is a moved heap: the
    // sprite is put back on the surface the state now describes (a cut under it
    // or a hill beside it both change the level it meets).
    this.refreshHeaps();
    // The ground a preview read is not the ground any more.
    // And a herd stands on the ground: moved ground is a moved herd, so the
    // cells are read again (the animals are derived, never stored).
    this.herdLandCache.clear();
    this.herdQueryMinute = Number.NaN;
    this.previewLevels.clear();
    this.chunkCache.clear();
    this.boxes.clear();
    this.arrived.length = 0;
    for (const [key, view] of this.views) this.unloadChunk(key, view);
    const here = tileAt(this.seed, Math.round(this.camX), Math.round(this.camY), this.shifts);
    this.camLevel = here.level;
    if (this.started) {
      // The landscape is new: it is built now, not on the next frame. Waiting
      // for the streaming loop left the screen empty between the act and the
      // first frame that asked again — a blank map is not a transition.
      this.applyCamera();
      this.updateVisible(true);
      const w = this.weatherAtCamera(this.simMinutes);
      this.targetWeather = w;
      this.weatherTimer = 0;
    }
  }

  /**
   * Take the fronts the world has burning.
   *
   * The scar is *derived* here from the records with the same `burntAt` and
   * `fireHeatAt` the body layer and the server read, so the map cannot show a
   * meadow the band has already lost. A new fire, a front that moved and a scar
   * that has begun to grow back all arrive through this one call; the layer is
   * repainted on the next frame, and only the tiles on screen are visited.
   */
  setFires(fires: readonly Fire[] | undefined): void {
    const next = fires ?? [];
    const sig = fireSignature(next);
    if (sig === this.firesSig) {
      this.fires = next;
      return;
    }
    this.firesSig = sig;
    this.fires = next;
    this.fireDirty = true;
  }

  /**
   * Take the ground the band has eaten.
   *
   * The marks are the world's state, and the thinning is `lossAt`, the same
   * function the body layer senses with: the map cannot show a meadow full of
   * grass that the feet standing on it find bare. A mark that has grown back is
   * not drawn at all, so a world where nobody has eaten costs one empty layer.
   */
  setPicks(picks: readonly PickMark[] | undefined): void {
    const next = picks ?? [];
    const sig = pickSignature(next);
    if (sig === this.picksSig) {
      this.picks = next;
      return;
    }
    this.picksSig = sig;
    this.picks = next;
    this.pickIdx = pickIndex(next);
    this.pickDirty = true;
  }

  /**
   * Take the herds the band has taken from.
   *
   * The population is neither sent nor stored: a herd is
   * `herdAt(seed, cell, minute)` — the same pure function the body layer senses
   * with — so the animals drawn are the animals a body standing there would
   * find. What the state carries is only what the band took (`FaunaMark`), and
   * that is what tells the drawing how thin a herd is.
   */
  setHerds(marks: readonly FaunaMarkView[] | undefined): void {
    const next = marks ?? [];
    // Compared by what the marks *are*: every poll hands a fresh array of the
    // same records, and rebuilding the index per poll would re-ask the herds
    // every four seconds for a world where nothing was taken.
    const sig = faunaSignature(next);
    if (sig === this.herdMarksSig) {
      this.herdMarks = next;
      return;
    }
    this.herdMarksSig = sig;
    this.herdMarks = next;
    this.herdIdx = faunaIndex(next);
    // A herd that lost an animal is a different herd: the set around the camera
    // is asked again on the next frame, not at the next refresh minute.
    this.herdQueryMinute = Number.NaN;
  }

  // -------------------------------------------------------------------------
  // Heaps: matter the world raised and stood where a body put it
  // -------------------------------------------------------------------------

  /**
   * Take the heaps the world has raised.
   *
   * The records are state — matter the band lifted off the ground and piled
   * where a body put it — and the drawing reads each one for what it says and
   * nothing more: the mass it holds and its bulk (which give the base it stands
   * on, `heapBaseM`), a height in metres, the substance that gave most of its
   * mass. It is diffed by what a record *is*, not by the
   * identity of the array: every state poll hands a fresh list of the same
   * records, and rebuilding the sprites per poll would leak a texture every few
   * seconds and re-upload every heap on a world where nothing was raised.
   */
  setStructures(views: readonly StructureView[] | undefined): void {
    const next = views ?? [];
    const seen = new Set<string>();
    for (const v of next) {
      seen.add(v.id);
      const existing = this.heaps.get(v.id);
      if (existing) {
        if (heapSignature(existing.view) === heapSignature(v)) {
          existing.view = v;
          continue;
        }
        this.dropHeap(v.id);
      }
      this.heaps.set(v.id, this.createHeap(v));
    }
    for (const id of [...this.heaps.keys()]) {
      if (!seen.has(id)) this.dropHeap(id);
    }
    this.refreshHeapOcclusion();
  }

  /** Build one heap's two sprites from the record it draws. */
  private createHeap(v: StructureView): HeapSprite {
    const material = (v.material && v.material in MATERIALS ? v.material : 'soil') as MaterialId;
    // The base the heap stands on is its own, from its mass and the bulk of the
    // earth that gave it — never the ground the idea claimed (`heapBaseM`,
    // session 143). The record carries both; a payload from before `densityKgM3`
    // was sent reads at the substance's own bulk.
    const baseM = heapBaseM(v.matterKg, v.densityKgM3 ?? MATERIALS[material].massKgPerM3);
    const baseTiles = baseM / WORLD.TILE_METRES;
    const frame = heapFrame(baseM, v.heightM);
    const canvas = document.createElement('canvas');
    canvas.width = frame.w;
    canvas.height = frame.h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      paintHeap(ctx, frame, {
        material,
        baseTiles,
        heightM: v.heightM,
        seed: Math.round(v.x * 73856093) ^ Math.round(v.y * 19349663),
      });
    }
    const tex = new Texture(new BaseTexture(canvas));
    // The pile is a gradient and its clods are small ellipses, not pixel art:
    // linear sampling keeps the mound round at every zoom instead of stepping
    // its shading into bands.
    tex.baseTexture.scaleMode = SCALE_MODES.LINEAR;
    const sprite = new Sprite(tex);
    sprite.anchor.set(0.5, frame.anchorY);
    sprite.eventMode = 'none';
    this.objectLayer.addChild(sprite);

    const sframe = heapShadowFrame(frame);
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = sframe.w;
    shadowCanvas.height = sframe.h;
    const shadowCtx = shadowCanvas.getContext('2d');
    if (shadowCtx) paintHeapShadow(shadowCtx, frame);
    const shadowTex = new Texture(new BaseTexture(shadowCanvas));
    shadowTex.baseTexture.scaleMode = SCALE_MODES.LINEAR;
    const shadow = new Sprite(shadowTex);
    shadow.anchor.set(0.5, 0.5);
    shadow.tint = 0x0a1824;
    shadow.alpha = 0;
    shadow.eventMode = 'none';
    this.shadowLayer.addChild(shadow);

    const heap: HeapSprite = { view: v, sprite, shadow, centreX: 0, centreY: 0, baseTiles, radius: frame.halfW };
    this.placeHeap(heap);
    return heap;
  }

  /** Remove one heap and destroy its GPU textures with it. */
  private dropHeap(id: string): void {
    const heap = this.heaps.get(id);
    if (!heap) return;
    this.heaps.delete(id);
    heap.shadow.destroy({ texture: true, baseTexture: true });
    heap.sprite.destroy({ texture: true, baseTexture: true });
  }

  /**
   * Put a heap where its record says it stands, on the ground as it is *now*.
   *
   * The base is the heap's own (`heapBaseM`): it projects to an isometric diamond
   * `TILE_W · baseTiles` wide and `TILE_H · baseTiles` deep, centred on the tile
   * the record names, and its south vertex is the point the sprite is anchored
   * on. A heap whose rule claimed three tiles still stands on the 1.1-tile base
   * of its own earth, in the middle of them.
   * The height is read off the same terrain the water and the walk read (`tileAt`
   * with the moved ground), so a heap on ground a cut lowered sits where the state
   * says it does and not where the seed once put the surface.
   */
  private placeHeap(heap: HeapSprite): void {
    const v = heap.view;
    const s = heap.baseTiles;
    const level = tileAt(this.seed, Math.round(v.x), Math.round(v.y), this.shifts).level;
    const cx = isoX(v.x, v.y);
    // The tile's own centre, where the ground meets the heap.
    const cy = isoY(v.x, v.y, level) + TILE_H / 2;
    heap.centreX = cx;
    heap.centreY = cy;
    heap.radius = s * (TILE_W / 2);
    // The south vertex of the heap's **own** base: the point its skirt spills
    // onto the ground, and the point the sprite is anchored on.
    heap.sprite.position.set(cx, cy + (s * TILE_H) / 2);
    // Depth is the tile it stands on, so a body south of it is drawn in front and
    // a body north of it behind — the same order a boulder and a tree obey. The
    // base never reaches the next tile on its own (1.1 tiles at the heaviest a
    // body raises), so the row of the record is the row of the pile.
    heap.sprite.zIndex = depthOf(v.x, v.y, DEPTH_LAYERS.rock);
    heap.shadow.position.set(cx, cy);
    heap.shadow.zIndex = depthOf(v.x, v.y, DEPTH_LAYERS.shadowRock);
    this.poseHeapShadow(heap);
  }

  /** Reposition every heap after the ground moved under it. */
  private refreshHeaps(): void {
    for (const heap of this.heaps.values()) this.placeHeap(heap);
  }

  /**
   * One heap's shade, from the one ephemeris every object reads.
   *
   * The mound's own footprint is the shadow: it stays on the point the heap
   * stands on and grows away from the light (the same `objectShadowPose` a stone
   * and a crown use), so dawn throws it long and noon tucks it under the skirt —
   * never a fixed dark blob identical at every hour.
   */
  private poseHeapShadow(heap: HeapSprite): void {
    const sky = this.showShadows ? this.skyAt(this.camX, this.camY) : null;
    if (!sky) {
      heap.shadow.alpha = 0;
      return;
    }
    const g = sky.shadow;
    const pose = objectShadowPose(
      heap.centreX, heap.centreY, heap.radius, 1, g.length, g.angle,
      ROCK_SHADOW_STRETCH, ROCK_SHADOW_FLATTEN, SHADOW_MIN_LENGTH,
    );
    heap.shadow.position.set(pose.x, pose.y);
    heap.shadow.rotation = pose.rotation;
    heap.shadow.scale.set(pose.scaleX, pose.scaleY);
    // A shadow spreads thinner as it grows: the same darkness over a longer shape
    // (the rule every other object's shade already follows).
    const thin = 1 / (1 + Math.max(0, pose.scaleX - 1) * 0.28);
    heap.shadow.alpha = g.active ? (0.08 + g.strength * 0.42) * thin : 0;
  }

  /** Every heap's shade, from one read of the sky. */
  private applyStructureLighting(): void {
    if (this.heaps.size === 0) return;
    for (const heap of this.heaps.values()) this.poseHeapShadow(heap);
  }

  /**
   * Fade the heap that would hide the body the player is looking at.
   *
   * A heap stands between the camera and what is behind it, exactly as a roof
   * does; the selected or followed body is never hidden by one. The heap is
   * faded (never removed and never shrunk — it is still in the world) when the
   * focused body stands within its footprint or on the row just behind its pile,
   * which is the only band the draw can cover.
   */
  private refreshHeapOcclusion(): void {
    const focusId = this.followId ?? this.selectedId;
    const focus = focusId ? this.bodies.get(focusId) : null;
    for (const heap of this.heaps.values()) {
      let alpha = 1;
      if (focus) {
        const v = heap.view;
        // The pile covers what stands within its own base, never the ground its
        // rule claimed: a heap is a stride wide, not a block.
        const reach = Math.max(0.5, heap.baseTiles / 2);
        const behind = focus.view.x + focus.view.y <= v.x + v.y + reach;
        const dx = Math.abs(focus.view.x - v.x);
        const dy = Math.abs(focus.view.y - v.y);
        if (behind && dx <= reach && dy <= reach) alpha = 0.5;
      }
      if (heap.sprite.alpha !== alpha) heap.sprite.alpha = alpha;
    }
  }

  /**
   * Paint the eaten ground: a wash of sun-dried straw over the tiles a patch has
   * been stripped of, faded by how much is missing and by the tile's own seed so
   * the edge of a patch is ragged the way ground edges are.
   *
   * The colour is the palette's own dry-straw ground (`#c8aa73`) darkened, and
   * the weight is capped well below the ash: eaten ground is thinner and drier,
   * it is not a hole in the world and it must never read as a fire scar.
   */
  private paintPicks(): void {
    const g = this.pickGfx;
    if (!g) return;
    g.clear();
    if (this.picks.length === 0) return;
    const tick = this.simMinutes;
    const box = this.viewBox(TILE_W * 2);
    // The marks that still have something to show: ground that has grown back is
    // not drawn at all, and the threshold is the one the layer shares with the
    // plants rather than a second number invented here.
    for (const mark of visibleMarks(this.picks, tick)) {
      const loss = lossAt(mark, tick);
      const tile = this.loadedTile(mark.x, mark.y);
      if (!tile) continue;
      const sx = isoX(mark.x, mark.y);
      const sy = isoY(mark.x, mark.y, tile.level);
      if (sx < box.x0 || sx > box.x1 || sy < box.y0 - TILE_H || sy > box.y1 + TILE_H) continue;
      const n = seedAt(tile.seed, 61);
      // The tile's own diamond, grown a little past its edges so that neighbours
      // that were both eaten *merge* instead of reading as a lattice of separate
      // diamonds: a grazing patch is a patch, not a chequerboard. Grown rather
      // than jittered, because a jittered polygon leaves a hairline gap against
      // its neighbour and a seam is a grid showing through the meadow.
      const k = 1.18;
      const cx = sx;
      const cy = sy + TILE_H / 2;
      const grow = (px: number, py: number): [number, number] => [cx + (px - cx) * k, cy + (py - cy) * k];
      const diamond = [
        ...grow(sx, sy), ...grow(sx + TILE_W / 2, sy + TILE_H / 2),
        ...grow(sx, sy + TILE_H), ...grow(sx - TILE_W / 2, sy + TILE_H / 2),
      ];
      g.beginFill(0xbfa273, Math.min(0.62, groundWash(loss) * (0.85 + 0.3 * n)));
      g.drawPolygon(diamond);
      g.endFill();
    }
  }

  /**
   * Sweep the burnt ground: rebuild the chunks whose fires changed, then draw
   * the flames from the tiles those chunks found.
   *
   * The chunk is the unit of the work. `scarSignature` answers, for one chunk,
   * "what is burning over this ground and how far has it run"; if that has not
   * changed by a tile, the geometry is left alone — which is what makes a pan
   * free and a quarter of a second cost nothing. `SCAR_CHUNKS_PER_FRAME` is the
   * budget that keeps a zoom-out from stalling the map: the chunks a frame
   * cannot reach are asked again on the next one.
   */
  private paintFires(): void {
    let budget = SCAR_CHUNKS_PER_FRAME;
    let waiting = false;
    for (const view of this.views.values()) {
      if (!view.onScreen) continue;
      const sig = this.scarSignature(view);
      if (view.map) {
        // The strategic view has no sprites per tile: its scar is in the image
        // of the chunk, and it is asked again by the same signature that asks
        // the ash of the play band. Only when a front exists, so a zoom-out over
        // an unburnt country costs one string compare per chunk and nothing else.
        if (this.fires.length === 0 || view.mapSig === sig) continue;
        if (budget <= 0) {
          waiting = true;
          continue;
        }
        budget--;
        this.paintMapChunk(view, sig);
        continue;
      }
      const had = this.scar.get(view.key);
      if (had && had.sig === sig) continue;
      if (budget <= 0) {
        waiting = true;
        continue;
      }
      budget--;
      this.paintScarChunk(view, sig);
    }
    // A chunk that left the world takes its geometry with it: a scar is per
    // chunk now, so forgetting one is dropping one object, not rebuilding the
    // layer under the whole screen.
    for (const [key, entry] of this.scar) {
      if (this.views.has(key)) continue;
      entry.c.destroy({ children: true });
      this.scar.delete(key);
    }
    this.scarPending = waiting;
    this.drawFlames();
  }

  /**
   * What the scar over this chunk is made of, as a value.
   *
   * It changes when a front crosses a **tile** (the radii are quantised to
   * halves: a front runs at metres a minute, and a scar rebuilt for a tenth of
   * a tile four times a second is work the eye cannot see), when a front goes
   * out, and when the ash has grown back by a step of the regrowth curve. It
   * carries the ground epoch as well: ground a hand moved is ground the fire
   * has to be asked about again.
   */
  private scarSignature(view: ChunkView): string {
    const x0 = view.cx * CHUNK;
    const y0 = view.cy * CHUNK;
    const x1 = x0 + CHUNK - 1;
    const y1 = y0 + CHUNK - 1;
    const tick = this.simMinutes;
    const regrowth = FIRE.REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
    let sig = `e${this.groundEpoch}`;
    for (const fire of this.fires) {
      const shape = fireShape(fire);
      const reach = shape.reach;
      if (reach <= 0) continue;
      if (shape.cx + reach < x0 || shape.cx - reach > x1) continue;
      if (shape.cy + reach < y0 || shape.cy - reach > y1) continue;
      let radii = '';
      for (let i = 0; i < shape.radii.length; i++) radii += Math.round(shape.radii[i] * 2) + ',';
      // The ash is a function of the minute: the shade is quantised so that the
      // fortnight of a regrowth repaints a chunk a few times a day and not on
      // every simulated minute.
      const shade = fire.until == null
        ? 32
        : Math.round((1 - smoothstep(0, regrowth, Math.max(0, tick - fire.until))) * 32);
      sig += `|${fire.id}:${shade}:${fire.spent ?? 0}:${radii}`;
    }
    return sig;
  }

  /**
   * Paint one chunk of the scar, tile by tile, at each tile's own level.
   *
   * A single ellipse would be a decal lying flat over a terraced world and would
   * sink into every hill it crossed; the ash follows the ground the way the
   * tiles do. The shape — the depth field, the grains of the rim — is `scar.ts`,
   * so this pass asks the world where each tile stands (`q`, `burnt`) and hands
   * the answers over once. The tiles the flames are standing on are
   * *recorded* here and drawn by `drawFlames`, because finding them is the
   * expensive half (a distance, a sector and an edge per tile per fire) and
   * drawing them is not.
   */
  private paintScarChunk(view: ChunkView, sig: string): void {
    let entry = this.scar.get(view.key);
    if (!entry) {
      const c = new Container();
      c.eventMode = 'none';
      this.scarLayer.addChild(c);
      entry = { c, sig: '', flames: [] };
      this.scar.set(view.key, entry);
    }
    entry.sig = sig;
    entry.flames.length = 0;
    const c = entry.c;
    c.removeChildren().forEach((child) => child.destroy());
    const tick = this.simMinutes;
    const box = this.viewBox(TILE_W * 2);
    const ash: ScarTileInput[] = [];
    for (const tile of view.chunk.tiles) {
      const burnt = burntAt(this.fires, tile.x, tile.y, tick, tile);
      const front = fireHeatingAt(this.fires, tile.x, tile.y, tick, tile);
      if (burnt <= 0.02 && !front) continue;
      const sx = isoX(tile.x, tile.y);
      const sy = isoY(tile.x, tile.y, tile.level);
      if (sx < box.x0 || sx > box.x1 || sy < box.y0 - TILE_H * 2 || sy > box.y1 + TILE_H) continue;
      if (burnt > 0.02) {
        // Where this tile is inside the nearest front's own coordinate: 0 at
        // its ignition, 1 on its edge. The shape the scar is drawn in is
        // `scar.ts`'s business: an ash whose depth is a field of the ground and
        // a rim that ends in grains. Here only the world is asked, once.
        let q = Infinity;
        for (const fire of this.fires) {
          const d = fireDistance(fire, tile.x, tile.y);
          if (d < q) q = d;
        }
        ash.push({ x: tile.x, y: tile.y, sx, sy, seed: tile.seed, q, burnt });
      }
      if (front) {
        const shape = fireShape(front);
        const q = fireDistance(front, tile.x, tile.y);
        const edge = fireEdgeAt(front, tile.x, tile.y);
        const inner = edge > FIRE.FRONT_TILES ? 1 - FIRE.FRONT_TILES / edge : 0;
        const rx = tile.x - shape.cx;
        const ry = tile.y - shape.cy;
        const rl = Math.hypot(rx, ry) || 1;
        // A wind-driven front is strongest where it runs downwind: the line is
        // thinner and dimmer upwind, which is what makes the ellipse read as a
        // fire with a head instead of a burning circle.
        const along = 0.55 + 0.45 * Math.max(0, (rx * shape.dx + ry * shape.dy) / rl);
        entry.flames.push({ sx, sy, seed: tile.seed, q, inner, along, dx: shape.dx });
      }
    }
    // The ash is sprites, not fills: one texture, one tint per decal, one
    // batch. A decal is bigger than a tile and its neighbours overlap it, so
    // the carpet has no tile edges in it at any zoom (§8, s86/s88).
    const ashTex = this.art.tex('ash');
    for (const d of scarDecals(ash, TILE_W, TILE_H)) {
      const s = new Sprite(ashTex);
      s.anchor.set(0.5, 0.5);
      s.position.set(d.x, d.y);
      s.width = d.w;
      s.height = d.h;
      s.alpha = d.alpha;
      s.tint = d.tint;
      s.scale.x *= d.flipX ? -1 : 1;
      s.scale.y *= d.flipY ? -1 : 1;
      s.eventMode = 'none';
      c.addChild(s);
    }
    this.charGroundIn(view, tick);
    this.charPlantsIn(view, tick);
    // The colour of the ground is the lighting pass's to write, and that pass
    // runs every twelve seconds of wall clock: a scar painted now would lie on
    // an unburnt lawn until it came round. A chunk whose ground changed is
    // re-lit at once, and only that chunk.
    this.applyViewLighting(view, this.showShadows ? this.skyAt(this.camX, this.camY) : null);
  }

  /**
   * What the fire took from the ground of one chunk: its colour.
   *
   * The ash decals of `scar.ts` are holed, so the tile under them is part of the
   * picture; a green lawn under grey ash reads as moss (s88). The multiplier is
   * written on the ground item and applied by the lighting pass, so this walk is
   * only a change-detector: a chunk whose ground has not changed is not touched,
   * and the tint of the ground keeps moving with the sun as it always did.
   */
  private charGroundIn(view: ChunkView, tick: number): void {
    for (const item of view.ground) {
      // Only the fire changes the colour of the ground: a band that grazed a
      // meadow takes its plants, not its soil.
      const kept = this.keptFor(item.x, item.y, tick, undefined, item.seed);
      if (item.kept === kept) continue;
      item.kept = kept;
    }
    if (!view.faces.length) return;
    // The risers of the same ground. A face is drawn in the colour it was born
    // with and no pass rewrites it, so a scarp inside a scar kept its green
    // bank and cut the ash with a bright stripe; the face now takes the value
    // of the ground above it, from the same `kept`. A tile has up to three
    // faces (south-east, south-west, the brim over the cut), so the value is
    // asked once per tile and remembered for the rest of that tile's faces.
    const memo = new Map<string, number>();
    for (const face of view.faces) {
      const k = `${face.x},${face.y}`;
      let kept = memo.get(k);
      if (kept === undefined) {
        kept = this.keptFor(face.x, face.y, tick, undefined, face.seed);
        memo.set(k, kept);
      }
      if (face.kept === kept) continue;
      face.kept = kept;
      face.s.tint = faceTint(face.base, kept);
    }
  }

  /**
   * What is left of a tile's colour, faded across the rim of the scar.
   *
   * The colour of the ground is per tile — one sprite, one tint — so a burn that
   * charred every tile it touched to the same depth would draw its own edge as a
   * staircase of diamonds: the tile grid, visible exactly where the eye looks
   * (the frame of s88 at 390×844 shows it, on the lower edge of the scar). The
   * ash already thins across the last stretch of the front; the ground does the
   * same, over a wider band, so the two agree and the edge is a gradient instead
   * of a line.
   */
  private keptFor(x: number, y: number, tick: number, tile?: Tile, seed?: number): number {
    return this.charFor(x, y, tick, tile, seed).keep;
  }

  /**
   * What the fire left of one tile of the *play band*: the multiplier on its
   * colour and the ash laid over it.
   *
   * The two come from one rule (`charGround`), because the map is a picture of
   * the same ground: a scar that is a carpet of ash at 1× and a hole of dark
   * green at 25 % is the map lying about the state (s90).
   */
  private charFor(x: number, y: number, tick: number, tile?: Tile, seed?: number): { keep: number; ash: number } {
    const burnt = burntAt(this.fires, x, y, tick, tile);
    if (burnt <= 0) return { keep: 1, ash: 0 };
    let q = Infinity;
    for (const fire of this.fires) {
      const d = fireDistance(fire, x, y);
      if (d < q) q = d;
    }
    // A tile is not a cell of a grid: the front's own coordinate is nudged by
    // the tile's dice, so two neighbours on the same contour do not step in
    // brightness together and the end of the scar is a ragged edge rather than
    // an arc of diamonds.
    const dice = seed ?? tile?.seed;
    // The nudge may only cut *inwards*. Pushed outwards it burnt a tile beyond
    // the front's own edge, and one charred diamond standing out of the rim read
    // as a spike on the edge of the scar — in the map, where the tiles are
    // blended, a row of them (s90).
    if (dice !== undefined) q = Math.min(1, q + (seedAt(dice, 77) - 0.5) * 0.14);
    return charGround(burnt, q);
  }

  /**
   * Whether any tile of this chunk carries a scar.
   *
   * The strategic map is painted on a worker that has no fire state, so a chunk
   * that arrives over burning ground is painted on the frame thread instead
   * (`buildChunk`) and kept current by the sweep (`paintFires`). Asking only
   * while a front exists keeps an ordinary zoom-out free of the walk.
   */
  private chunkHasBurn(chunk: Chunk): boolean {
    if (this.fires.length === 0) return false;
    for (const tile of chunk.tiles) {
      if (this.keptFor(tile.x, tile.y, this.simMinutes, tile) < 1) return true;
    }
    return false;
  }

  /**
   * The flames, drawn from the tiles the scar pass recorded.
   *
   * Flames flicker, so they are redrawn at the pace of the eye
   * (`FLAME_REPAINT_MS`) and never at the pace of the sweep. Nothing here asks
   * the world a question: the position, the weight and the lean of every tongue
   * were decided when the chunk's scar was painted, and this only moves them.
   */
  private drawFlames(): void {
    const glow = this.fireGlow;
    if (!glow) return;
    const now = performance.now();
    if (now - this.flameReal < FLAME_REPAINT_MS) return;
    this.flameReal = now;
    glow.clear();
    const tick = this.simMinutes;
    for (const view of this.views.values()) {
      if (!view.onScreen) continue;
      const entry = this.scar.get(view.key);
      if (!entry || entry.flames.length === 0) continue;
      for (const tile of entry.flames) {
        // Flames sit on the front *line*, not across the whole burnt band: the
        // weight rises from the inner edge of the ring to the front itself, so
        // the fire is a ragged line of tongues with a glow behind it instead of
        // a band of lit tiles. Additive, because fire is light on the ground.
        const w = smoothstep(tile.inner, 1, tile.q);
        // A front is a continuous line of flames whose tongues differ in size
        // and lean, not a row of identical candles and not a spatter of dots:
        // the brightness varies a little per tile and a little with the clock.
        const flick = 0.72 + 0.28 * Math.sin(tick * 0.7 + seedAt(tile.seed, 95) * 6.283);
        const lit = w * flick * tile.along;
        if (lit < 0.05) continue;
        // A burning tile carries one to three tongues, not a single glyph: the
        // number, the place, the lean and the height come from the tile's own
        // seed, which is what stops a front from looking stamped.
        const tongues = 1 + Math.floor(seedAt(tile.seed, 94) * 3);
        const ox = tile.sx + (seedAt(tile.seed, 96) - 0.5) * TILE_W * 0.55;
        const oy = tile.sy + TILE_H / 2 + (seedAt(tile.seed, 97) - 0.5) * TILE_H * 0.3;
        glow.beginFill(0xff6a1e, 0.16 * lit);
        glow.drawEllipse(ox, oy + TILE_H * 0.15, TILE_W * 0.55, TILE_H * 0.55);
        glow.endFill();
        for (let k = 0; k < tongues; k++) {
          const s1 = seedAt(tile.seed, 100 + k * 7);
          const s2 = seedAt(tile.seed, 101 + k * 7);
          const s3 = seedAt(tile.seed, 102 + k * 7);
          const bx = ox + (k === 0 ? 0 : (s1 - 0.5) * TILE_W * 0.5);
          const by = oy + (k === 0 ? 0 : (s2 - 0.5) * TILE_H * 0.35);
          const half = TILE_W * (k === 0 ? 0.16 + 0.10 * s3 : 0.08 + 0.07 * s3);
          const tall = TILE_H * (k === 0 ? 0.30 + 0.18 * s1 : 0.16 + 0.11 * s2);
          // A tongue leans with the wind the record carries: flames run ahead
          // of the front, they do not stand up straight in a gale.
          const lean = tile.dx * tall * (0.22 + 0.2 * s3);
          glow.beginFill(0xff8a2e, (k === 0 ? 0.46 : 0.3) * lit);
          glow.drawPolygon([
            bx, by - tall, bx + half + lean, by + tall * 0.55, bx + lean * 0.5, by + tall, bx - half + lean, by + tall * 0.55,
          ]);
          glow.endFill();
          glow.beginFill(0xffd27a, (k === 0 ? 0.40 : 0.26) * lit);
          glow.drawPolygon([
            bx, by - tall * 0.55, bx + half * 0.5 + lean * 0.6, by + tall * 0.5,
            bx + lean * 0.3, by + tall * 0.8, bx - half * 0.5 + lean * 0.6, by + tall * 0.5,
          ]);
          glow.endFill();
        }
      }
    }
  }

  /**
   * What the fire took from the plants of one chunk: the colour of a standing
   * tree, the life of a tuft, a flower, a reed or a shrub.
   *
   * The simulation already says a burnt place has no food and no canopy
   * (`localSense`), and a screen that kept a green meadow under the ash would be
   * showing a world the bodies do not live in. Read from the same `burntAt`, over
   * the plants the chunk holds, so a scar and the ground under it agree.
   *
   * The value each plant was last coloured with is kept on the plant itself, so
   * a swept chunk touches only what the fire changed: a meadow of two hundred
   * plants in a chunk that has nothing burning over it is not walked at all.
   */
  private charPlantsIn(view: ChunkView, tick: number): void {
    for (const v of view.vege) {
      // What the ground has lost, from the three things that take it: a front
      // that crossed it, a band that ate it, and the herds grazing it now. The
      // heaviest of them, because a plant on burnt ground is not greener for a
      // meal beside it.
      const raw = Math.max(
        burntAt(this.fires, v.x, v.y, tick),
        pickedIn(this.pickIdx, v.x, v.y, tick),
        grazeLoss(this.herdNear, v.x, v.y),
      );
      const b = Math.round(raw * 24) / 24;
      if (v.b === b) continue;
      v.b = b;
      if (b <= 0.02) {
        if (v.s.alpha !== 1) v.s.alpha = 1;
        if (v.s.tint !== 0xffffff) v.s.tint = 0xffffff;
        continue;
      }
      if (v.kind === 'tree') {
        // A trunk and a crown are still there after a fire, and are black
        // against the ash: kept in silhouette, never removed.
        v.s.tint = 0x4a3d31;
        v.s.alpha = 1;
      } else {
        v.s.tint = 0x3b332a;
        v.s.alpha = 1 - b;
      }
    }
  }

  /** Every plant on screen, for a caller outside the sweep (a mark was grazed). */
  private charPlants(tick: number): void {
    for (const view of this.views.values()) {
      if (!view.onScreen) continue;
      this.charPlantsIn(view, tick);
    }
  }

  /** Where a hand is about to set the ground alight, drawn before it acts. */
  setFirePreview(preview: { x: number; y: number } | null): void {
    this.firePreview = preview;
    this.drawForcePreview();
  }

  /**
   * Show where a hand is about to move ground: the bowl it will take and the
   * ground it will be laid on, on the map, before anything is done.
   */
  setGroundPreview(preview: GroundPreview | null): void {
    this.groundPreview = preview;
    this.drawForcePreview();
  }

  /**
   * A tool for drawing on the ground is in the hand, or it has been put down.
   *
   * With a tool in hand a press on the map is a stroke, not a pan — the mouse
   * paints at once, and a finger holds still for `LONG_PRESS_MS` first, so a
   * drag that was meant to look around still moves the camera. The engine
   * reports the tiles the hand crosses through `onPaint`; the screen decides
   * what they mean.
   */
  setPaintMode(on: boolean): void {
    this.paintMode = on;
    this.endPaint();
    const el = this.canvas();
    el.style.cursor = on ? 'crosshair' : '';
  }

  /**
   * The elevation level of a tile under a stroke.
   *
   * A tile costs a full read of the field (`tileAt`), and a stroke can hold
   * hundreds of tiles that the hand crosses again and again while it draws. The
   * answer is a cache of a pure function, scoped to the preview: it is cleared
   * when the ground moves, because then it is not the same answer any more.
   */
  private previewLevel(tx: number, ty: number): number {
    const key = `${tx},${ty}`;
    const hit = this.previewLevels.get(key);
    if (hit != null) return hit;
    const level = tileAt(this.seed, tx, ty, this.shifts).level;
    if (this.previewLevels.size > 24_000) this.previewLevels.clear();
    this.previewLevels.set(key, level);
    return level;
  }

  /** The tiles themselves, as the diamonds they are — the body of a preview. */
  private washTiles(g: Graphics, cells: readonly number[]): void {
    for (let i = 0; i + 1 < cells.length; i += 2) {
      const tx = cells[i];
      const ty = cells[i + 1];
      const level = this.previewLevel(tx, ty);
      const sx = isoX(tx, ty);
      const sy = isoY(tx, ty, level);
      g.drawPolygon([
        sx, sy,
        sx + TILE_W / 2, sy + TILE_H / 2,
        sx, sy + TILE_H,
        sx - TILE_W / 2, sy + TILE_H / 2,
      ]);
    }
  }

  /**
   * The outline of a painted footprint: only the edges that separate a painted
   * tile from an unpainted one, so the hand sees one shape and not a grid.
   */
  private strokeCells(g: Graphics, cells: readonly number[]): void {
    // Exact keys, not a packed integer: two tiles a hundred thousand apart must
    // never answer for each other, however the camera got there.
    const painted = new Set<string>();
    for (let i = 0; i + 1 < cells.length; i += 2) {
      painted.add(`${cells[i]},${cells[i + 1]}`);
    }
    const isPainted = (x: number, y: number): boolean => painted.has(`${x},${y}`);
    for (let i = 0; i + 1 < cells.length; i += 2) {
      const tx = cells[i];
      const ty = cells[i + 1];
      const level = this.previewLevel(tx, ty);
      const nx = isoX(tx, ty);
      const ny = isoY(tx, ty, level);
      const N = { x: nx, y: ny };
      const E = { x: nx + TILE_W / 2, y: ny + TILE_H / 2 };
      const S = { x: nx, y: ny + TILE_H };
      const W = { x: nx - TILE_W / 2, y: ny + TILE_H / 2 };
      if (!isPainted(tx, ty - 1)) { g.moveTo(N.x, N.y); g.lineTo(E.x, E.y); }
      if (!isPainted(tx + 1, ty)) { g.moveTo(E.x, E.y); g.lineTo(S.x, S.y); }
      if (!isPainted(tx, ty + 1)) { g.moveTo(S.x, S.y); g.lineTo(W.x, W.y); }
      if (!isPainted(tx - 1, ty)) { g.moveTo(W.x, W.y); g.lineTo(N.x, N.y); }
    }
  }

  /**
   * Take the perturbations in force. The air of the screen is then the air of the
   * simulation, and the sky, the rain, the fog, the cloud shadows and the header
   * all shift with it — there is no second weather on this side of the wire.
   */
  setForcings(forcings: readonly ClimateForcing[]): void {
    const next = forcings ?? [];
    // Same rule as the ground: the state poll hands a fresh list every few
    // seconds, and reading the sky again from an unchanged list would snap the
    // weather the screen is blending towards.
    const sig = JSON.stringify(next);
    if (sig === this.forcingsSig) {
      this.forcings = next;
      return;
    }
    this.forcingsSig = sig;
    this.forcings = next;
    const w = this.weatherAtCamera(this.simMinutes);
    this.targetWeather = w;
    this.weatherTimer = 0;
    if (this.started) this.drawForcePreview();
  }

  /**
   * Take the requests a hand has left on the ground (S10).
   *
   * Diffed by content, exactly as the air and the ground are: every state poll
   * hands a fresh list of the same records, and redrawing on a reference change
   * would repaint the preview overlay every few seconds. The markers ride the
   * same `previewGfx` layer the hand's own previews use, so an ask and the act
   * that answers it are drawn by one pass.
   */
  setOrders(orders: readonly OrderView[] | undefined): void {
    const next = orders ?? [];
    const sig = JSON.stringify(next);
    if (sig === this.ordersSig) {
      this.orders = next;
      return;
    }
    this.ordersSig = sig;
    this.orders = next;
    this.drawForcePreview();
  }

  /**
   * Take the places the band holds (S6), diffed by content exactly as the
   * orders are. Their footprints are drawn on the same overlay layer the hand's
   * previews use, so a settlement's ground is state read off the wire and never
   * a decoration invented on this side.
   */
  setPlaces(places: readonly CampView[] | undefined): void {
    const next = places ?? [];
    const sig = JSON.stringify(next);
    if (sig === this.placesSig) {
      this.places = next;
      return;
    }
    this.placesSig = sig;
    this.places = next;
    if (this.started) this.drawForcePreview();
  }

  /**
   * Show where a hand is about to act: a ring on the ground at the tile the
   * camera is looking at, of the radius the perturbation will reach. `null`
   * clears it (and a planet-wide perturbation has no ring to draw).
   */
  setForcePreview(preview: { x: number; y: number; radiusTiles: number | null } | null): void {
    this.forcePreview = preview;
    this.drawForcePreview();
  }

  private drawForcePreview(): void {
    const g = this.previewGfx;
    if (!g) return;
    g.clear();
    // The ground each held settlement stands on (S6): its own footprint, tile by
    // tile, washed and rimmed at the elevation the map draws those tiles at. A
    // place that has become a settlement reads as a territory on the isometric
    // map; a place that has been left keeps its record in the Codex and no
    // longer paints the ground. Drawn first, under the hand's own previews.
    for (const place of this.places) {
      if (place.until !== null) continue;
      const tiles = place.settlement?.footprint;
      if (!tiles || tiles.length === 0) continue;
      const cells: number[] = [];
      for (const tile of tiles) cells.push(tile.x, tile.y);
      g.lineStyle({ width: 0, color: 0, alpha: 0 });
      g.beginFill(0xd9b37a, 0.12);
      this.washTiles(g, cells);
      g.endFill();
      g.lineStyle({ width: 1.5, color: 0xd9b37a, alpha: 0.55 });
      this.strokeCells(g, cells);
      g.lineStyle({ width: 0, color: 0, alpha: 0 });
    }
    // A ground preview draws both rings: the bowl that goes down and the ground
    // the same matter is laid on, which is not a decoration but the act itself.
    const gp = this.groundPreview;
    if (gp) {
      const preview: GroundShift = {
        id: 'preview', x: gp.x, y: gp.y, radiusTiles: gp.radiusTiles, dropM: 1,
        spreadTiles: gp.spreadTiles, tick: 0, by: '',
        cells: [...gp.cells], mode: gp.mode,
      };
      const shape = groundShapeOf(this.seed, preview);
      const tint = GROUND_TINTS[gp.mode];
      /**
       * A wash, with no stroke.
       *
       * `lineStyle` persists in Pixi until it is changed, so a fill drawn after
       * the rim is *also* stroked: every tile of the deposit came out outlined
       * and the preview read as a lattice of diamonds across half the map —
       * measured on the captures of session 66, and the reason this helper
       * exists. A fill never inherits a rim.
       */
      const wash = (cells: readonly number[], colour: number, alpha: number): void => {
        if (!cells.length) return;
        g.lineStyle({ width: 0, color: 0, alpha: 0 });
        g.beginFill(colour, alpha);
        this.washTiles(g, cells);
        g.endFill();
      };
      // Where the matter comes to rest, drawn as the ground it covers and not as
      // a ring around its middle: the bell has an extent, the map has tiles, and
      // a lone ellipse beside a stroke was the one part of this preview a player
      // could not read. The wash is the same verb's colour at a lower alpha —
      // the same act, the other end of it. Drawn first because it is the quietest.
      if (shape.depositR > 0) {
        const deposit: number[] = [];
        const r = shape.depositR;
        for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
          for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
            if (Math.hypot(dx, dy) > r) continue;
            deposit.push(Math.round(shape.depositX) + dx, Math.round(shape.depositY) + dy);
          }
        }
        wash(deposit, tint.wash, 0.16);
      }
      // The water, and the only loud thing on the map: where the ground the hand
      // is about to move will stand under water, and where water standing on it
      // now will be gone. It is the one outcome the hand cannot see in the ground
      // itself, so it is painted over the ground and under the rim.
      wash(gp.wet ?? [], 0x2f6ea8, 0.55);
      wash(gp.drained ?? [], 0xc9a86a, 0.34);
      // The footprint the hand painted, tile by tile: the map shows the hole
      // it is about to make where the hole will be, not a ring around it.
      //
      // Each verb has its own colour, and the choice is legibility, not
      // decoration: on grass a hole reads dark navy, a bank warm amber, a
      // terrace and a filling as two pale washes of different hue and rim, and
      // a rake violet — five acts a player must be able to tell apart
      // **before** pressing.
      wash(gp.cells, tint.wash, tint.alpha);
      // The rim last and only once, so the footprint reads as one shape: the
      // edges that separate painted ground from unpainted, and nothing else.
      g.lineStyle({ width: 2.5, color: tint.rim, alpha: 1 });
      this.strokeCells(g, gp.cells);
    }
    // The spark and the way the wind will carry it: the same air the server will
    // read at the act, drawn where the hand is pointing. A fire that will not
    // spread is still drawn — the ring is a place, not a promise of size.
    const fp = this.firePreview;
    if (fp) {
      const level = tileAt(this.seed, Math.round(fp.x), Math.round(fp.y), this.shifts).level;
      const cx = isoX(fp.x, fp.y);
      const cy = isoY(fp.x, fp.y, level) + TILE_H / 2;
      const air = this.weatherAtCamera(this.simMinutes);
      // `windDir` is where the air comes from, clockwise from north; the flames
      // run the other way. North is −y, east is +x.
      const fx = -Math.sin(air.windDir);
      const fy = Math.cos(air.windDir);
      // A world direction in the isometric projection: a step (dx, dy) moves the
      // screen by ((dx − dy)·W/2, (dx + dy)·H/2).
      const len = Math.hypot(fx, fy) || 1;
      const runX = ((fx - fy) / len) * (TILE_W * 1.6);
      const runY = ((fx + fy) / len) * (TILE_H * 1.6);
      const rx = TILE_W / Math.SQRT2;
      const ry = TILE_H / Math.SQRT2;
      g.lineStyle({ width: 7, color: 0x1b0f06, alpha: 0.35 });
      g.drawEllipse(cx, cy, rx, ry);
      g.lineStyle({ width: 3, color: 0xffb066, alpha: 0.95 });
      g.drawEllipse(cx, cy, rx, ry);
      g.lineStyle({ width: 4, color: 0x1b0f06, alpha: 0.35 });
      g.moveTo(cx, cy);
      g.lineTo(cx + runX, cy + runY);
      g.lineStyle({ width: 2, color: 0xffd9a8, alpha: 0.95 });
      g.moveTo(cx, cy);
      g.lineTo(cx + runX, cy + runY);
    }
    // The requests a hand has left on the ground (S10): a diamond where the ask
    // stands and a small stake at its centre, so the ask reads as something
    // planted at a place. Cool while nobody has taken it, warmer once a body has
    // picked the work up of its own will — the marker shows the world's answer,
    // it does not promise one. Drawn before the previews so an act the hand is
    // weighing stands over the ask it is about.
    for (const o of this.orders) {
      if (o.structureId != null) continue;
      const level = tileAt(this.seed, Math.round(o.x), Math.round(o.y), this.shifts).level;
      const cx = isoX(o.x, o.y);
      const cy = isoY(o.x, o.y, level) + TILE_H / 2;
      const rx = TILE_W / Math.SQRT2;
      const ry = TILE_H / Math.SQRT2;
      const rim = o.takenBy != null ? 0x8fe3c8 : 0xf2c877;
      g.lineStyle({ width: 6, color: 0x0b1622, alpha: 0.4 });
      g.drawEllipse(cx, cy, rx, ry);
      g.lineStyle({ width: 2.5, color: rim, alpha: 0.95 });
      g.drawEllipse(cx, cy, rx, ry);
      g.lineStyle({ width: 2, color: rim, alpha: 0.95 });
      g.moveTo(cx, cy);
      g.lineTo(cx, cy - TILE_H * 1.2);
      g.beginFill(rim, 0.9);
      g.drawCircle(cx, cy - TILE_H * 1.2, 3.5);
      g.endFill();
    }
    const p = this.forcePreview;
    // The ring is where an act would land, not a layer of weather: hiding the
    // rain must never hide the ground the hand is pointing at.
    if (!p || !p.radiusTiles) return;
    const level = tileAt(this.seed, Math.round(p.x), Math.round(p.y), this.shifts).level;
    const cx = isoX(p.x, p.y);
    const cy = isoY(p.x, p.y, level) + TILE_H / 2;
    // A disc of tiles is an ellipse on screen: a tile step in x or in y moves the
    // projection by half a tile, so the semiaxes are the tile size over √2.
    const rx = (p.radiusTiles * TILE_W) / Math.SQRT2;
    const ry = (p.radiusTiles * TILE_H) / Math.SQRT2;
    // Gold on a sunlit meadow is a line that disappears: the edge is a dark
    // stroke under a bright one, so it reads on grass, sand and snow alike, and
    // the fill stays faint enough to leave the ground legible.
    g.lineStyle({ width: 7, color: 0x0b1622, alpha: 0.45 });
    g.drawEllipse(cx, cy, rx, ry);
    g.lineStyle({ width: 3, color: 0xf7dc9a, alpha: 0.95 });
    g.drawEllipse(cx, cy, rx, ry);
    g.beginFill(0xf2c877, 0.1);
    g.drawEllipse(cx, cy, rx, ry);
    g.endFill();
  }

  // -------------------------------------------------------------------------
  // Camera
  // -------------------------------------------------------------------------

  private applyCamera(): void {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.worldLayer.scale.set(this.zoom);
    this.worldLayer.x = Math.round(w / 2 - isoX(this.camX, this.camY) * this.zoom);
    const freeH = Math.max(120, h - this.viewInsetBottom);
    this.worldLayer.y = Math.round(freeH / 2 - (isoY(this.camX, this.camY, this.camLevel) + TILE_H / 2) * this.zoom);
    this.placeVeils();
  }

  /**
   * The veils cover the viewport *in world units*, so they pan and zoom with the
   * ground they grade: the rectangle is the screen expressed in the world layer's
   * own coordinates (`veilRect`), recomputed wherever that transform is.
   *
   * "Wherever" is the whole point: it used to be called only by `applyCamera`, so
   * a zoom or a drag — which move the layer without it — left the night veil at
   * the size and place of the zoom level before. At night that is a dark
   * rectangle of half the screen over a world that is no longer graded. Every
   * path that touches the transform now comes through here, and the frame loop
   * calls it too, so no future path can miss it. Identical rectangles are
   * skipped: a still camera costs one string compare.
   */
  private placeVeils(): void {
    if (!this.nightVeil) return;
    const r = veilRect(this.app.screen.width, this.app.screen.height, this.zoom, this.worldLayer.x, this.worldLayer.y);
    const key = `${r.x.toFixed(2)},${r.y.toFixed(2)},${r.w.toFixed(2)},${r.h.toFixed(2)}`;
    if (key === this.veilPlaced) return;
    this.veilPlaced = key;
    for (const v of [this.nightVeil, this.stormVeil, this.nightHaze]) {
      v.position.set(r.x, r.y);
      v.width = r.w;
      v.height = r.h;
    }
  }

  focus(x: number, y: number, level?: number, instant = false): void {
    const jumped = Math.hypot(x - this.camX, y - this.camY) > WEATHER_SNAP_TILES;
    this.camX = x;
    this.camY = y;
    if (level !== undefined) this.camLevel = level;
    const tile = this.loadedTile(Math.round(x), Math.round(y));
    if (!level && tile) this.camLevel = tile.level;
    // A jump is a different air (see `snapWeather`); a walk is the same one.
    if (jumped) this.snapWeather();
    this.applyCamera();
    this.updateVisible(instant);
  }

  private loadedTile(x: number, y: number): Tile | null {
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const view = this.views.get(`${cx},${cy}`);
    if (!view) return null;
    const i = x - cx * CHUNK;
    const j = y - cy * CHUNK;
    return view.chunk.tiles[j * CHUNK + i] ?? null;
  }

  private screenCenterTile(): { x: number; y: number; level: number; height: number; biome: BiomeId } {
    const sx = this.app.screen.width / 2;
    const sy = this.app.screen.height / 2;
    const wx = (sx - this.worldLayer.x) / this.zoom;
    const wy = (sy - this.worldLayer.y) / this.zoom;
    // The middle of the screen, on the ground that is there: the same levelled
    // inverse the pointer uses, so the place the map calls "here" is the place
    // the hand points at.
    const t = screenToTileLevelled(wx, wy, (tx, ty) => tileAt(this.seed, Math.round(tx), Math.round(ty), this.shifts).level);
    const x = Math.round(t.x);
    const y = Math.round(t.y);
    const tile = this.loadedTile(x, y);
    const height = tile ? tile.terrainHeight : heightWith(this.seed, x, y, this.shifts);
    const level = tile ? tile.level : 0;
    const biome = tile ? tile.biome : classifyBiome(
      { height, temperature: 15, moisture: 0.5, continent: 0.7, mountain: 0, ridge: 0, plateau: 0, latitude: latitudeAt(y), slope: 0, gradX: 0, gradY: 0 },
      { kind: null, surface: height, depth: 0 },
    );
    return { x, y, level, height, biome };
  }

  // -------------------------------------------------------------------------
  // The band: bodies on the ground
  // -------------------------------------------------------------------------

  /**
   * Put the band on the map.
   *
   * Every body is a 2D sprite standing on its own tile at its own elevation,
   * depth-sorted into the same painter order as the grass and the trees, with
   * its own silhouette shadow thrown by the same ephemeris. What the caller
   * passes is the *view* of a body (see `BodyView`), so the map can never show
   * something the simulation does not have.
   */
  setBodies(views: BodyView[]): void {
    if (this.destroyed) return;
    const seen = new Set<string>();
    for (const v of views) {
      seen.add(v.id);
      let item = this.bodies.get(v.id);
      if (!item) {
        item = this.createBodySprite(v);
        this.bodies.set(v.id, item);
      }
      item.view = v;
      // A corpse is still. It has no walk cycle to advance and no reason to be
      // eased across the ground: the dead do not glide, and a body that appeared
      // to twitch while the band slept was a body the map was still animating.
      item.moving = v.alive && Math.hypot(v.x - item.prevX, v.y - item.prevY) > 0.015;
      item.prevX = v.x;
      item.prevY = v.y;
      if (!v.alive) item.moving = false;
      const pose = poseFor(lookOf(v), v.facing, item.moving, this.simMinutes);
      const key = `${bodyKey(lookOf(v), pose)}|${Math.round(this.bodyScale * 4)}`;
      if (key !== item.key) {
        item.key = key;
        this.paintBodyInto(item, pose);
      }
      const sx = isoX(v.x, v.y);
      // A body the air is taking back settles into the ground it is becoming;
      // the amount is the world's state, and the drawing only reads it.
      const decay = v.alive ? 0 : (v.decay ?? 0);
      const sy = isoY(v.x, v.y, v.level) + TILE_H / 2 + decaySinkPx(decay);
      item.sprite.tint = decay > 0.01 ? decayTint(decay) : 0xffffff;
      item.sprite.alpha = decay > 0.01 ? decayAlpha(decay) : 1;
      item.targetX = sx;
      item.targetY = sy;
      // A body that jumped — a new spawn, a reload, a god-game relocation — is
      // cut to its new place instead of gliding across the map.
      if (Math.hypot(sx - item.renderX, sy - item.renderY) > 240) {
        item.renderX = sx;
        item.renderY = sy;
      }
      item.sprite.position.set(item.renderX, item.renderY);
      item.sprite.zIndex = depthOf(v.x, v.y, DEPTH_LAYERS.body) + ((v.x + v.y) % 1) * 0.9;
      item.shadow.zIndex = item.sprite.zIndex - 1;
      item.marker.position.set(item.renderX, item.renderY);
      item.marker.zIndex = item.sprite.zIndex - 0.5;
    }
    // A body that is no longer in the world leaves no sprite behind.
    for (const [id, item] of this.bodies) {
      if (seen.has(id)) continue;
      item.sprite.destroy();
      item.shadow.destroy();
      item.marker.destroy();
      // The textures belong to the body: they go with it.
      item.tex.destroy(true);
      item.shadowTex.destroy(true);
      item.canvas.width = 0;
      item.canvas.height = 0;
      item.shadowCanvas.width = 0;
      item.shadowCanvas.height = 0;
      this.bodies.delete(id);
    }
    if (this.selectedId && !this.bodies.has(this.selectedId)) {
      this.selectedId = null;
      this.opts.onSelect?.(null);
    }
    if (this.followId && !this.bodies.has(this.followId)) this.followId = null;
    if (this.askedId && !this.bodies.has(this.askedId)) this.askedId = null;
    // Where the living are, read off the bodies that just arrived: the home
    // control has to follow a band that walked away from the spawn, and the
    // secondary control has to offer the other groups. It is a grouping of
    // positions the world already sent, never a place the screen invents.
    this.anchors = peopleAnchors([...this.bodies.values()].map((item) => item.view), this.clusterTiles);
    if (this.peopleAt >= this.anchors.length) this.peopleAt = 0;
    this.refreshMarkers();
    this.applyBodyLighting();
  }

  private createBodySprite(v: BodyView): BodySprite {
    const pose = poseFor(lookOf(v), v.facing, false, this.simMinutes);
    const frame = bodyFrame(v.heightM, pose.lying, this.bodyScale);
    const canvas = document.createElement('canvas');
    canvas.width = frame.w;
    canvas.height = frame.h;
    const ctx = canvas.getContext('2d')!;
    paintBody(ctx, frame.w, frame.h, lookOf(v), pose, false, this.bodyScale);
    const tex = new Texture(new BaseTexture(canvas));
    tex.baseTexture.scaleMode = SCALE_MODES.NEAREST;

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = frame.w;
    shadowCanvas.height = frame.h;
    const shadowCtx = shadowCanvas.getContext('2d')!;
    paintBody(shadowCtx, frame.w, frame.h, lookOf(v), pose, true, this.bodyScale);
    const shadowTex = new Texture(new BaseTexture(shadowCanvas));
    shadowTex.baseTexture.scaleMode = SCALE_MODES.NEAREST;

    const sprite = new Sprite(tex);
    sprite.anchor.set(0.5, 1);
    sprite.scale.set(1 / this.bodyScale);
    sprite.eventMode = 'none';
    this.objectLayer.addChild(sprite);
    const shadow = new Sprite(shadowTex);
    // Anchored at the feet of its own silhouette: the shadow grows out of the
    // body's contact with the ground, never slides away from it.
    shadow.anchor.set(0.5, 1);
    // The shadow is scaled in `applyBodyLighting`, which owns its flattening:
    // only the texel density is undone here.
    shadow.tint = 0x0a1824;
    shadow.alpha = 0.3;
    shadow.eventMode = 'none';
    this.shadowLayer.addChild(shadow);
    // The marker is how the player finds the body they are looking at: a ring
    // under the feet plus a chevron over the head, never a name.
    const marker = new Graphics();
    marker.beginFill(0x8fd0ff, 0.28);
    marker.drawEllipse(0, 0, 15, 7.5);
    marker.endFill();
    marker.lineStyle(1.5, 0xd6ecff, 0.85);
    marker.drawEllipse(0, 0, 15, 7.5);
    // The chevron sits just over the body's ground point, not over the head it
    // would have if it were standing: a body asleep or dead is low, and a
    // marker floating two metres above it belongs to nothing.
    marker.beginFill(0xd6ecff, 0.95);
    marker.moveTo(-4, -30);
    marker.lineTo(4, -30);
    marker.lineTo(0, -22);
    marker.closePath();
    marker.endFill();
    marker.visible = false;
    marker.eventMode = 'none';
    this.objectLayer.addChild(marker);
    const startX = isoX(v.x, v.y);
    const startY = isoY(v.x, v.y, v.level) + TILE_H / 2;
    sprite.position.set(startX, startY);
    marker.position.set(startX, startY);
    return {
      view: v, sprite, shadow, marker, key: '', canvas, ctx, tex,
      shadowCanvas, shadowCtx, shadowTex, prevX: v.x, prevY: v.y, moving: false,
      targetX: startX, targetY: startY, renderX: startX, renderY: startY,
      shadowDX: 0, shadowDY: 0,
    };
  }

  /**
   * Repaint a body into its own canvases.
   *
   * The frame is resized only when the pose needs a different one (a standing
   * body becoming a lying one, or a zoom band change); otherwise the same canvas
   * is cleared and redrawn and its texture is re-uploaded. Nothing is allocated
   * per pose change, which is what makes a band of people walk without leaking.
   */
  private paintBodyInto(item: BodySprite, pose: BodyPose): void {
    const v = item.view;
    const frame = bodyFrame(v.heightM, pose.lying, this.bodyScale);
    const look = lookOf(v);
    for (const part of [false, true] as const) {
      const canvas = part ? item.shadowCanvas : item.canvas;
      const ctx = part ? item.shadowCtx : item.ctx;
      let tex = part ? item.shadowTex : item.tex;
      if (canvas.width !== frame.w || canvas.height !== frame.h) {
        canvas.width = frame.w;
        canvas.height = frame.h;
        // A resized canvas is a new texture as well: the drawing comes after, so
        // the old texture stays until the canvas has the new picture on it. (A
        // body that lay down used to vanish until its pose changed again.)
        const old = tex;
        tex = new Texture(new BaseTexture(canvas));
        tex.baseTexture.scaleMode = SCALE_MODES.NEAREST;
        if (part) {
          item.shadowTex = tex;
          item.shadow.texture = tex;
        } else {
          item.tex = tex;
          item.sprite.texture = tex;
        }
        old.destroy(true);
      }
      if (part && !pose.lying) {
        // A standing body casts a plan view, not its standing portrait squashed
        // into the grass (see `paintBodyFootprint`).
        ctx.clearRect(0, 0, frame.w, frame.h);
        paintBodyFootprint(ctx, frame.w, frame.h, look, this.bodyScale);
      } else {
        paintBody(ctx, frame.w, frame.h, look, pose, part, this.bodyScale);
      }
      tex.baseTexture.update();
    }
  }

  /** The band's shadows, from the same ephemeris that lights the ground. */
  private applyBodyLighting(): void {
    if (this.bodies.size === 0) return;
    const sky = this.showShadows ? this.skyAt(this.camX, this.camY) : null;
    const g = sky?.shadow;
    for (const item of this.bodies.values()) {
      const v = item.view;
      if (!g || !g.active) {
        item.shadow.alpha = 0;
        continue;
      }
      // The shadow is the body's own plan view — hips, back, shoulders, head —
      // laid along the light: the sprite's standing axis is turned to the
      // shadow's ground direction (`g.angle`, the same one the stones and the
      // trees use) and flattened, then stretched as the source drops. One light,
      // one formula, and a person no longer casts the same dark ellipse as a
      // pebble.
      const lying = v.onGround;
      if (lying) {
        // A body on the ground throws the shade of a body on the ground: its own
        // lying silhouette, a hair away from the light. It is never turned to the
        // light like a standing figure — that is what made a sleeping body's
        // shadow sweep around it all night and read as a corpse moving.
        item.shadow.rotation = 0;
        item.shadow.scale.set(1 / this.bodyScale, 0.94 / this.bodyScale);
        // A long dusk shade on a still body is the same soft patch as a noon
        // one: the stretch a standing figure earns does not belong to a sleeper.
        item.shadowDX = g.dirX * 2;
        item.shadowDY = g.dirY * 1;
        item.shadow.alpha = (v.alive ? 0.34 : 0.3) * (0.35 + g.strength * 0.65);
      } else {
        // Painted at `bodyScale` texels per world pixel, so the world-space shape
        // is that stretch divided back out. The plan view lies flat on the
        // ground; how far it reaches is the ephemeris' shadow length. One
        // transform for everything that stands (`standingShadow`).
        const sh = standingShadow(g, 1 / this.bodyScale, v.heightM);
        item.shadow.rotation = sh.rotation;
        item.shadow.scale.set(sh.sx, sh.sy);
        item.shadowDX = sh.dx;
        item.shadowDY = sh.dy;
        item.shadow.alpha = sh.alpha;
      }
      this.placeBodyShadow(item);
    }
  }

  /** The shadow sits where the *drawn* body's feet are, never where the last
   * snapshot put them: the walk ease below carries both together. */
  private placeBodyShadow(item: BodySprite): void {
    item.shadow.position.set(item.renderX + item.shadowDX, item.renderY + item.shadowDY);
  }

  // -------------------------------------------------------------------------
  // The herds: animals on the ground
  // -------------------------------------------------------------------------

  /** The ground one herd cell founds, memoised: a pure function of the seed. */
  private landOfCell(cx: number, cy: number): HerdLand {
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
   * Draw the herds around the camera, and keep what they graze readable.
   *
   * The *set* of herds is asked once per `REFRESH_MINUTES` of simulated time (or
   * when the camera walks past half a sensing block), and it is the same
   * `herdsNear` call the body layer makes: the animals a viewer sees are the
   * animals a body standing there can take. The *position* of every animal is
   * recomputed each frame from the minute, so a herd walks smoothly instead of
   * stepping twenty minutes at a time.
   *
   * In the overview band an animal is below a pixel: the drawing stops and the
   * set is dropped, so the play band asks again when it comes back. Nothing
   * leaves the world — the herds exist whether or not anything is drawn.
   */
  private updateFauna(dt: number): void {
    if (this.destroyed) return;
    if (isOverviewZoom(this.zoom)) {
      this.clearFauna();
      this.herdNear = [];
      this.herdQueryMinute = Number.NaN;
      return;
    }
    const minute = this.simMinutes;
    const box = this.viewBox(TILE_W);
    // The tile-space radius that reaches a corner of the box. A tile `(a, b)`
    // away lands at `((a−b)·TILE_W/2, (a+b)·TILE_H/2)`, so the corner `(rw, rh)`
    // is reached by `a = (rw+rh)/2`, `b = (rh−rw)/2` — already in tiles.
    const rw = (box.x1 - box.x0) / TILE_W;
    const rh = (box.y1 - box.y0) / TILE_H;
    const radius = Math.hypot((rw + rh) / 2, (rh - rw) / 2) + FAUNA.GRAZE_TILES + 2;

    const walked = Math.abs(this.camX - this.herdQueryX) > FAUNA.SENSE_GRID_TILES / 2
      || Math.abs(this.camY - this.herdQueryY) > FAUNA.SENSE_GRID_TILES / 2;
    const late = !(Math.abs(minute - this.herdQueryMinute) < FAUNA.REFRESH_MINUTES);
    if (walked || late) {
      this.herdQueryX = this.camX;
      this.herdQueryY = this.camY;
      this.herdQueryMinute = minute;
      this.herdNear = herdsNear(
        this.seed, this.camX, this.camY, radius, minute, this.herdIdx, (cx, cy) => this.landOfCell(cx, cy),
      );
      // The sward under the camera has a different herd on it now: the plants
      // are read again through the one formula of grazing (`grazeLoss`). The
      // sweep is budgeted in real time, so a pan across a country does not walk
      // every plant of nine chunks eight times a second — the plants that wait
      // are read on the next frame that may, never dropped.
      const now = performance.now();
      if (now - this.grazeSweptReal > GRAZE_SWEEP_MS) {
        this.grazeSweptReal = now;
        this.charPlants(minute);
      }
    }

    this.faunaTimer += dt;
    const repaint = this.faunaTimer > 130;
    if (repaint) this.faunaTimer = 0;
    const cull = this.viewBox(TILE_W * 2);
    const light = this.showShadows ? this.skyAt(this.camX, this.camY).shadow : null;
    const seen = new Set<string>();
    for (const near of this.herdNear) {
      const land = this.landOfCell(near.cx, near.cy);
      // The herds the query found, at *this* frame's minute: the population is
      // the cell's, minus what the band has taken (the index holds the marks).
      const herd = herdAt(this.seed, near.cx, near.cy, minute, this.herdIdx, land);
      if (!herd) continue;
      const traits = FAUNA_SPECIES[herd.species];
      for (let i = 0; i < herd.animals.length; i++) {
        const a = herd.animals[i];
        const sx = isoX(a.x, a.y);
        const tile = this.loadedTile(Math.round(a.x), Math.round(a.y));
        const sy = isoY(a.x, a.y, tile ? tile.level : herd.level) + TILE_H / 2;
        if (sx < cull.x0 || sx > cull.x1 || sy < cull.y0 - TILE_H || sy > cull.y1 + TILE_H) continue;
        const key = `${herd.cx},${herd.cy}#${i}`;
        seen.add(key);
        const look: AnimalLook = { species: herd.species, size: a.size, shoulderM: traits.shoulderM };
        // The animal's heading is a bearing in tiles (`HerdAnimal.facing`) and the
        // painters take the same octant a body's sprite takes: converted once,
        // here, so the frame, the view and the mirror all read one number.
        const octant = facingToward(a.facing);
        const view = animalView(octant);
        let item = this.fauna.get(key);
        if (!item) {
          item = this.createFaunaSprite(look, view, octant, a.step);
          this.fauna.set(key, item);
        }
        // The walk cycle is the herd's own phase (`HerdAnimal.step`), and it only
        // turns while the animal really moves: a grazing herd has still legs.
        item.moving = Math.abs(sx - item.targetX) + Math.abs(sy - item.targetY) > 0.02;
        item.targetX = sx;
        item.targetY = sy;
        if (Math.hypot(sx - item.renderX, sy - item.renderY) > 240) {
          item.renderX = sx;
          item.renderY = sy;
        }
        const ease = 1 - Math.exp(-dt / 90);
        item.renderX += (item.targetX - item.renderX) * ease;
        item.renderY += (item.targetY - item.renderY) * ease;
        item.sprite.position.set(item.renderX, item.renderY);
        // The same painter order as everything that stands, a hair behind a body
        // on the same tile (a person standing among the animals is the subject)
        // and each animal of a herd on its own step, so two are never flush.
        const depth = depthOf(a.x, a.y, DEPTH_LAYERS.body) - 0.06
          + ((a.x + a.y) % 1) * 0.9 + (i % 8) * 0.01;
        item.sprite.zIndex = depth;
        item.shadow.zIndex = depth - 0.5;
        const paintKey = `${view}|${Math.round(this.bodyScale * 4)}|${item.moving}|${Math.round(a.step * 4)}`;
        if (repaint && paintKey !== item.key) {
          item.key = paintKey;
          this.paintFaunaInto(item, look, view, octant, a.step);
        }
        if (!light || !light.active) {
          item.shadow.alpha = 0;
        } else {
          const sh = standingShadow(light, 1 / this.bodyScale, traits.shoulderM * a.size);
          item.shadow.rotation = sh.rotation;
          item.shadow.scale.set(sh.sx, sh.sy);
          item.shadow.alpha = sh.alpha;
          item.shadow.position.set(item.renderX + sh.dx, item.renderY + sh.dy);
        }
      }
    }
    // An animal that left the view leaves no sprite behind.
    for (const [key, item] of this.fauna) {
      if (seen.has(key)) continue;
      this.destroyFaunaSprite(item);
      this.fauna.delete(key);
    }
  }

  private createFaunaSprite(look: AnimalLook, view: AnimalView, octant: number, step: number): FaunaSprite {
    const frame = animalFrame(look, view, this.bodyScale);
    const canvas = document.createElement('canvas');
    canvas.width = frame.w;
    canvas.height = frame.h;
    const ctx = canvas.getContext('2d')!;
    paintAnimal(ctx, frame.w, frame.h, look, octant, step, false, false, this.bodyScale);
    const tex = new Texture(new BaseTexture(canvas));
    tex.baseTexture.scaleMode = SCALE_MODES.NEAREST;

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = frame.w;
    shadowCanvas.height = frame.h;
    const shadowCtx = shadowCanvas.getContext('2d')!;
    paintAnimal(shadowCtx, frame.w, frame.h, look, octant, step, false, true, this.bodyScale);
    const shadowTex = new Texture(new BaseTexture(shadowCanvas));
    shadowTex.baseTexture.scaleMode = SCALE_MODES.NEAREST;

    const sprite = new Sprite(tex);
    sprite.anchor.set(0.5, 1);
    sprite.scale.set(1 / this.bodyScale);
    sprite.eventMode = 'none';
    this.objectLayer.addChild(sprite);
    const shadow = new Sprite(shadowTex);
    shadow.anchor.set(0.5, 1);
    shadow.tint = 0x0a1824;
    shadow.alpha = 0.3;
    shadow.eventMode = 'none';
    this.shadowLayer.addChild(shadow);
    return {
      species: look.species, key: '', sprite, shadow, canvas, ctx, tex,
      shadowCanvas, shadowCtx, shadowTex,
      targetX: 0, targetY: 0, renderX: 0, renderY: 0, moving: false,
    };
  }

  /**
   * What the map is drawing of the fauna, for the capture script's scale and art
   * gates: the species, the height in screen pixels of each animal at the current
   * zoom (the same unit the human floors are measured in) and whether it casts a
   * shadow. An animal is drawn from its own shoulder height through
   * `BODY_PX_PER_M`, so this is the number a floor can be asserted against.
   */
  faunaAudit(): { species: string; px: number; shadow: boolean }[] {
    const out: { species: string; px: number; shadow: boolean }[] = [];
    for (const f of this.fauna.values()) {
      out.push({ species: f.species, px: Math.round(f.sprite.height * this.zoom), shadow: f.shadow.alpha > 0 });
    }
    return out;
  }

  /** Repaint one animal into its own two canvases, resizing only if the frame needs it. */
  private paintFaunaInto(item: FaunaSprite, look: AnimalLook, view: AnimalView, octant: number, step: number): void {
    const frame = animalFrame(look, view, this.bodyScale);
    for (const part of [false, true] as const) {
      const canvas = part ? item.shadowCanvas : item.canvas;
      const ctx = part ? item.shadowCtx : item.ctx;
      let tex = part ? item.shadowTex : item.tex;
      if (canvas.width !== frame.w || canvas.height !== frame.h) {
        canvas.width = frame.w;
        canvas.height = frame.h;
        // A resized canvas is a new texture as well (see `paintBodyInto`): the
        // drawing comes after, so the old texture stays until the new picture is
        // on the canvas.
        const old = tex;
        tex = new Texture(new BaseTexture(canvas));
        tex.baseTexture.scaleMode = SCALE_MODES.NEAREST;
        if (part) {
          item.shadowTex = tex;
          item.shadow.texture = tex;
        } else {
          item.tex = tex;
          item.sprite.texture = tex;
        }
        old.destroy(true);
      }
      paintAnimal(ctx, frame.w, frame.h, look, octant, step, item.moving, part, this.bodyScale);
      tex.baseTexture.update();
    }
  }

  private destroyFaunaSprite(item: FaunaSprite): void {
    item.sprite.destroy();
    item.shadow.destroy();
    item.tex.destroy(true);
    item.shadowTex.destroy(true);
    item.canvas.width = 0;
    item.canvas.height = 0;
    item.shadowCanvas.width = 0;
    item.shadowCanvas.height = 0;
  }

  private clearFauna(): void {
    if (this.fauna.size === 0) return;
    for (const item of this.fauna.values()) this.destroyFaunaSprite(item);
    this.fauna.clear();
  }

  /** Select a body (or nothing). Raises `onSelect`, never changes the world. */
  selectBody(id: string | null): void {
    if (id && !this.bodies.has(id)) return;
    this.selectedId = id;
    this.refreshMarkers();
    this.opts.onSelect?.(id);
  }

  getSelected(): string | null {
    return this.selectedId;
  }

  /**
   * Mark the body the menu is about, without opening its sheet.
   *
   * Passing `null` takes the mark away — the question has been answered or
   * dropped. It never raises `onSelect`: what is drawn is a mark, not a
   * selection, and the sheet stays closed until the player asks for it.
   */
  askBody(id: string | null): void {
    if (id && !this.bodies.has(id)) return;
    if (this.askedId === id) return;
    this.askedId = id;
    this.refreshMarkers();
  }

  /** Lock the camera onto a body. Passing null releases it. */
  followBody(id: string | null): void {
    if (id && !this.bodies.has(id)) return;
    this.followId = id;
    this.selectedId = id ?? this.selectedId;
    this.followAnchor = null;
    this.refreshMarkers();
  }

  /**
   * Reserve the bottom of the screen for a panel, and re-centre the camera.
   *
   * The reserve is capped at 65 % of the viewport: a panel may never swallow the
   * frame, because the free strip has to stay big enough to show the body the
   * panel is describing. The ceiling is a viewport fact, not a world cap.
   */
  setViewInset(bottomPx: number): void {
    const ceiling = Math.max(120, Math.round(this.app.screen.height * 0.65));
    const value = Math.max(0, Math.min(ceiling, Math.round(bottomPx)));
    if (value === this.viewInsetBottom) return;
    this.viewInsetBottom = value;
    this.applyCamera();
    this.updateVisible(false);
  }

  isFollowing(): string | null {
    return this.followId;
  }

  /**
   * Where a body stands **on the screen**, in CSS pixels, for a DOM overlay.
   *
   * The map is a 2D isometric projection inside a scaled stage: the feet of a
   * body are `worldLayer` applied to its drawn point, and its head is
   * `HUMAN_HEIGHT_PX` of world height above them, scaled by the zoom. This is
   * the one place that conversion is written, so a speech bubble sits over the
   * head of the body that spoke instead of near it — at every zoom level, with
   * the camera panning or following.
   */
  bodyScreenPoint(id: string): { x: number; y: number; headPx: number; visible: boolean } | null {
    const item = this.bodies.get(id);
    if (!item) return null;
    const zoom = this.zoom;
    const x = this.worldLayer.x + item.renderX * zoom;
    const y = this.worldLayer.y + item.renderY * zoom;
    // A standing body of 1.7 m at this zoom; a body lying down or a child is
    // lower, and the bubble follows what a person would see.
    const metres = Math.max(0.6, item.view.heightM);
    const headPx = HUMAN_HEIGHT_PX * zoom * (metres / 1.7);
    const w = this.app.screen.width;
    const h = Math.max(120, this.app.screen.height - this.viewInsetBottom);
    const inView = x > -80 && x < w + 80 && y > -20 && y < h + 160;
    return { x, y, headPx, visible: inView && !isOverviewZoom(zoom) };
  }

  /** Any manual pan or zoom is a decision to look elsewhere: the lock breaks. */
  releaseFollow(): void {
    if (!this.followId) return;
    this.followId = null;
    this.refreshMarkers();
  }

  private refreshMarkers(): void {
    for (const [id, item] of this.bodies) {
      const marked = id === this.selectedId || id === this.followId || id === this.askedId;
      item.marker.visible = marked;
      // The mark of a question is softer than the mark of a selection: the same
      // ring, told apart at a glance.
      item.marker.alpha = id === this.askedId && id !== this.selectedId && id !== this.followId ? 0.55 : 1;
    }
    // A new subject to look at: a heap in front of it must get out of the way at
    // once, not at the next frame the body moves.
    this.refreshHeapOcclusion();
  }

  /**
   * The follow camera: smoothing and a dead zone, so the frame does not twitch
   * with every step of the body it is holding, and the body stays centred over
   * long distances, across biomes and up and down the terraces.
   */
  private applyFollow(dt: number): void {
    if (!this.followId) return;
    const item = this.bodies.get(this.followId);
    if (!item) return;
    const v = item.view;
    const step = followStep(this.camX, this.camY, v, dt);
    if (!step) return;
    const gap = Math.hypot(v.x - this.camX, v.y - this.camY);
    this.camX = step.x;
    this.camY = step.y;
    this.camLevel = v.level;
    this.applyCamera();
    if (gap > 5) this.updateVisible(false);
    this.emitStatus();
  }

  /** The body under a screen point, if any: the tap that selects a person. */
  private pickBody(clientX: number, clientY: number): string | null {
    const rect = this.canvas().getBoundingClientRect();
    const wx = (clientX - rect.left - this.worldLayer.x) / this.zoom;
    const wy = (clientY - rect.top - this.worldLayer.y) / this.zoom;
    let best: string | null = null;
    let bestD = Infinity;
    for (const [id, item] of this.bodies) {
      const v = item.view;
      // Picked where the body is drawn, not where the last snapshot put it.
      const sx = item.renderX;
      const sy = item.renderY;
      // The hit box is the body, not the tile: standing, from the feet to the
      // crown; on the ground, the long low shape that is actually drawn there,
      // or a sleeper would be impossible to click and a walker impossible to
      // miss on the tiles beside them.
      const lying = v.onGround;
      const h = lying
        ? (bodyFrame(v.heightM, true, this.bodyScale).h - 8) / this.bodyScale
        : v.heightM * (HUMAN_HEIGHT_PX / 1.78);
      const dx = Math.abs(wx - sx);
      const dyTop = wy - (sy - (lying ? h * 0.9 : h));
      const dyBottom = wy - sy;
      if (dx < (lying ? 34 : 16) && dyTop > -6 && dyBottom < 6) {
        const d = Math.hypot(dx, dyBottom);
        if (d < bestD) {
          bestD = d;
          best = id;
        }
      }
    }
    return best;
  }

  /**
   * The screen box of a drawn body, in client pixels.
   *
   * The same geometry `pickBody` picks on — the figure from the feet to the
   * crown while it stands, the long low shape while it lies — projected to the
   * screen, so the menu can stand beside it instead of over it.
   */
  private bodyScreenBox(id: string): { x: number; y: number; width: number; height: number } | null {
    const item = this.bodies.get(id);
    if (!item) return null;
    const rect = this.canvas().getBoundingClientRect();
    const v = item.view;
    const z = this.zoom;
    const lying = v.onGround;
    const frame = bodyFrame(v.heightM, lying, this.bodyScale);
    const hWorld = lying ? (frame.h - 8) / this.bodyScale : v.heightM * (HUMAN_HEIGHT_PX / 1.78);
    const wWorld = lying ? frame.w / this.bodyScale : 30;
    const feetX = rect.left + this.worldLayer.x + item.renderX * z;
    const feetY = rect.top + this.worldLayer.y + item.renderY * z;
    return {
      x: feetX - (wWorld * z) / 2,
      y: feetY - hWorld * z,
      width: wWorld * z,
      height: hWorld * z + 2,
    };
  }

  private syncCameraFromLayer(): void {
    const c = this.screenCenterTile();
    this.camX = c.x;
    this.camY = c.y;
    if (c.level) this.camLevel = c.level;
  }

  /** Memoised `chunkScreenBox`: the seed cannot change under a running engine. */
  private chunkBox(cx: number, cy: number): Box {
    const key = `${cx},${cy}`;
    const hit = this.boxes.get(key);
    if (hit) return hit;
    const box = chunkScreenBox(this.seed, cx, cy);
    this.boxes.set(key, box);
    if (this.boxes.size > 4096) {
      const oldest = this.boxes.keys().next().value as string;
      this.boxes.delete(oldest);
    }
    return box;
  }

  /**
   * The viewport (plus a margin) in world pixels, readable by a chunk box. The
   * margin is given in *screen* px and converted here, so the lead a chunk gets
   * is the same at every zoom. Taken as world px, the 220 px ring was 22 screen
   * px at 10 % — no lead at all — and the view rebuilt itself while panning.
   */
  private viewBox(marginPx: number): Box {
    const x0 = -this.worldLayer.x / this.zoom;
    const y0 = -this.worldLayer.y / this.zoom;
    const x1 = x0 + this.app.screen.width / this.zoom;
    const y1 = y0 + this.app.screen.height / this.zoom;
    const m = marginPx / this.zoom;
    return { x0: x0 - m, x1: x1 + m, y0: y0 - m, y1: y1 + m };
  }

  private updateVisible(instant = false): void {
    const want = this.viewBox(PREFETCH_PX);
    const keep = this.viewBox(KEEP_PX);

    // Candidate chunks: the tile-space extent of the wanted rectangle, widened
    // because elevation lifts southern chunks up into the viewport (see
    // `candidateChunks`). Nearest first, so the middle of the screen is solid
    // before its edges.
    const camCX = this.camX / CHUNK;
    const camCY = this.camY / CHUNK;
    const wanted: { key: string; cx: number; cy: number; d: number }[] = [];
    for (const ref of candidateChunks(want, (cx, cy) => this.chunkBox(cx, cy))) {
      if (this.views.has(ref.key) || this.pending.has(ref.key)) continue;
      wanted.push({ ...ref, d: Math.hypot(ref.cx - camCX, ref.cy - camCY) });
    }
    wanted.sort((a, b) => a.d - b.d);
    // The cache must hold what this view needs: the overview zoom covers ~60
    // chunks at once, and a fixed 80 evicted chunks that were still on screen.
    this.cacheLimit = Math.max(MIN_CHUNK_CACHE, (this.views.size + wanted.length) * 2);
    if (instant) {
      const total = wanted.length;
      let done = 0;
      for (const wchunk of wanted) {
        this.pending.add(wchunk.key);
        this.buildChunk(wchunk.cx, wchunk.cy);
        this.pending.delete(wchunk.key);
        done++;
        this.opts.onLoading?.(done < total, done / Math.max(1, total));
      }
      this.loading = false;
      this.opts.onLoading?.(false, 1);
    } else if (this.workers.length && !this.workerBroken) {
      // Ask the worker for the nearest missing chunks; they are built as they
      // arrive, within a frame budget, so generation never runs on the frame
      // thread but the screen still fills in a few frames.
      const budget = MAX_INFLIGHT - this.inflight.size;
      for (let i = 0; i < wanted.length && i < budget; i++) this.requestChunk(wanted[i].cx, wanted[i].cy);
      this.drainArrived(keep);
    } else if (wanted.length) {
      const next = wanted[0];
      this.pending.add(next.key);
      this.buildChunk(next.cx, next.cy);
      this.pending.delete(next.key);
    }

    for (const [key, view] of this.views) {
      if (!overlaps(this.chunkBox(view.cx, view.cy), keep)) this.unloadChunk(key, view);
    }

    // A chunk kept for hysteresis but outside the screen is not drawn: Pixi would
    // otherwise transform and batch every sprite of it on every frame.
    const screen = this.viewBox(0);
    let drawn = 0;
    for (const view of this.views.values()) {
      const on = overlaps(this.chunkBox(view.cx, view.cy), screen);
      if (on !== view.onScreen) {
        view.onScreen = on;
        for (const sprite of view.sprites) sprite.renderable = on;
      }
      if (on) drawn++;
    }
    this.drawnChunks = drawn;
  }

  private startWorkers(): void {
    if (typeof Worker === 'undefined') return;
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
    // One thread left for the frame loop and one for the rest of the page.
    const count = Math.max(1, Math.min(4, cores - 1));
    try {
      for (let i = 0; i < count; i++) {
        const worker = new Worker(new URL('./chunkWorker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (event: MessageEvent<{ cx: number; cy: number; chunk: Chunk; map?: ChunkMap; epoch?: number }>) => {
          const { cx, cy, chunk, map, epoch } = event.data;
          this.inflight.delete(`${cx},${cy}`);
          // Generated for ground that no longer exists: dropped, and the chunk
          // is asked for again below on the next frame.
          if ((epoch ?? this.groundEpoch) !== this.groundEpoch) return;
          // A painted map is one sprite: there is no frame budget to respect, so
          // it is put on screen as it arrives. Making it wait for a frame is
          // what left the overview half empty for tens of seconds.
          if (map && isOverviewZoom(this.zoom) && overlaps(this.chunkBox(cx, cy), this.viewBox(KEEP_PX))) {
            // A chunk requested in the other overview zoom arrives painted at
            // the other texel size; drawn as-is it would cover half its cell and
            // leave a checkerboard of holes. Repaint it instead.
            this.buildChunk(cx, cy, chunk, map.texel === mapTexelFor(this.zoom) ? map : undefined);
            return;
          }
          this.arrived.push({ cx, cy, chunk });
          // Bounded, not dropped-one-at-a-time: at 10 % a zoom-out asks for
          // hundreds of chunks at once, and an 8-deep queue threw away the
          // chunks already paid for on the workers and re-requested them.
          if (this.arrived.length > MAX_ARRIVED) this.arrived.shift();
        };
        worker.onerror = () => {
          // No worker (a CSP, an old browser): generation falls back to the
          // frame thread, which is slower but produces the same world.
          this.workerBroken = true;
          this.inflight.clear();
          console.warn('[world] chunk worker unavailable, generating on the frame thread');
        };
        this.workers.push(worker);
      }
    } catch {
      this.workerBroken = true;
      for (const w of this.workers) w.terminate();
      this.workers = [];
    }
  }

  private requestChunk(cx: number, cy: number): void {
    if (!this.workers.length || this.workerBroken) return;
    const key = `${cx},${cy}`;
    if (this.inflight.has(key)) return;
    const id = ++this.requestSeq;
    this.inflight.set(key, id);
    const worker = this.workers[this.nextWorker++ % this.workers.length];
    const map = isOverviewZoom(this.zoom) ? this.overviewLight() : undefined;
    const texel = map ? mapTexelFor(this.zoom) : undefined;
    worker.postMessage({ id, seed: this.seed, cx, cy, map, texel, shifts: this.shifts, epoch: this.groundEpoch });
  }

  /**
   * Build arrived chunks for as long as the frame budget allows (at least one):
   * sprite creation is frame work, so it is bounded by measured time rather than
   * by a count. A chunk no longer wanted is dropped without being built.
   */
  private drainArrived(keep: Box): void {
    const start = performance.now();
    while (this.arrived.length) {
      const item = this.arrived.shift() as { cx: number; cy: number; chunk: Chunk };
      const key = `${item.cx},${item.cy}`;
      if (this.views.has(key) || !overlaps(this.chunkBox(item.cx, item.cy), keep)) continue;
      this.chunkCache.set(chunkKey(item.cx, item.cy), item.chunk);
      this.buildChunk(item.cx, item.cy, item.chunk);
      if (performance.now() - start > BUILD_BUDGET_MS) return;
    }
  }

  private getChunkData(cx: number, cy: number): Chunk {
    const key = chunkKey(cx, cy);
    const cached = this.chunkCache.get(key);
    if (cached) {
      this.chunkCache.delete(key);
      this.chunkCache.set(key, cached);
      return cached;
    }
    const chunk = generateChunk(this.seed, cx, cy, this.shifts);
    this.chunkCache.set(key, chunk);
    if (this.chunkCache.size > this.cacheLimit) {
      const oldest = this.chunkCache.keys().next().value as string;
      this.chunkCache.delete(oldest);
    }
    return chunk;
  }

  private buildChunk(cx: number, cy: number, generated?: Chunk, painted?: ChunkMap): void {
    if (this.destroyed) return;
    const key = `${cx},${cy}`;
    if (this.views.has(key)) return;
    const chunk = generated ?? this.getChunkData(cx, cy);
    if (isOverviewZoom(this.zoom)) {
      // Overview band: one painted map sprite per chunk instead of ~2 000 tile
      // sprites (see farmap.ts). Same tiles, same colours, same ephemeris.
      //
      // A chunk that arrives over burning ground is painted here rather than
      // taken from the worker: the worker has no fire state, and a scar that
      // showed in the play band only would be the strategic map contradicting
      // the world it is a picture of.
      const burnt = this.chunkHasBurn(chunk);
      const sprite = mapSprite(
        painted && !burnt
          ? painted
          : paintChunkMap(
            chunk, this.overviewLight(), mapTexelFor(this.zoom),
            undefined, (tile) => this.charFor(tile.x, tile.y, this.simMinutes, tile),
          ),
      );
      if (!sprite) return;
      sprite.zIndex = (cx + cy) * 8;
      this.groundLayer.addChild(sprite);
      const view: ChunkView = {
        key, cx, cy, chunk, onScreen: true, map: true, sprites: [sprite],
        water: [], falls: [], plunges: [], sway: [], shadows: [], detail: [], ground: [], vege: [], faces: [],
      };
      this.views.set(key, view);
      view.mapSig = this.scarSignature(view);
      return;
    }
    const view: ChunkView = {
      key, cx, cy, chunk, onScreen: true, map: false, sprites: [], water: [], falls: [], plunges: [], sway: [], shadows: [], detail: [], ground: [], vege: [], faces: [],
    };
    // Every sprite goes into one of the three bands: the ground, the shade that
    // lies on it, or the things that stand on it (see the layer fields).
    const add = (obj: DisplayObject, band: Container = this.objectLayer): void => {
      band.addChild(obj);
      view.sprites.push(obj);
    };

    for (const tile of chunk.tiles) {
      const sx = isoX(tile.x, tile.y);
      const sy = isoY(tile.x, tile.y, tile.level);
      const surface = tile.water ? tile.waterLevel : tile.level;
      const sySurface = isoY(tile.x, tile.y, surface);
      const depth = (tile.x + tile.y) * DEPTH_PER_TILE;
      // Which palette the ground cover of this tile is drawn in: the biome's own
      // water balance, never a per-tile dice (a lawn in the desert is a bug, and
      // a green tuft beside a straw one would read as one).
      const cover = BIOMES[tile.biome].cover ?? 'lush';

      // Ground. A tile whose surface an act laid is drawn from the earth it was
      // made of; every other tile keeps its biome's own ground, so a causeway
      // of sand stays sand in the middle of a marsh and a pit dug into clay
      // shows the clay it cut.
      const ground = new Sprite(tile.earth
        ? this.art.earth(tile.earth, tile.paint)
        : this.art.ground(tile.biome, tile.paint));
      // The frame is larger than the diamond: the anchor keeps the diamond's
      // north vertex on the tile position while the ragged lip spills outside.
      ground.anchor.set(0.5, GROUND_ANCHOR_Y);
      ground.position.set(sx, sy);
      ground.zIndex = depth + 0;
      // Shading is a continuous function of the terrain, never a per-tile
      // random tint: a per-tile tint would read as a checkerboard. The lean is
      // read from the *hill* — the low-passed relief the sun is read from too —
      // and not from `tile.slope`, which is the step of one terrace: on stepped
      // ground that step is non-zero only on the row where the terrace lands, and
      // shading with it draws a band along every contour (session 104).
      let shade = 1 - slopeShade(Math.hypot(tile.reliefX, tile.reliefY));
      if (tile.waterNb && !tile.water) shade *= 0.97;
      if (tile.biome === 'snow' || tile.biome === 'glacier') shade = Math.min(1, shade + 0.02);
      // A slow tonal field over the land: meadows and plains are never one flat
      // colour, and because the field is low frequency it never reads as a
      // per-tile checkerboard.
      shade += tile.tone * 0.05;
      const g = Math.round(Math.max(0.84, Math.min(1, shade)) * 255);
      // A chunk built inside a scar starts charred: the scar pass only runs on
      // chunks whose signature moved, so ground that arrives burnt would
      // otherwise keep its lawn until the next front crossed it.
      const kept = this.keptFor(tile.x, tile.y, this.simMinutes, tile);
      ground.tint = tile.water
        ? (Math.round(g * 0.82) << 16) | (Math.round(g * 0.82) << 8) | Math.round(g * 0.86)
        : groundTint(g, false, kept, tile.dry);
      add(ground, this.groundLayer);
      // The ecotone: the ground of the biome around this tile, laid over its own
      // at the share of the window that surrounds it (`ecotone.ts`). The two
      // biomes' grounds are baked, not tinted, so the transition between them was
      // a line drawn with the whole difference of two palettes; here the line
      // becomes a band of mixed ground, one tile of half and one of a tenth on
      // each side. It is a ground sprite and not a filter: it takes the same
      // tint as the tile under it in the lighting pass, and it is neither drawn
      // on water (the bed's colour is a depth) nor on earth a hand laid (a
      // causeway is the substance it was built of, not the biome behind it).
      let blend: Sprite | undefined;
      if (tile.ecotone && !tile.water && !tile.earth) {
        blend = new Sprite(this.art.ground(tile.ecotone.biome, tile.paint));
        blend.anchor.set(0.5, GROUND_ANCHOR_Y);
        blend.position.set(sx, sy);
        // One step above its own tile's ground, so the band is drawn on the ground
        // and never at the same depth as it (two sprites at one depth are an order
        // the eye has to guess; the water above starts at +26).
        blend.zIndex = depth + 1;
        blend.tint = ground.tint as number;
        blend.alpha = tile.ecotone.weight;
        add(blend, this.groundLayer);
      }
      view.ground.push({
        sprite: ground, blend,
        reliefX: tile.reliefX,
        reliefY: tile.reliefY,
        base: g,
        wet: !!tile.water,
        dry: tile.dry,
        x: tile.x,
        y: tile.y,
        seed: tile.seed,
        kept,
      });

      // Cliff faces toward the camera (south-east and south-west edges).
      this.addWall(tile, sx, sySurface, 'se', (o) => add(o, this.groundLayer), depth, g, view.faces);
      this.addWall(tile, sx, sySurface, 'sw', (o) => add(o, this.groundLayer), depth, g, view.faces);

      // Water
      if (tile.water) {
        const seaMask = 15 - (tile.waterNb & 15);
        const retreat = this.shoreRetreat(tile);
        // Depth is the tint, not a texture: the sheet is the same for every
        // tile with this shore shape, so a kilometre of sea is one bake shaded
        // by the water above it and the tile grid cannot show through a colour
        // step (`waterTint`).
        const tone = waterTint(tile.water.depth);
        const water = new Sprite(this.art.water(seaMask, retreat, 0));
        water.tint = tone;
        water.anchor.set(0.5, GROUND_ANCHOR_Y);
        water.position.set(sx, sySurface);
        water.zIndex = depth + 26;
        add(water, this.groundLayer);
        view.water.push({ sprite: water, tone, mask: seaMask, retreat });
      }

      // Details: grass tufts, flowers, reeds, pebbles.
      // A meadow is not a uniform sprinkle. `patch` is a low-frequency dice
      // (one patch every seven tiles) so cover thins out and thickens back
      // instead of laying one sprite per tile across the whole screen, and
      // every instance takes its own size and mirroring from the tile seed:
      // an identical tuft two tiles away is what made the ground look printed.
      const patch = patchDensity(tile.x, tile.y);
      if (!tile.tree && !tile.rock && patch > 0.14) {
        const detailX = sx + (tile.seed - 0.5) * 22;
        const detailY = sy + 16 + ((tile.seed * 7) % 1 - 0.5) * 8;
        if (tile.shrub) {
          // The eight shrub silhouettes are eight sizes of bush: a heath is a
          // patch of low scrub, not a carpet of identical blobs.
          const shrub = new Sprite(this.art.tree('shrub', tile.shrub, false, 0, cover));
          shrub.anchor.set(0.5, 1);
          shrub.position.set(detailX, detailY + 4);
          shrub.scale.set(0.92 + (tile.seed % 1) * 0.18);
          shrub.zIndex = depth + 48;
          add(shrub);
          view.detail.push(shrub);
          view.vege.push({ s: shrub, x: tile.x, y: tile.y, kind: 'plant' });
        }
        if (tile.tuft) {
          const tuft = new Sprite(this.art.tuft(tile.tuft + Math.floor(seedAt(tile.seed, 40) * GROUND_VARIANTS), cover));
          tuft.anchor.set(0.5, 1);
          tuft.position.set(detailX + (tile.seed - 0.5) * 12, detailY);
          const size = 0.7 + seedAt(tile.seed, 41) * 0.6;
          tuft.scale.set(size * (seedAt(tile.seed, 42) < 0.5 ? -1 : 1), size);
          tuft.zIndex = depth + 40;
          add(tuft);
          view.detail.push(tuft);
          view.vege.push({ s: tuft, x: tile.x, y: tile.y, kind: 'plant' });
        }
        if (tile.flower) {
          const flower = new Sprite(this.art.flower(tile.flower + Math.floor(seedAt(tile.seed, 43) * GROUND_VARIANTS)));
          flower.anchor.set(0.5, 1);
          flower.position.set(detailX + (tile.seed * 11) % 10 - 5, detailY - 1);
          const fsize = 0.8 + seedAt(tile.seed, 44) * 0.45;
          flower.scale.set(fsize * (seedAt(tile.seed, 45) < 0.5 ? -1 : 1), fsize);
          flower.zIndex = depth + 41;
          add(flower);
          view.detail.push(flower);
          view.vege.push({ s: flower, x: tile.x, y: tile.y, kind: 'plant' });
        }
        if (tile.reed) {
          const reed = new Sprite(this.art.reed(tile.reed));
          reed.anchor.set(0.5, 1);
          reed.position.set(detailX, detailY);
          reed.scale.set(0.9);
          reed.zIndex = depth + 44;
          add(reed);
          view.detail.push(reed);
          view.vege.push({ s: reed, x: tile.x, y: tile.y, kind: 'plant' });
        }
        if (tile.pebble) {
          const pebble = new Sprite(this.art.pebble(tile.pebble));
          pebble.anchor.set(0.5, 1);
          pebble.position.set(detailX, detailY + 2);
          pebble.zIndex = depth + 39;
          add(pebble);
          view.detail.push(pebble);
        }
      }

      // Trees and boulders
      if (tile.tree) {
        const species = tile.tree.species;
        const snowy = isSnowyBiome(tile.biome);
        const frame = treeFrame(species, tile.tree.variant);
        // The tile's own seed picks the shape specimen of the band: two trees
        // of the same age side by side are two different trees (see flora.ts).
        const specimen = treeSpecimen(tile.seed);
        const tree = new Sprite(this.art.tree(species, tile.tree.variant, snowy, specimen));
        tree.anchor.set(0.5, 1);
        const tx = sx + (tile.seed - 0.5) * 16;
        const ty = sy + 16 + ((tile.seed * 5) % 1 - 0.5) * 5;
        tree.position.set(tx, ty);
        // The art is the silhouette of the tree's own stature (see flora.ts), so
        // the scale only closes the gap inside its band. Crown aspect and mirror
        // are the two free variations that keep a stand from looking cast from
        // one mould: eight sizes, three shapes, both sides and every width.
        const sc = treeScale(species, tile.tree.variant, tile.tree.metres);
        const crown = tile.tree.crown;
        tree.scale.set(sc * crown * (tile.tree.flip ? -1 : 1), sc);
        tree.zIndex = depth + 50 + (surface - tile.level) * 0.1;
        tree.eventMode = 'none';
        add(tree);
        const sway = { sprite: tree, phase: tile.tree.phase, sway: tile.tree.sway };
        view.sway.push(sway);
        // A burnt tree still stands: what a fire takes from it is its colour,
        // and from the plants around it their life.
        view.vege.push({ s: tree, x: tile.x, y: tile.y, kind: 'tree' });

        // The crown's own footprint, centred on the point the trunk meets the
        // ground (`ty` is the sprite's foot): it grows away from the light from
        // that point and never slides off the tree. Anchoring it six pixels up
        // the trunk was a shadow hovering above its own roots.
        const radius = frame.w * sc * crown * 0.45;
        const base = radius / SHADOW_RADIUS;
        const shadow = new Sprite(this.art.shadow(species));
        shadow.anchor.set(0.5, 0.5);
        shadow.position.set(tx, ty);
        shadow.scale.set(base);
        shadow.alpha = 0.4;
        shadow.tint = 0x0a1824;
        shadow.zIndex = depth + 10;
        add(shadow, this.shadowLayer);
        view.shadows.push({
          sprite: shadow, baseX: tx, baseY: ty, radius, base,
          stretch: TREE_SHADOW_STRETCH, flatten: TREE_SHADOW_FLATTEN, alpha: 0.42, kind: 'tree',
        });

        // The floor of a stand is not bare ground: ferns and seedlings of the
        // undergrowth gather at the trunk, more of them under a big crown. The
        // same tuft art the open meadow uses, placed from the tile seed so the
        // wood is the same wood on every client.
        const undergrowth = undergrowthCount(tile.seed);
        for (let k = 0; k < undergrowth; k++) {
          const tuft = new Sprite(this.art.tuft(1 + Math.floor(seedAt(tile.seed, 12 + k) * 4), cover));
          tuft.anchor.set(0.5, 1);
          const ang = seedAt(tile.seed, 16 + k) * Math.PI * 2;
          const rr = 4 + seedAt(tile.seed, 20 + k) * frame.w * sc * crown * 0.3;
          tuft.position.set(tx + Math.cos(ang) * rr, ty - 1 + Math.abs(Math.sin(ang)) * rr * 0.34);
          tuft.scale.set(0.75 + seedAt(tile.seed, 24 + k) * 0.5);
          tuft.zIndex = depth + 49;
          add(tuft);
          view.detail.push(tuft);
          view.vege.push({ s: tuft, x: tile.x, y: tile.y, kind: 'plant' });
        }
      }
      if (tile.rock) {
        const rock = new Sprite(this.art.rock(tile.rock.variant));
        rock.anchor.set(0.5, 1);
        const rx = sx + (tile.seed - 0.5) * 20;
        rock.position.set(rx, sy + 16);
        // A stone is not symmetrical either: the same outline mirrored is a
        // second stone, and a slope of boulders stops repeating itself.
        rock.scale.set(tile.rock.scale * (tile.rock.flip ? -1 : 1), tile.rock.scale);
        rock.zIndex = depth + 47;
        add(rock);
        // The shadow is the stone's own footprint, centred on the point the rock
        // stands on (`sy + 16` is the tile centre, where every body's feet go),
        // so it always covers the feet instead of hovering between rock and
        // ground.
        const shadow = new Sprite(this.art.rockShadow(tile.rock.variant));
        shadow.anchor.set(0.5, 0.5);
        shadow.position.set(rx, sy + 16);
        shadow.alpha = 0.4;
        shadow.tint = 0x0a1824;
        shadow.scale.set(tile.rock.scale);
        shadow.zIndex = depth + 9;
        add(shadow, this.shadowLayer);
        view.shadows.push({
          sprite: shadow, baseX: rx, baseY: sy + 16,
          radius: BOULDER_FOOT_RADIUS * tile.rock.scale, base: tile.rock.scale,
          stretch: ROCK_SHADOW_STRETCH, flatten: ROCK_SHADOW_FLATTEN, alpha: 0.42, kind: 'rock',
        });
      }
    }

    // Waterfalls: one sheet per face the water surface steps down over. The
    // face is the edge shared by the two tiles, so its position follows from the
    // projection and never from a mirrored sprite transform:
    //   sw face = our W–S edge, top edge (0,0)→(32,16)  → x = sx − 32
    //   se face = our E–S edge, top edge (32,0)→(0,16)  → x = sx, baked mirrored
    // Both faces are baked; the sheet is stretched to the exact terrace drop.
    for (const fall of chunk.waterfalls) {
      const tile = chunk.tiles[(fall.y - cy * CHUNK) * CHUNK + (fall.x - cx * CHUNK)];
      if (!tile) continue;
      const levels = Math.max(1, Math.min(24, fall.dropLevels));
      const sprite = new Sprite(this.art.waterfall(levels, 0, fall.dir));
      const sx = isoX(tile.x, tile.y);
      const sySurf = isoY(tile.x, tile.y, tile.waterLevel);
      sprite.anchor.set(0, 0);
      sprite.position.set(fall.dir === 'se' ? sx : sx - 32, sySurf + 16);
      sprite.height = levels * LEVEL_PX + 16;
      // Above the water sheet: this face fills the step between two water
      // levels, so it must never be hidden by the lower water tile.
      sprite.zIndex = (tile.x + tile.y + 1) * DEPTH_PER_TILE + 4;
      add(sprite, this.groundLayer);
      view.falls.push({ sprite, levels, dir: fall.dir });
    }

    // Plunge pools. The foam belongs to the tile the water lands on, not to the
    // falling tile: a torrent is several tiles wide and a foam ring per face
    // drew a row of specks along one edge instead of a base. It is drawn above
    // the receiving water sheet, and it is wider than a tile so two faces
    // feeding the same tile share one body of foam.
    for (const pour of chunk.cascades) {
      const tile = chunk.tiles[(pour.y - cy * CHUNK) * CHUNK + (pour.x - cx * CHUNK)];
      if (!tile || !tile.water) continue;
      const nx = isoX(tile.x, tile.y);
      const ny = isoY(tile.x, tile.y, tile.waterLevel);
      // One band per edge a fall pours over: our north-west edge is the se face
      // of (x-1, y), our north-east edge is the sw face of (x, y-1). Both bands
      // sit on the water sheet, on the line the sheet actually lands on.
      const edges: { edge: 'ne' | 'nw'; x: number; y: number }[] = [];
      // The 40 px band is centred on the face: 4 px past each end, and 2 px up
      // the slope so its top edge stays on the impact line.
      if (pour.nw) edges.push({ edge: 'nw', x: nx - 36, y: ny - 2 });
      if (pour.ne) edges.push({ edge: 'ne', x: nx - 4, y: ny - 2 });
      for (const e of edges) {
        const foam = new Sprite(this.art.foam(e.edge, 0));
        foam.anchor.set(0, 0);
        foam.position.set(e.x, e.y);
        foam.alpha = 0.7 + Math.min(0.3, pour.dropLevels * 0.06);
        foam.zIndex = (tile.x + tile.y) * DEPTH_PER_TILE + 28;
        add(foam, this.groundLayer);
        view.plunges.push({ sprite: foam, edge: e.edge, x: tile.x, y: tile.y });
      }
    }

    this.views.set(key, view);
    this.applyViewLighting(view, this.showShadows ? this.skyAt(this.camX, this.camY) : null);
    this.applyViewDetail(view);
  }

  /**
   * The drawn shoreline is not the tile border: it is where the elevation field
   * crosses the water surface. The bed height at the tile centre and the local
   * gradient give the distance to that contour, and the water sprite retires
   * inside the tile by that much on the edges that face land.
   *
   * Without it the coast is the tile grid — a 45° staircase. With it the
   * waterline wanders across tiles because the terrain under it does.
   */
  private shoreRetreat(tile: Tile): number {
    if (!tile.water) return 0;
    const level = tile.water.surface;
    const bed = tile.height;
    let sum = 0;
    let n = 0;
    const edge = (bit: number, ex: number, ey: number): void => {
      if (tile.waterNb & bit) return;
      const rise = tile.gradX * ex + tile.gradY * ey;
      n++;
      if (rise <= 0.02) return;
      const reach = (level - bed) / rise;
      sum += Math.max(0, Math.min(9, (1 - reach) * 16));
    };
    edge(1, 1, 0);
    edge(2, 0, 1);
    edge(4, -1, 0);
    edge(8, 0, -1);
    if (!n) return 0;
    return Math.max(0, Math.min(3, Math.round(sum / n / 3)));
  }

  private addWall(
    tile: Tile,
    sx: number,
    sySurface: number,
    dir: 'se' | 'sw',
    add: (obj: DisplayObject) => void,
    depth: number,
    groundTone: number,
    faces: FaceItem[],
  ): void {
    const surface = tile.water ? tile.waterLevel : tile.level;
    const neighbor = dir === 'se' ? tile.edgeRightLevel : tile.edgeLeftLevel;
    const nbBit = dir === 'se' ? 1 : 2;
    const nbIsWater = (tile.waterNb & nbBit) !== 0;

    // Water is drawn as a flat sheet: a submerged wall against the bank would
    // fence every stream with grey stripes. Depth is expressed by water colour,
    // so a tile that is not above its neighbour has no face at all.
    const diff = surface - neighbor;
    if (diff <= 0) return;
    const levels = Math.max(1, Math.round(diff));
    // A face is drawn in two parts, because it is two things. The *body* is the
    // substance the cut exposes (`MATERIALS`): a causeway of gravel ends in
    // gravel, a pit in clay has clay walls, an ice scarp is ice. The *brim* is
    // the cover hanging over it, in the colour the ground above renders at — the
    // grass of a meadow's scarp, the clay of a raised causeway, white over snow.
    //
    // Both used to be keyed to a four-way biome group, so every face was
    // meadow-brown whatever it was made of, and a raised mound of clay kept a
    // grass-green fringe on every terrace of the meadow it was built on.
    const cover = coverOf(tile.biome, tile.earth);
    // A one-level step is the ground grading itself: it takes the tone of the
    // grass above it, exactly (the face is a 20 px band along every contour line
    // of a meadow), and nothing but a neutral ramp tinted with the cover — any
    // brightness or dice of its own turned every gentle slope into a striped
    // staircase across the screen.
    //
    // A real cliff is a *shadowed* face, and it used to be tinted 232–252, i.e.
    // nearly white: the brightest thing the map drew at every hour, and under a
    // night veil a row of pale quads following the landform. It now takes the
    // ground's own tone, a step below it (`faceTone`): a rock face is lit by the
    // sky only at its lip, so it must sit *under* the grass above it.
    const tone = faceTone(groundTone, levels, tile.paint);
    // Two baked variants of every face, picked per tile: a forty-tile terrace
    // made of one texture repeats the same six stones forty times.
    const body = levels <= 1 ? null : this.art.body(tile.material, levels, tile.paint);
    const sprite = new Sprite(body ? body.texture : this.art.bank());
    if (dir === 'se') {
      sprite.anchor.set(0, 0);
      sprite.position.set(sx + 32, sySurface + 16);
      sprite.scale.x = -1;
    } else {
      sprite.anchor.set(0, 0);
      sprite.position.set(sx - 32, sySurface + 16);
    }
    sprite.height = levels * LEVEL_PX + 16;
    // The bank is neutral and takes the cover's own colour; the body is baked in
    // the substance's colours and takes only the shade of the ground it stands
    // under, so the tint multiplies the material with the light and never mixes
    // two substances.
    sprite.tint = body ? (tone << 16) | (tone << 8) | tone : coverTint(cover, groundTone);
    // The face stands on the south edge of its tile and is covered by the
    // ground of the tile in front of it unless it is drawn *after* that tile.
    // Sorting it with its own tile is what turned every terrace into a hairline.
    sprite.zIndex = (tile.x + tile.y + 1) * DEPTH_PER_TILE + 3;
    add(sprite);
    faces.push({ s: sprite, x: tile.x, y: tile.y, base: sprite.tint as number, seed: tile.seed });
    if (body) {
      // The cover over the cut: the same anchor and the same stretch as the
      // body, so the two diagonals meet exactly at every terrace height.
      const brimArt = this.art.brim(tile.paint);
      const brim = new Sprite(brimArt.texture);
      brim.anchor.set(0, 0);
      brim.position.set(dir === 'se' ? sx + 32 : sx - 32, sySurface + 16);
      if (dir === 'se') brim.scale.x = -1;
      brim.height = brimArt.height * (sprite.height / body.height);
      // The brim is the ground above, in the ground's own light: a lip that
      // carried the face's shade would read as a dark line ruled over the edge.
      brim.tint = coverTint(cover, groundTone);
      brim.zIndex = sprite.zIndex + 0.1;
      add(brim);
      faces.push({ s: brim, x: tile.x, y: tile.y, base: brim.tint as number, seed: tile.seed });
    }
  }

  private unloadChunk(key: string, view: ChunkView): void {
    this.removeSprites(view.sprites);
    for (const s of view.sprites) {
      // A map sprite owns a texture built from its own canvas: dropping the
      // sprite without the texture leaks a GPU texture per unloaded chunk.
      if (view.map) (s as Sprite).destroy({ texture: true, baseTexture: true });
      else s.destroy();
    }
    this.views.delete(key);
  }

  /**
   * Take a chunk's sprites out of the depth-sorted layer in one pass.
   * `Container.removeChild` is `indexOf` + `splice` per sprite, i.e. O(children)
   * each: unloading 2 000 sprites that way is ~50 M operations and was measured
   * at 350 ms of frozen frame every time a chunk left the keep ring. The order of
   * what stays is preserved, so the painter's order is untouched.
   */
  private removeSprites(sprites: DisplayObject[]): void {
    if (!sprites.length) return;
    const doomed = new Set(sprites);
    // The world is three bands now (ground, shade, objects), so a chunk leaves
    // from all three: a shadow left behind in its band would survive the tile it
    // belongs to and hang over the map as a stain.
    for (const container of [this.groundLayer, this.shadowLayer, this.objectLayer]) {
      const layer = container as unknown as { children: DisplayObject[]; _boundsID: number };
      const kept: DisplayObject[] = [];
      for (const child of layer.children) {
        if (doomed.has(child)) {
          (child as unknown as { parent: Container | null }).parent = null;
        } else {
          kept.push(child);
        }
      }
      if (kept.length === layer.children.length) continue;
      layer.children = kept;
      layer._boundsID++;
    }
  }

  // -------------------------------------------------------------------------
  // Shadows, light, detail
  // -------------------------------------------------------------------------

  private applyShadowLighting(): void {
    // One ephemeris for sky, compass, header and ground: no second formula.
    const sky = this.showShadows ? this.skyAt(this.camX, this.camY) : null;
    for (const view of this.views.values()) this.applyViewLighting(view, sky);
    // The heaps are not a chunk's: they are places, and they read the same sky.
    this.applyStructureLighting();
  }

  /**
   * The hour and the weather as the *light of the world*: three layers written
   * only when their numbers change, from the same `light` the header, the eyes
   * of a body, the compass and the shadows read (`grade.ts` owns the colours and
   * the floor of legibility).
   *
   * It runs every frame and costs three comparisons: the figures move with the
   * simulated minute, so a world at 16× (a ten-minute day that is 37.5 seconds
   * long, a night of about fifteen) must not show a night that is twelve seconds
   * of wall clock old — which is what a twelve-second shadow pass would have
   * left on the screen.
   */
  private applyAtmosphere(): void {
    if (!this.nightVeil) return;
    const sky = this.skyAt(this.camX, this.camY);
    const light = Math.max(sky.daylight, sky.moonlight * 0.55);
    const night = nightVeil(light);
    const storm = stormVeil(this.smooth.cloud, this.smooth.precip);
    const haze = nightHaze(light);
    const key = `${night.alpha.toFixed(4)}|${storm.alpha.toFixed(4)}|${haze.toFixed(4)}`;
    if (key === this.veilSet) return;
    this.veilSet = key;
    this.nightVeil.tint = rgbOf(night.rgb);
    this.nightVeil.alpha = night.alpha;
    this.nightVeil.visible = night.alpha > 0.004;
    this.stormVeil.tint = rgbOf(storm.rgb);
    this.stormVeil.alpha = storm.alpha;
    this.stormVeil.visible = storm.alpha > 0.004;
    this.nightHaze.tint = rgbOf(NIGHT_HAZE_RGB);
    this.nightHaze.alpha = haze;
    this.nightHaze.visible = haze > 0.004;
  }

  /** The map's hillshade reads the same ephemeris as the ground and the shadows:
   * one sun, one azimuth, one strength — never a second lighting rig. */
  private overviewLight(): MapLight {
    const sky = this.skyAt(this.camX, this.camY);
    const light = skyLight(sky);
    // No sun and no moon above the ground: the relief keeps its colours and is
    // raked by nothing. A set moon is not a dim sun.
    if (!light) return mapLight(0, 90, 0);
    const strength = (light.lunar ? 0.02 : 0.055) * Math.min(1, sky.ambient + 0.25);
    return mapLight(light.azimuth, light.altitude, strength);
  }

  /**
   * The hillshade is painted into the texture, so a sun that has moved a long way
   * leaves the map lit from the wrong side. Repaint when the azimuth has moved
   * more than `MAP_REPAINT_DEGREES`; the tint in `applyViewLighting` handles the
   * hour-to-hour change in between, which costs nothing.
   */
  private repaintMaps(): void {
    if (!isOverviewZoom(this.zoom)) return;
    const sky = this.skyAt(this.camX, this.camY);
    // The hillshade follows the one light the sky says is up; with none up it is
    // unraked, and moving from light to no light is itself a repaint.
    const angle = skyLight(sky)?.azimuth ?? 0;
    if (Number.isFinite(this.mapAngle) && Math.abs(angle - this.mapAngle) < MAP_REPAINT_DEGREES) return;
    this.mapAngle = angle;
    for (const view of this.views.values()) {
      if (!view.map || !view.sprites.length) continue;
      this.repaintMapSprite(view);
    }
  }

  /**
   * Paint one chunk's strategic image again from the tiles it holds, and put it
   * on the sprite in place of the old texture.
   *
   * The burn comes with it: the image is a picture of the world, and a chunk
   * repainted for the sun must not lose the scar it was carrying.
   */
  private repaintMapSprite(view: ChunkView): Sprite | null {
    const sprite = view.sprites[0] as Sprite | undefined;
    if (!sprite) return null;
    const painted = paintChunkMap(
      view.chunk, this.overviewLight(), mapTexelFor(this.zoom),
      undefined, (tile) => this.charFor(tile.x, tile.y, this.simMinutes, tile),
    );
    const canvas = document.createElement('canvas');
    canvas.width = painted.width;
    canvas.height = painted.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.putImageData(new ImageData(painted.data, painted.width, painted.height), 0, 0);
    const tex = Texture.from(canvas);
    tex.baseTexture.scaleMode = SCALE_MODES.LINEAR;
    const old = sprite.texture;
    sprite.texture = tex;
    old.destroy(true);
    return sprite;
  }

  /** The scar of a chunk the overview band draws: its burn, painted into its map. */
  private paintMapChunk(view: ChunkView, sig: string): void {
    if (!this.repaintMapSprite(view)) return;
    view.mapSig = sig;
  }

  /** Lighting is per chunk: a chunk arriving must not re-tint the whole world. */
  private applyViewLighting(view: ChunkView, sky: SkyState | null): void {
    if (view.map) {
      // A painted map is a texture and not lit tiles, and the hour is no longer
      // this sprite's business: the veils of `applyAtmosphere` grade the whole
      // scene, the painted map included. It used to be dimmed here from the sky's
      // ambient as well, which at night multiplied the night twice.
      const sprite = view.sprites[0] as Sprite | undefined;
      if (!sprite) return;
      sprite.tint = 0xffffff;
      return;
    }
    if (!sky) {
      for (const sh of view.shadows) sh.sprite.alpha = 0;
      return;
    }
    this.applyTerrainLighting(view, sky);
    const { shadow: g } = sky;
    for (const sh of view.shadows) {
      // One formula for every object in the world: the footprint stays on the
      // point the object stands on and grows away from the light (boulder.ts).
      // A stone and a tree used to be two different guesses, and the tree's —
      // slide, then rotate, then squash — is what made the shade come loose and
      // swing around the trunk.
      const pose = objectShadowPose(
        sh.baseX, sh.baseY, sh.radius, sh.base, g.length, g.angle,
        sh.stretch, sh.flatten, SHADOW_MIN_LENGTH,
      );
      sh.sprite.position.set(pose.x, pose.y);
      sh.sprite.rotation = pose.rotation;
      sh.sprite.scale.set(pose.scaleX, pose.scaleY);
      // A shadow spreads thinner as it grows: the same darkness shared over a
      // longer shape. Without the thinning, dusk turned every crown's shade
      // into a giant solid blob lying on the next tiles over.
      const thin = 1 / (1 + Math.max(0, pose.scaleX - 1) * 0.28);
      sh.sprite.alpha = g.active ? (0.08 + g.strength * 0.42) * (sh.alpha / 0.42) * thin : 0;
    }
  }

  /**
   * The ground is lit by the same ephemeris that casts the shadows: a slope
   * facing the sun is bright, the far side of a hill is in its own shade. This
   * is what gives the landform volume instead of a flat green carpet, and it
   * moves with the hour because it reads the sun, not a fixed lighting rig.
   */
  private applyTerrainLighting(view: ChunkView, sky: SkyState): void {
    const isSun = sky.sun.altitude > 0;
    const src = isSun ? sky.sun : sky.moon;
    const light = lightRun(src.altitude, src.azimuth);
    // The moon's light is a fraction of the sun's, and neither is applied below
    // the horizon: the veil of the hour is not the only thing that darkens a
    // slope, it just darkens everything.
    const range = hillshadeRange(isSun) * Math.min(1, sky.ambient + 0.25);
    const sheen = groundSheen(this.smooth.wet);
    for (const item of view.ground) {
      const k = hillshade(item.reliefX, item.reliefY, light, range);
      // A bed under water is damp, and damp sediment is darker and cooler than
      // the dry bank beside it; the same light falls on both (`k`).
      // Burnt ground is not lit greener: `kept` is the fire's own multiplier,
      // read from the same `burntAt` that decides where the ash lies.
      // A bed under water is darker than the bank beside it (`k`, `wet`); burnt
      // ground is darker still, by `kept`, the fire's own multiplier.
      // The rain wets the ground it falls on and the sky dries it (`sheen`, from
      // the same `Weather.wetness` the bodies feel): a shower darkens the
      // meadow it is raining on, which is half of what makes rain read as water
      // arriving instead of streaks drawn on the glass (s96).
      const v = Math.round(item.base * k * sheen * (item.wet ? 0.82 : 1) * item.kept);
      const tint = groundTint(v, item.wet, item.kept, item.dry);
      item.sprite.tint = tint;
      // The ecotone's half of the tile is the same ground in the same light: one
      // tint for both sprites, written in the one place the ground is lit.
      if (item.blend) item.blend.tint = tint;
    }
  }

  private applyDetailLod(): void {
    for (const view of this.views.values()) this.applyViewDetail(view);
  }

  /**
   * What the overview band drops, and what it never drops.
   *
   * Dropped: ground detail (tufts, flowers, reeds, pebbles, shrubs) and the
   * per-object shadow sprites. At 10 % a tuft is under 2 px and a tree shadow is
   * a sub-pixel smudge, while they are ~40 and ~2 sprites per tile — together
   * more than half of the 20 000 display objects of a chunk. Without this the
   * overview drew ~110 000 sprites and the frame never finished.
   *
   * Never dropped: the terrain tiles and their vertical faces (the landform),
   * water, trees and rocks (the vegetation a strategic view is for), rivers,
   * falls, and every body — LOD is granularity, never existence (§No limit), and
   * the per-object shadows come back the moment the camera is inside the play
   * band, still derived from the same ephemeris.
   */
  private applyViewDetail(view: ChunkView): void {
    const low = this.zoom <= 0.75;
    const overview = isOverviewZoom(this.zoom);
    for (let i = 0; i < view.detail.length; i++) {
      const s = view.detail[i];
      s.visible = !overview && (!low || ((s.x * 13.37 + s.y * 7.77) % 1) > 0.45);
    }
    for (const sh of view.shadows) sh.sprite.visible = !overview;
  }

  // -------------------------------------------------------------------------
  // Weather and atmosphere
  // -------------------------------------------------------------------------

  private buildClouds(): void {
    for (const spot of cloudSpots()) {
      const cloud = new Sprite(this.art.cloud(spot.variant));
      cloud.anchor.set(0.5);
      cloud.alpha = 0;
      cloud.scale.set(spot.scaleX, spot.scaleY);
      cloud.position.set(spot.x, spot.y - CLOUD_LAYER.DECK_PX);
      this.cloudLayer.addChild(cloud);

      // The shadow is its cloud's own silhouette, painted soft (see `clouds.ts`),
      // laid down with normal blending: a tinted cloud on MULTIPLY put Pixi
      // through an advanced-blend pass — a copy of the whole frame — for a 6 %
      // darkening, once per cloud per frame. Its sprite keeps its cloud's own
      // scale: the wider penumbra is already painted into the frame
      // (`CLOUD.SHADOW_SPREAD`), and scaling it a second time made the shade of a
      // cloud 1.5× its size — a shadow of a bigger cloud, which is not a shadow.
      const shadow = new Sprite(this.art.cloudShadow(spot.variant));
      shadow.anchor.set(0.5);
      shadow.alpha = 0;
      shadow.scale.set(spot.scaleX, spot.scaleY);
      shadow.position.set(spot.x, spot.y);
      this.cloudShadowLayer.addChild(shadow);

      this.deck.push({ cloud, shadow, spot, x: spot.x, y: spot.y });
    }
  }

  /**
   * Where a particle that has left the frame appears again.
   *
   * From the particle's own small generator and not from `Math.random`: the
   * place a drop is reborn at is part of the drawn world, and the drawn world is
   * a function of the seed (`precip.ts`).
   */
  private respawnX(p: { seed: number }, w: number): number {
    p.seed = (Math.imul(p.seed, 1664525) + 1013904223) >>> 0;
    return (p.seed / 4294967296) * w;
  }

  private respawnY(p: { seed: number }, h: number): number {
    p.seed = (Math.imul(p.seed, 1664525) + 1013904223) >>> 0;
    return (p.seed / 4294967296) * h;
  }

  /**
   * The whole of the falling water, built once per seed.
   *
   * The budget is the layer's (`precip.ts` owns the counts); what is drawn at any
   * moment is a prefix of these arrays, so a drizzle shows a hundred streaks and
   * a downpour the whole six hundred-odd, without building or dropping a sprite
   * while it rains. Places come from `scatter(this.seed, …)`: the same seed
   * draws the same sky, which is what makes a replay's picture repeat.
   */
  private buildPrecipitation(): void {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const rainTex = this.art.tex('rain');
    const rainSeed = (this.seed ^ 0x51ed270b) >>> 0;
    scatter(rainSeed, DROPS_MAX, w, h).forEach((p, i) => {
      const s = new Sprite(rainTex);
      s.anchor.set(0.5);
      s.alpha = 0;
      s.visible = false;
      s.position.set(p.x, p.y);
      s.scale.set(1, 0.8 + p.r * 1.3);
      this.rainLayer.addChild(s);
      this.rainDrops.push({
        s,
        // The air is the wind's business; this is the drop's own wander, the
        // reason a sheet of rain is not a printed pattern.
        vx: (p.r - 0.5) * 46,
        vy: RAIN_FALL_PX_S * (0.86 + p.r * 0.28),
        r: p.r,
        seed: (Math.imul(i + 1, 2654435761) ^ rainSeed) >>> 0,
      });
    });
    const snowTex = this.art.tex('snow');
    const snowSeed = (this.seed ^ 0x2545f491) >>> 0;
    scatter(snowSeed, FLAKES_MAX, w, h).forEach((p, i) => {
      const s = new Sprite(snowTex);
      s.anchor.set(0.5);
      s.alpha = 0;
      s.visible = false;
      s.position.set(p.x, p.y);
      s.scale.set(0.8 + p.r * 1.1);
      this.snowLayer.addChild(s);
      this.snowFlakes.push({
        s,
        vx: 12 + p.r * 18,
        vy: SNOW_FALL_PX_S * (0.7 + p.r * 0.9),
        phase: p.r * 6.28,
        r: p.r,
        seed: (Math.imul(i + 1, 40503) ^ snowSeed) >>> 0,
      });
    });
    const splashTex = this.art.tex('splash');
    const splashSeed = (this.seed ^ 0x7feb352d) >>> 0;
    scatter(splashSeed, SPLASHES_MAX, w, h).forEach((p, i) => {
      const s = new Sprite(splashTex);
      s.anchor.set(0.5);
      s.alpha = 0;
      s.visible = false;
      s.position.set(p.x, p.y);
      this.splashLayer.addChild(s);
      this.splashes.push({
        s,
        life: SPLASH_LIFE_MS * p.r,
        r: p.r,
        seed: (Math.imul(i + 1, 2246822519) ^ splashSeed) >>> 0,
      });
    });
  }

  private updateWeather(dt: number): void {
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = WEATHER_REFRESH_MS;
      const w = this.weatherAtCamera(this.simMinutes);
      this.targetWeather = w;
      this.lastWeather = w;
    }
    const tw = this.targetWeather;
    const rate = 1 - Math.exp(-dt / 1400);
    this.smooth.cloud += (tw.cloud - this.smooth.cloud) * rate;
    this.smooth.fog += (tw.fog - this.smooth.fog) * rate;
    // The millimetres the storm veil is measured in, smoothed like everything
    // else on screen: a shower that starts in one frame would otherwise slam a
    // slate rectangle over the map.
    this.smooth.precip += (tw.precipitation - this.smooth.precip) * rate;
    // What the sky is doing, as the layer must draw it: one answer from the same
    // `Weather` the header prints, and never an invisible one for a named rain
    // (`precip.ts` owns the floors and the amounts).
    const look = precipLook(tw.precipKind, tw.precipitation);
    const rainTarget = rainStrength(tw.precipKind, tw.precipitation);
    const snowTarget = snowStrength(tw.precipKind, tw.precipitation);
    this.smooth.rain += (rainTarget - this.smooth.rain) * rate;
    this.smooth.snow += (snowTarget - this.smooth.snow) * rate;
    // The ground holds water longer than the air holds drops: it wets under a
    // shower and dries slowly after it, so the ease is the slower one.
    this.smooth.wet += (tw.wetness - this.smooth.wet) * (1 - Math.exp(-dt / 6000));
    // The ground's tint is repainted by the shadow pass every twelve seconds,
    // which is right for an hour and too coarse for a shower: a step of a
    // quarter of the sheen reads as the meadow being switched. So a wetness that
    // has moved far enough re-lights the visible ground at once — a handful of
    // times over a whole transition, and never while the weather holds.
    if (Math.abs(this.smooth.wet - this.litWet) > WET_RELIGHT_STEP) {
      this.litWet = this.smooth.wet;
      this.applyShadowLighting();
    }

    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const wind = tw.windSpeed;
    // Where the air goes: the opposite of where the weather says the wind comes
    // *from* (the compass reading `windCompass` and `fire.ts` use), turned into
    // a screen direction by the one projection. A cloud, its shade and the fog
    // all drift along this one vector.
    const windDirX = -Math.sin(tw.windDir);
    const windDirY = Math.cos(tw.windDir);
    // …and the same air as a *unit* direction on the screen, which is what the
    // streaks lean on: the projection shortens y by half, so the vector the
    // ground uses is not the one the eye sees.
    const air = groundRunToScreen(windDirX, windDirY, 1);
    const airLen = Math.hypot(air.x, air.y) || 1;
    const airX = air.x / airLen;
    const airY = air.y / airLen;

    // The deck and the shade under it. A cloud is an object at a documented
    // height over a piece of ground; the shade is that ground point displaced by
    // the one ephemeris, so it is under the cloud at noon, long at sunrise and
    // on the other side of it in the afternoon. `sky.shadow` is the geometry the
    // trees, the boulders and the compass already read: the deck inherits the
    // one answer instead of asking for a second one.
    const sky = this.skyAt(this.camX, this.camY);
    const shade = deckShadow(sky.shadow, CLOUD_LAYER.DECK_PX);
    const camPx = isoX(this.camX, this.camY);
    const camPy = isoY(this.camX, this.camY, this.camLevel);
    // A wrap that happened inside the view would be a cloud jumping across the
    // screen, so the torus is always wider than what the camera can see.
    const periodX = Math.max(CLOUD_LAYER.TORUS_W, (w / this.zoom) * 2.5);
    const periodY = Math.max(CLOUD_LAYER.TORUS_H, (h / this.zoom) * 2.5);
    const drift = (CLOUD_LAYER.BASE_DRIFT_MPS + wind * CLOUD_LAYER.WIND_GAIN) * CLOUD_LAYER.PX_PER_MPS_S;
    for (const d of this.deck) {
      // The cloud walks on the ground at the wind's own speed, projected like
      // everything else that moves over the map.
      const move = groundRunToScreen(windDirX, windDirY, drift * d.spot.pace * dt * 0.001);
      d.x += move.x;
      d.y += move.y;
      const gx = wrapInTorus(d.x, camPx, periodX);
      const gy = wrapInTorus(d.y, camPy, periodY);
      d.cloud.position.set(gx, gy - CLOUD_LAYER.DECK_PX);
      d.shadow.position.set(gx + shade.x, gy + shade.y);
      d.cloud.alpha = this.smooth.cloud * CLOUD_LAYER.ALPHA;
      // A deck that is raining is grey and lets less light through: the tint
      // reads the same coverage and the same precipitation as the header.
      d.cloud.tint = cloudTint(tw.cloud, tw.precipitation);
      // A sun below the horizon has no shade to lay, and a moon lays a weak one:
      // the strength is the one `shadowGeometry` gives every object.
      d.shadow.alpha = shade.active ? this.smooth.cloud * CLOUD_LAYER.SHADOW_ALPHA * shade.strength : 0;
    }

    // Each layer shows a prefix of its own particles, sized by the intensity:
    // a drizzle is sparse and pale, a downpour is a sheet. Everything hidden
    // costs a `visible = false`, which Pixi skips.
    const nRain = dropsFor(this.smooth.rain, w, h);
    const lean = rainLean(airX, airY, wind);
    for (let i = 0; i < this.rainDrops.length; i++) {
      const d = this.rainDrops[i];
      const shown = i < nRain && this.smooth.rain > 0.01;
      d.s.visible = shown;
      if (!shown) continue;
      d.s.alpha = this.smooth.rain * RAIN_ALPHA_MAX * (0.72 + d.r * 0.4);
      // The streak leans where the air goes, and travels the same line: a drop
      // drawn at an angle that falls straight down is a decal, not rain.
      d.s.rotation = lean.angle;
      d.s.x += (lean.drift + d.vx) * dt * 0.001;
      d.s.y += d.vy * dt * 0.001;
      if (d.s.y > h + 24) {
        d.s.y = -24;
        d.s.x = this.respawnX(d, w);
      }
      if (d.s.x > w + 24) d.s.x = -24;
      else if (d.s.x < -24) d.s.x = w + 24;
    }

    const nSnow = flakesFor(this.smooth.snow, w, h);
    // Hail is a flake drawn as a stone: the same particles, a hundred times the
    // speed and no float. A form with no flakes in it draws nothing.
    const hail = look.form === 'hail';
    const snowScale = hail ? HAIL_FALL_PX_S / SNOW_FALL_PX_S : 1;
    const snowDriftX = snowDrift(airX, wind);
    for (let i = 0; i < this.snowFlakes.length; i++) {
      const f = this.snowFlakes[i];
      const shown = i < nSnow && this.smooth.snow > 0.01;
      f.s.visible = shown;
      if (!shown) continue;
      f.s.alpha = this.smooth.snow * SNOW_ALPHA_MAX * (0.7 + f.r * 0.3);
      const flutter = hail ? 0 : Math.sin((this.simMinutes / 60 + f.phase) * 0.5) * 10;
      f.s.x += (snowDriftX + f.vx + flutter) * dt * 0.001;
      f.s.y += f.vy * snowScale * dt * 0.001;
      if (f.s.y > h + 12) {
        f.s.y = -12;
        f.s.x = this.respawnX(f, w);
      }
      if (f.s.x > w + 12) f.s.x = -12;
      else if (f.s.x < -12) f.s.x = w + 12;
    }

    // Where the drops land: a short ring on the ground that opens and fades.
    // Only a rain splashes; snow lands, it does not bounce.
    const nSplash = look.form === 'rain' ? splashesFor(this.smooth.rain, w, h) : 0;
    for (let i = 0; i < this.splashes.length; i++) {
      const p = this.splashes[i];
      const shown = i < nSplash && this.smooth.rain > 0.01;
      p.s.visible = shown;
      if (!shown) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.s.x = this.respawnX(p, w);
        p.s.y = this.respawnY(p, h);
        p.life = SPLASH_LIFE_MS * (0.7 + p.r * 0.6);
      }
      const t = Math.max(0, Math.min(1, 1 - p.life / SPLASH_LIFE_MS));
      p.s.alpha = this.smooth.rain * Math.sin(t * Math.PI) * 0.9;
      const grow = 0.75 + t * 0.75;
      // Squashed: a splash is a ring lying on the ground, and the projection
      // flattens everything that lies on it.
      p.s.scale.set(grow, grow * 0.55);
    }

    this.fogSprite.width = w;
    this.fogSprite.height = h;
    // The fog flows the way the deck drifts — one wind, one projection.
    const flow = groundRunToScreen(windDirX, windDirY, wind * dt * 0.012);
    this.fogSprite.tilePosition.x += flow.x;
    this.fogSprite.tilePosition.y += flow.y;
    this.fogSprite.alpha = this.smooth.fog * 0.35;

    if (this.smooth.rain > 0.4) {
      const phase = Math.sin((this.simMinutes / 60) * 12.9898 + Math.sin(this.simMinutes / 60) * 3.1);
      this.flash.alpha = phase > 0.98 ? (phase - 0.98) * 12 : 0;
    } else {
      this.flash.alpha = 0;
    }

    this.rainLayer.visible = this.showWeather;
    this.splashLayer.visible = this.showWeather;
    this.snowLayer.visible = this.showWeather;
    this.fogSprite.visible = this.showWeather;
    this.flash.visible = this.showWeather;
    this.cloudLayer.visible = this.showClouds;
    // The shade of the deck belongs to the shadows: the layer switch that turns
    // off every other shadow turns this one off too.
    this.cloudShadowLayer.visible = this.showClouds && this.showShadows;
  }

  // -------------------------------------------------------------------------
  // Time and frame
  // -------------------------------------------------------------------------

  setZoomLevel(z: ZoomLevel): void {
    this.zoomTo(clampZoom(z), this.app.screen.width / 2, this.app.screen.height / 2);
  }

  /**
   * Verification hook: the sky the engine is drawing at this instant — the one
   * ephemeris the shadows, the compass and the header read. A screenshot harness
   * cannot re-derive it (it would be a second ephemeris, in the harness), so it
   * asks the engine. Dev-only in practice: nothing in the game calls it.
   */
  sky(): SkyState {
    return this.skyAt(this.camX, this.camY);
  }

  /**
   * Verification hook: hold the world clock at a given minute so a screenshot
   * can be taken of a specific hour. The server keeps polling its own time, so
   * without the latch the next status frame would overwrite the choice.
   */
  freezeTime(minutes: number): void {
    // Set directly instead of through `setTime`: that one is latched while the
    // clock is frozen, so a second call was silently ignored and every "another
    // hour" screenshot showed the first frozen moment.
    this.simMinutes = minutes;
    this.speed = 0;
    this.paused = true;
    this.clockAnchor.real = performance.now();
    this.clockAnchor.minutes = minutes;
    this.timeFrozen = true;
    // The hour is part of the air: a frozen clock must re-sample it at once, or
    // the shot shows the weather of the hour before.
    this.snapWeather();
    // The shadow pass runs every 12 s of wall clock; a screenshot must not wait
    // for it, nor show the previous hour.
    this.applyShadowLighting();
    this.applyAtmosphere();
    this.emitStatus();
  }

  /**
   * Verification hook: give a body a pregnancy so a screenshot can show what a
   * carrying body looks like, without waiting twenty simulated days for a real
   * one to reach that month. It patches the *drawn view*, never the simulation:
   * the server's state is untouched and the next snapshot restores it. Like
   * `freezeTime`, it is a tool for the art gate and not a feature of the game.
   */
  showPregnancy(bodyId: string, days = 220): void {
    const item = this.bodies.get(bodyId);
    if (!item) return;
    item.view = { ...item.view, pregnancyDays: days, gestationDays: item.view.gestationDays || 280 };
    const pose = poseFor(lookOf(item.view), item.view.facing, false, this.simMinutes);
    item.key = `${bodyKey(lookOf(item.view), pose)}|${Math.round(this.bodyScale * 4)}`;
    this.paintBodyInto(item, pose);
  }

  setTime(minutes: number, speed = 1, paused = false): void {
    if (this.timeFrozen) return;
    this.simMinutes = minutes;
    this.speed = speed;
    this.paused = paused;
    this.clockAnchor.real = performance.now();
    this.clockAnchor.minutes = minutes;
  }

  /**
   * How much of the light of one frame is the mean of the day, 0..1.
   *
   * Zero at a pace the eye can follow — the sky is then one exact instant — and
   * rising with the speed once a day lasts less than a minute and a half, until
   * the light is the whole day's mean and can no longer strobe (see `SKY_WARP`).
   * A paused or frozen clock is one instant, so it asks for no exposure.
   */
  private get warpBlend(): number {
    if (this.paused || this.timeFrozen) return 0;
    return skyWarpBlend(this.speed, WORLD.SIM_MINUTES_PER_REAL_SECOND);
  }

  /** The sky above a point: one ephemeris, read as a sample or as an exposure. */
  private skyAt(x: number, y: number): SkyState {
    return skyState(this.simMinutes, x, y, this.warpBlend);
  }

  setSpeed(speed: number, paused: boolean): void {
    this.speed = speed;
    this.paused = paused;
    this.clockAnchor.real = performance.now();
    this.clockAnchor.minutes = this.simMinutes;
  }

  private tick = (): void => {
    if (this.destroyed) return;
    // One mark per frame the map really drew (the cap has already been applied
    // by the ticker), so the reported rate is the drawn rate.
    this.frameMeter.mark(performance.now());
    const dt = Math.min(100, this.app.ticker.deltaMS);
    const t = performance.now() / 1000;

    if (!this.paused) {
      // The server is authoritative; between snapshots the clock interpolates.
      const local = this.clockAnchor.minutes
        + ((performance.now() - this.clockAnchor.real) / 1000) * this.speed * WORLD.SIM_MINUTES_PER_REAL_SECOND;
      if (local > this.simMinutes) this.simMinutes = local;
    }

    // The herds, before anything reads the ground cover: the plants a herd is
    // standing on are thinner (`grazeLoss`), and the animals the feet find are
    // the animals the screen draws (`herdAt`). One query for both.
    this.updateFauna(dt);

    // The burnt ground. A sweep walks the chunks on screen and rebuilds only
    // the ones whose fires changed by a tile or whose ash grew back by a step
    // (see `paintFires`): a pan is free, and a quarter of a second in which
    // nothing moved costs one signature per chunk on screen.
    const real = performance.now();
    const due = burnPaintDue({
      fires: this.fires.length,
      scars: this.scar.size,
      dirty: this.fireDirty,
      pending: this.scarPending,
      sincePaintMs: real - this.fireSweptReal,
    });
    if (due) {
      this.fireDirty = false;
      this.fireSweptReal = real;
      this.paintFires();
    }

    // The ground the band has eaten, on the same terms and for the same reason:
    // painted on the simulated minute, when a mark changes, and after a pan that
    // took the layer off the ground it covers.
    const pickCamMoved = Math.abs(this.camX - this.pickPaintedCamX) > 1.5
      || Math.abs(this.camY - this.pickPaintedCamY) > 1.5
      || this.zoom !== this.pickPaintedZoom;
    const pickDue = pickPaintDue({
      marks: this.picks.length,
      dirty: this.pickDirty,
      paintedMinute: this.pickPaintedMinute,
      minute: this.simMinutes,
      camMoved: pickCamMoved,
      sincePaintMs: real - this.pickPaintedReal,
    });
    if (pickDue) {
      this.pickDirty = false;
      this.pickPaintedMinute = this.simMinutes;
      this.pickPaintedCamX = this.camX;
      this.pickPaintedCamY = this.camY;
      this.pickPaintedZoom = this.zoom;
      this.pickPaintedReal = real;
      this.paintPicks();
      // The plants on eaten ground are grazed down by the same reading.
      this.charPlants(this.simMinutes);
    } else if (pickClearDue(this.picks.length, this.pickDirty, this.pickPaintedMinute)) {
      this.pickDirty = false;
      this.pickPaintedMinute = Number.NaN;
      this.pickGfx?.clear();
      this.charPlants(this.simMinutes);
    }

    // In the overview band the animated frames are below a pixel: swapping the
    // texture of every water sprite there re-batches the whole sheet ~7 times a
    // second to move nothing. The water is still drawn, it simply holds a frame.
    const overview = isOverviewZoom(this.zoom);
    this.waterTimer += dt;
    if (this.waterTimer > 150 && !overview) {
      this.waterTimer = 0;
      this.waterFrame = (this.waterFrame + 1) % 3;
      for (const view of this.views.values()) {
        for (const w of view.water) {
          w.sprite.texture = this.art.water(w.mask, w.retreat, this.waterFrame);
        }
      }
    }
    this.fallTimer += dt;
    if (this.fallTimer > 130) {
      this.fallTimer = 0;
      this.fallFrame = (this.fallFrame + 1) % 5;
      this.foamFrame = (this.foamFrame + 1) % 4;
      for (const view of this.views.values()) {
        for (const f of view.falls) f.sprite.texture = this.art.waterfall(f.levels, this.fallFrame, f.dir);
        for (const p of view.plunges) p.sprite.texture = this.art.foam(p.edge, this.foamFrame);
      }
    }

    // Tree sway, driven by the same wind as the weather field.
    this.swayTimer += dt;
    if (!overview && !this.reducedMotion && this.swayTimer > 40 && this.targetWeather.windSpeed > 0.7) {
      this.swayTimer = 0;
      const amp = Math.min(0.03, this.targetWeather.windSpeed * 0.0009);
      for (const view of this.views.values()) {
        for (const s of view.sway) {
          s.sprite.rotation = Math.sin(t * 1.6 + s.phase) * amp * s.sway;
        }
      }
    }

    this.shadowTimer += dt;
    if (this.shadowTimer > 12000) {
      this.shadowTimer = 0;
      this.applyShadowLighting();
      this.repaintMaps();
    }

    this.updateWeather(dt);
    // Before the veils are painted, the rectangle they cover is read from the
    // camera as it is *now* — whatever moved it (follow, zoom, drag, a resize,
    // a path added later). Identical rectangles cost one compare.
    this.placeVeils();
    this.applyAtmosphere();

    // The band breathes with the world clock: the walk cycle is a function of
    // the simulated minute, and the follow camera holds the body the player is
    // looking at without ever letting the frame drift away from it.
    if (this.bodies.size) {
      this.bodyTimer += dt;
      if (this.bodyTimer > 160) {
        this.bodyTimer = 0;
        for (const item of this.bodies.values()) {
          const v = item.view;
          const pose = poseFor(lookOf(v), v.facing, item.moving, this.simMinutes);
          const key = `${bodyKey(lookOf(v), pose)}|${Math.round(this.bodyScale * 4)}`;
          if (key !== item.key) {
            item.key = key;
            this.paintBodyInto(item, pose);
          }
        }
      }
      // Between two snapshots the screen walks the rest of the way: the ease is
      // a time constant in milliseconds, so the motion is the same at 30 and at
      // 144 frames per second, and a body never hops by a third of a metre.
      const ease = 1 - Math.exp(-dt / 90);
      for (const item of this.bodies.values()) {
        const dx = item.targetX - item.renderX;
        const dy = item.targetY - item.renderY;
        if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) continue;
        // The living are eased between two snapshots; the dead are put down
        // where they fell and stay there, exactly where the state says.
        const k = item.view.alive ? ease : 1;
        item.renderX += dx * k;
        item.renderY += dy * k;
        item.sprite.position.set(item.renderX, item.renderY);
        item.marker.position.set(item.renderX, item.renderY);
        // The shade walks with the feet: never one snapshot behind the body.
        this.placeBodyShadow(item);
      }
      this.applyFollow(dt);
      // A heap the camera is looking through must not hide the body it follows:
      // the fade is recomputed as the body walks, not only when it is selected.
      this.refreshHeapOcclusion();
    }

    this.statusTimer += dt;
    if (this.statusTimer > 450) {
      this.statusTimer = 0;
      this.emitStatus();
    }

    // Stream one chunk per frame if the camera moved.
    this.updateVisible(false);

    // The visible centre can change while panning; keep the reported camera
    // and lighting coherent without fighting the user's drag.
    if (this.drag) this.syncCameraFromLayer();
  };

  private emitStatus(): void {
    if (!this.opts.onFrame) return;
    const c = this.screenCenterTile();
    const sky = this.skyAt(c.x, c.y);
    // The weather the *map* is drawn from, not a second sample of it. The header,
    // the rain, the deck, the shadows and the veil of the hour must be one
    // answer: this used to sample the centre tile with the tile's own height while
    // the rain and the deck sampled the camera's, and a "cloudy" header over a
    // map in a downpour was the visible result.
    const w = this.weatherAtCamera(this.simMinutes);
    this.opts.onFrame({
      // The frames actually drawn (see `frameMeter`), not Pixi's `Ticker.FPS`,
      // which counts the frames the cap skipped and can read above the cap.
      fps: Math.round(this.frameMeter.value(performance.now())),
      cap: this.frameCap,
      chunks: this.views.size,
      sprites: this.groundLayer.children.length + this.shadowLayer.children.length + this.objectLayer.children.length,
      drawnChunks: this.drawnChunks,
      renderer: this.rendererName,
      tiles: this.views.size * CHUNK * CHUNK,
      camera: c,
      simMinutes: this.simMinutes,
      weather: w,
      clock: worldTime(sky.local),
      sun: sky.sun,
      moon: sky.moon,
      moonIllumination: sky.moonIllumination,
      daylight: sky.daylight,
      moonlight: sky.moonlight,
      phase: sky.phase,
      warp: sky.warp,
      zoom: this.zoom,
      // The floor, not the raw projection: in the overview band a body is drawn
      // clamped to `MIN_HUMAN_PX`, and the diagnostics panel must report what is
      // actually on screen.
      humanPx: bodyScreenPx(this.zoom),
      people: this.anchors,
      peopleAt: this.peopleAt,
    });
  }

  // -------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------

  private canvas(): HTMLCanvasElement {
    return this.app.view as HTMLCanvasElement;
  }

  private attachInput(): void {
    const el = this.canvas();
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    // The lift is heard on the window, not on the canvas: a gesture that ends
    // over the world menu, over a drawer or outside the window never reaches the
    // canvas, and a pointer nobody lifted is a finger that stays on the map for
    // ever — the next press then becomes a pinch with a finger that is not there
    // and *every* gesture dies until a reload. Measured on this build: one long
    // press was enough to freeze panning for mouse and touch alike.
    window.addEventListener('pointerup', this.onPointerUp, true);
    window.addEventListener('pointercancel', this.onPointerUp, true);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
  }

  private detachInput(): void {
    const el = this.canvas();
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp, true);
    window.removeEventListener('pointercancel', this.onPointerUp, true);
    el.removeEventListener('wheel', this.onWheel);
    el.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
  }

  /**
   * The world under a screen point, as the menu needs it.
   *
   * Everything is read from the records the engine already holds — the tiles,
   * the bodies it draws, the fronts, the moved ground and the air in force — so
   * the menu can never offer something that is not there. The pointer travels
   * with the answer, because the screen opens the menu where the hand asked.
   */
  hitAt(clientX: number, clientY: number): WorldHit {
    const rect = this.canvas().getBoundingClientRect();
    const t = this.screenToTileAt(clientX - rect.left, clientY - rect.top);
    const x = Math.round(t.x);
    const y = Math.round(t.y);
    // The tile is generated here even where its chunk has not been streamed yet:
    // the world exists whether or not the camera has drawn it, and a menu that
    // said "nothing here" at the edge of the view would be wrong about the world.
    const tile = tileAt(this.seed, x, y, this.shifts);
    const bodyId = this.pickBody(clientX, clientY);
    return {
      x,
      y,
      level: tile.level,
      height: tile.terrainHeight,
      biome: tile.biome,
      water: !!tile.water,
      bodyId,
      avoid: bodyId ? this.bodyScreenBox(bodyId) : null,
      fireId: fireAt(this.fires, x, y),
      shiftId: shiftAt(this.shifts, this.seed, x, y),
      forcingId: forcingAt(this.forcings, x, y),
      orderId: orderAt(this.orders, x, y),
      clientX,
      clientY,
    };
  }

  /** Ask the screen what to offer for a point. The engine opens nothing itself. */
  private emitContext(clientX: number, clientY: number): void {
    this.opts.onContext?.(this.hitAt(clientX, clientY));
  }

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
    // Android fires its own `contextmenu` for the finger the hold is already
    // waiting on; asking twice would move the menu under that finger.
    if (performance.now() - this.holdAt < 800) return;
    const me = e as MouseEvent;
    this.emitContext(me.clientX, me.clientY);
  };

  private onPointerDown = (e: PointerEvent): void => {
    // The right button asks a question of the world; it is not a gesture on the
    // map, so it neither pans nor selects.
    if (e.button === 2) {
      e.preventDefault();
      return;
    }
    // A press that begins with nobody dragging and a point already on the map is
    // a ghost: the lift of that point was never heard (it ended in the menu, in
    // a drawer, outside the window). Clearing it here is what keeps one lost
    // `pointerup` from turning the map into a two-finger pinch for the rest of
    // the session.
    if (this.pointers.size > 0 && !this.drag && !this.pinch) {
      this.pointers.clear();
      this.holdFired = false;
    }
    this.canvas().setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) {
      // A brush in the hand: a mouse paints at once, and a finger holds still
      // first so that a drag meant as a look around still pans the map. The map
      // is not panned by the gesture that paints.
      if (this.paintMode) {
        this.tapStart = null;
        this.drag = null;
        this.holdFired = false;
        if (e.pointerType === 'mouse') this.beginPaint(e.pointerId, e.clientX, e.clientY, false);
        else this.startHold(e.pointerId, e.clientX, e.clientY);
        return;
      }
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.tapStart = { x: e.clientX, y: e.clientY };
      this.holdFired = false;
      // A finger has no right button: held still, it asks the same question.
      if (e.pointerType !== 'mouse') this.startHold(e.pointerId, e.clientX, e.clientY);
    } else if (this.pointers.size === 2) {
      // Two fingers are a look and a zoom, never a stroke.
      this.endPaint();
      this.endHold();
      this.tapStart = null;
      this.drag = null;
      const [a, b] = [...this.pointers.values()];
      this.pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        zoom: this.zoom,
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      };
    }
  };

  /**
   * A finger held still, which is a phone's right button.
   *
   * The timer is dropped by any travel, by a second finger and by the lift, so
   * panning, pinching and tapping keep working exactly as they did. When it
   * fires the capture is released: the menu opens under the finger, and the next
   * touch belongs to the menu, not to the canvas.
   */
  private startHold(id: number, x: number, y: number): void {
    this.endHold();
    const timer = window.setTimeout(() => {
      this.hold = null;
      // A brush in the hand: a finger held still is where the stroke begins, and
      // the capture stays because the drag that follows belongs to the stroke.
      if (this.paintMode) {
        this.holdFired = true;
        navigator.vibrate?.(12);
        this.beginPaint(id, x, y, true);
        return;
      }
      this.holdFired = true;
      this.holdAt = performance.now();
      // The gesture is over the moment the menu opens: the finger is no longer
      // panning a map, it is pointing at an entry. The pointer is dropped here
      // *and* its capture released, because the lift will land on the menu and
      // the canvas will not hear it — keeping it would leave a phantom finger
      // under every later gesture.
      this.drag = null;
      this.tapStart = null;
      this.pinch = null;
      this.pointers.delete(id);
      try {
        this.canvas().releasePointerCapture(id);
      } catch {
        // The pointer was never captured (a cancelled gesture): nothing to do.
      }
      navigator.vibrate?.(12);
      this.emitContext(x, y);
    }, LONG_PRESS_MS);
    this.hold = { timer, x, y };
  }

  private trackHold(x: number, y: number): void {
    if (!this.hold) return;
    if (Math.hypot(x - this.hold.x, y - this.hold.y) > LONG_PRESS_SLOP_PX) this.endHold();
  }

  private endHold(): void {
    if (!this.hold) return;
    window.clearTimeout(this.hold.timer);
    this.hold = null;
  }

  // ---------------------------------------------------------------------------
  // A tool drawing on the ground
  // ---------------------------------------------------------------------------

  /** The tile a screen point names, in the tiles the simulation uses. */
  private tileAtScreen(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas().getBoundingClientRect();
    const t = this.screenToTileAt(clientX - rect.left, clientY - rect.top);
    return { x: Math.round(t.x), y: Math.round(t.y) };
  }

  private beginPaint(id: number, clientX: number, clientY: number, finger: boolean): void {
    const at = this.tileAtScreen(clientX, clientY);
    this.paint = { id, x: at.x, y: at.y, finger };
    this.opts.onPaint?.({ phase: 'start', x: at.x, y: at.y, finger });
  }

  private movePaint(clientX: number, clientY: number): void {
    const paint = this.paint;
    if (!paint) return;
    const at = this.tileAtScreen(clientX, clientY);
    if (at.x === paint.x && at.y === paint.y) return;
    paint.x = at.x;
    paint.y = at.y;
    // Only the tiles the hand reached are reported: the line between two of them
    // is drawn by `strokeTiles`, so a fast drag leaves no gap in the ground.
    this.opts.onPaint?.({ phase: 'move', x: at.x, y: at.y, finger: paint.finger });
  }

  /** The stroke is over: the hand lifted, a second finger came down, or the tool was put down. */
  private endPaint(): void {
    const paint = this.paint;
    if (!paint) return;
    this.paint = null;
    this.opts.onPaint?.({ phase: 'end', x: paint.x, y: paint.y, finger: paint.finger });
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.trackHold(e.clientX, e.clientY);

    if (this.pointers.size === 2 && this.pinch) {
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const ratio = dist / Math.max(1, this.pinch.dist);
      const target = clampZoom(this.pinch.zoom * ratio);
      if (target !== this.zoom) {
        this.zoomTo(target, this.pinch.x, this.pinch.y);
      }
      return;
    }

    if (this.paint && this.paint.id === e.pointerId) {
      this.movePaint(e.clientX, e.clientY);
      return;
    }

    if (!this.drag || this.drag.id !== e.pointerId) return;
    const dx = e.clientX - this.drag.x;
    const dy = e.clientY - this.drag.y;
    // A drag is the player deciding where to look: the camera stops following.
    if (Math.abs(dx) + Math.abs(dy) > 2) this.releaseFollow();
    this.drag.x = e.clientX;
    this.drag.y = e.clientY;
    this.worldLayer.x += dx;
    this.worldLayer.y += dy;
    // A drag moves the graded rectangle with the ground: at night a veil left
    // behind is a dark band on the side the camera came from.
    this.placeVeils();
    this.syncCameraFromLayer();
  };

  private onPointerUp = (e: PointerEvent): void => {
    // A mouse has one pointer id for every button it owns: the right button
    // coming up in the middle of a left drag is not the end of that drag.
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.endHold();
    // The held finger has already asked its question: the lift is not a tap, and
    // it is not the first half of a double tap either. With a brush in the hand
    // the same lift ends the stroke and the ground stays as it was drawn.
    if (this.holdFired) {
      this.holdFired = false;
      this.endPaint();
      // Whatever is still held belongs to a gesture that ended in the menu.
      this.pointers.clear();
      this.drag = null;
      this.pinch = null;
      this.tapStart = null;
      this.lastTap = null;
      this.syncCameraFromLayer();
      this.weatherTimer = 0;
      this.emitStatus();
      return;
    }
    // A lift the map is not holding is a lift of the menu, of a drawer or of a
    // pointer this canvas never took: it must not select, re-centre or pan.
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.drag && this.drag.id === e.pointerId) this.drag = null;
    if (this.pointers.size < 2) this.pinch = null;
    // The stroke is over. It is not a tap and it is not a selection: the hand was
    // drawing, not pointing at a person.
    if (this.paint && this.paint.id === e.pointerId) {
      this.endPaint();
      this.syncCameraFromLayer();
      this.weatherTimer = 0;
      this.emitStatus();
      return;
    }
    // A tap on a body selects it; a tap on the ground clears the selection. The
    // double tap still re-centres the camera, because a second tap on the same
    // spot is a different gesture from one.
    const travelled = this.tapStart ? Math.hypot(e.clientX - this.tapStart.x, e.clientY - this.tapStart.y) : Infinity;
    if (travelled <= TAP_SLOP_PX) {
      const hit = this.pickBody(e.clientX, e.clientY);
      if (hit || this.selectedId) this.selectBody(hit);
    }
    this.detectDoubleTap(e);
    this.syncCameraFromLayer();
    this.weatherTimer = 0;
    this.emitStatus();
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.releaseFollow();
    this.stepZoom(e.deltaY > 0 ? -1 : 1, e.clientX, e.clientY);
  };

  /** One discrete zoom level in `dir`, anchored at (px, py) — the cursor for
   * the wheel, the viewport centre for the keyboard. */
  private stepZoom(dir: 1 | -1, px = this.app.screen.width / 2, py = this.app.screen.height / 2): void {
    const i = ZOOM_LEVELS.indexOf(this.zoom);
    const next = ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, i + dir))];
    if (next !== this.zoom) {
      this.releaseFollow();
      this.zoomTo(next, px, py);
    }
  }

  /**
   * Two taps in the same place, in time: centre the camera there. A tap is a
   * press that did not travel — a drag is not a tap, so panning never re-centres
   * by accident. The browser's `dblclick` is not used because a touch never
   * produces one, which left the documented mobile gesture dead.
   */
  private detectDoubleTap(e: PointerEvent): void {
    const start = this.tapStart;
    this.tapStart = null;
    if (!start || this.pointers.size > 0) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP_PX) {
      this.lastTap = null;
      return;
    }
    const now = performance.now();
    const last = this.lastTap;
    if (last && now - last.t <= DOUBLE_TAP_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) <= DOUBLE_TAP_RADIUS_PX) {
      this.lastTap = null;
      this.centreOnScreenPoint(e.clientX, e.clientY);
    } else {
      this.lastTap = { t: now, x: e.clientX, y: e.clientY };
    }
  }

  private centreOnScreenPoint(clientX: number, clientY: number): void {
    const rect = this.canvas().getBoundingClientRect();
    const t = this.screenToTileAt(clientX - rect.left, clientY - rect.top);
    this.focus(Math.round(t.x), Math.round(t.y));
    this.applyCamera();
    this.syncCameraFromLayer();
    this.updateVisible(false);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    // The keyboard's own menu key: the same question, asked at the chest of the
    // body in hand or, with nobody selected, at the middle of the view.
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      const rect = this.canvas().getBoundingClientRect();
      const at = this.selectedId ? this.bodyScreenPoint(this.selectedId) : null;
      this.emitContext(
        rect.left + (at ? at.x : this.app.screen.width / 2),
        rect.top + (at ? at.y - at.headPx / 2 : this.app.screen.height / 2),
      );
      e.preventDefault();
      return;
    }
    const step = 3;
    let handled = true;
    switch (e.key) {
      // The keys move the *camera*, not the map layer: W looks north, which
      // pushes the world down the screen. `panBy` moves the layer, so the sign
      // is the opposite of the direction asked for — pressing W used to scroll
      // the view south.
      case 'ArrowUp': case 'w': case 'W':
        this.panBy(0, step * 32); break;
      case 'ArrowDown': case 's': case 'S':
        this.panBy(0, -step * 32); break;
      case 'ArrowLeft': case 'a': case 'A':
        this.panBy(step * 32, 0); break;
      case 'ArrowRight': case 'd': case 'D':
        this.panBy(-step * 32, 0); break;
      // One discrete level per press, like the wheel: `clampZoom(zoom ± 0.25)`
      // is not the same thing once the table has 0.1/0.25 in it (from 1× it
      // landed back on 1×, so zoom-in did nothing).
      case '+': case '=':
        this.stepZoom(1); break;
      case '-': case '_':
        this.stepZoom(-1); break;
      // F toggles the follow camera on the selected body; with nobody selected
      // it takes the camera where the people are, without touching the zoom.
      case 'f': case 'F':
        if (this.followId) this.followBody(null);
        else if (this.selectedId) this.followBody(this.selectedId);
        else {
          this.peopleAt = 0;
          if (!this.goToPeople(0)) this.focus(this.spawn.x, this.spawn.y, this.camLevel, true);
        }
        break;
      // Home is the Home button: the people, at this screen's default zoom.
      case 'Home':
        this.reset(); break;
      default:
        handled = false;
    }
    if (handled) {
      e.preventDefault();
      this.syncCameraFromLayer();
      this.emitStatus();
    }
  };

  private panBy(dx: number, dy: number): void {
    this.worldLayer.x += dx;
    this.worldLayer.y += dy;
    this.placeVeils();
    this.syncCameraFromLayer();
    this.updateVisible(false);
  }

  private screenToTileAt(px: number, py: number): { x: number; y: number } {
    const wx = (px - this.worldLayer.x) / this.zoom;
    const wy = (py - this.worldLayer.y) / this.zoom;
    // The ground is lifted by its own elevation, so the tile under the pointer is
    // found with the level read back from the candidate, not with the flat
    // inverse alone: on a plateau the flat answer is tens of rows north.
    return screenToTileLevelled(wx, wy, (x, y) => tileAt(this.seed, Math.round(x), Math.round(y), this.shifts).level);
  }

  /** NEAREST inside the play band, LINEAR in the overview band (see iso.ts).
   * Called on every zoom change; the Art class no-ops when the band is the
   * same, so a wheel step inside a band costs nothing. */
  private applySampling(): void {
    this.art.setSampling(isOverviewZoom(this.zoom) ? 'linear' : 'nearest');
  }

  private zoomTo(target: ZoomLevel, px: number, py: number): void {
    if (target === this.zoom) return;
    const wx = (px - this.worldLayer.x) / this.zoom;
    const wy = (py - this.worldLayer.y) / this.zoom;
    // A change of band or of map resolution invalidates the sprites of the view:
    // the two bands draw a chunk differently, and 10 % and 25 % paint it at two
    // different texel sizes (a texel-4 sprite drawn in the 10 % band covers half
    // its cell and leaves a checkerboard of holes).
    const bandChanged = isOverviewZoom(this.zoom) !== isOverviewZoom(target)
      || mapTexelFor(this.zoom) !== mapTexelFor(target);
    this.zoom = target;
    this.applySampling();
    const bodyScale = Math.min(2.5, Math.max(0.75, Math.round(target * 4) / 4));
    if (bodyScale !== this.bodyScale) {
      // Bodies are painted per texel density: the old textures are the wrong
      // resolution now, and their keys no longer match.
      this.bodyScale = bodyScale;
      for (const item of this.bodies.values()) {
        item.key = '';
        item.sprite.scale.set(1 / bodyScale);
        this.paintBodyInto(item, poseFor(lookOf(item.view), item.view.facing, item.moving, this.simMinutes));
      }
      this.applyBodyLighting();
    }
    this.worldLayer.scale.set(target);
    this.worldLayer.x = px - wx * target;
    this.worldLayer.y = py - wy * target;
    // The veils grade the viewport, and the viewport has just changed size in
    // world units: without this the night stayed a rectangle of the previous
    // zoom level, half the screen wide, over ground it no longer covered.
    this.placeVeils();
    this.syncCameraFromLayer();
    this.applyDetailLod();
    if (bandChanged) this.rebuildForBand();
    this.updateVisible(false);
    // The HUD reads the zoom from `emitStatus`; without this the percentage in
    // the corner showed the level the camera had *before* the wheel or the
    // button, so a zoom that worked looked like a zoom that did nothing.
    this.emitStatus();
  }

  /**
   * The two bands draw a chunk differently (tiles vs one painted map), so the
   * sprites of one band cannot be reused by the other. The generated chunks stay
   * in the cache: switching band never regenerates the world, only redraws it.
   */
  private rebuildForBand(): void {
    for (const [key, view] of this.views) this.unloadChunk(key, view);
    this.arrived.length = 0;
  }

  // -------------------------------------------------------------------------
  // Public controls (buttons in the HUD)
  // -------------------------------------------------------------------------

  zoomIn(): void {
    const i = ZOOM_LEVELS.indexOf(this.zoom);
    this.zoomTo(ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, i + 1)], this.app.screen.width / 2, this.app.screen.height / 2);
  }

  zoomOut(): void {
    const i = ZOOM_LEVELS.indexOf(this.zoom);
    this.zoomTo(ZOOM_LEVELS[Math.max(0, i - 1)], this.app.screen.width / 2, this.app.screen.height / 2);
  }

  /**
   * Home: where the people are, at the default zoom of this screen.
   *
   * The spawn is a fact of the generation, not of the population — the first
   * band walks away from it, and a Home that always returned there would show an
   * empty meadow the moment they did. Home therefore goes to the first anchor
   * (the most populated group) and falls back to the spawn only when nobody is
   * alive, which on a fresh planet is the truth.
   */
  reset(): void {
    if (isOverviewZoom(this.zoom)) this.rebuildForBand();
    // Home returns to the default of *this screen*, the same function the first
    // frame reads: on a phone the home view is 0.75×, not the desktop's 1×.
    this.zoom = defaultZoomFor(this.app.screen.width);
    this.peopleAt = 0;
    if (!this.goToPeople(0)) this.focus(this.spawn.x, this.spawn.y, this.camLevel, true);
    this.syncCameraFromLayer();
    this.emitStatus();
  }

  /**
   * The next group of people, for the secondary control.
   *
   * It keeps the zoom the player chose — the point is to move between places,
   * not to reset the view — and it does nothing when there is only one group: a
   * control that cycles a list of one would lie about how many places there are.
   */
  cyclePeople(): void {
    if (this.anchors.length < 2) return;
    this.peopleAt = (this.peopleAt + 1) % this.anchors.length;
    this.goToPeople(this.peopleAt);
    this.syncCameraFromLayer();
    this.emitStatus();
  }

  /** Go to one anchor; false when there is no such anchor. */
  private goToPeople(index: number): boolean {
    const anchor = this.anchors[index];
    if (!anchor) return false;
    // A camera moved by hand is a decision to look elsewhere: the lock breaks.
    if (this.followId) this.followBody(null);
    // The level comes from the generator, not from the loaded ring: a group two
    // hundred tiles away is not in the chunks the camera is about to leave, and
    // guessing the old camera's height would put the new place at the wrong
    // elevation for the first frame.
    const level = tileAt(this.seed, Math.round(anchor.x), Math.round(anchor.y), this.shifts).level;
    this.focus(anchor.x, anchor.y, level, true);
    return true;
  }

  /**
   * Take the camera to a place, in tiles, at the zoom it is already at.
   *
   * It is a manual move of the camera and nothing more: the lock on a followed
   * body breaks, as it breaks on any pan, and the world is not touched — no
   * selection is forced, nothing is asked of the server. The level under the
   * centre comes from the tile that is loaded there when one is, so the camera
   * lands on the ground that is really there instead of on a guessed height,
   * and a place far outside the loaded ring is streamed like any other pan.
   */
  centreOn(x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (this.followId) this.followBody(null);
    this.focus(Math.round(x), Math.round(y), undefined, false);
    this.syncCameraFromLayer();
    this.emitStatus();
  }

  pan(dx: number, dy: number): void {
    this.panBy(dx, dy);
  }

  getZoom(): ZoomLevel {
    return this.zoom;
  }

  /**
   * The tile the camera is looking at, in whole tiles.
   *
   * It is the one fact an overlay needs to answer a question the *world* asks
   * rather than the screen: how far is the viewer from what is happening
   * (`TALK.READ_TILES` — beyond that distance the words of a conversation are not
   * drawn, only the badge over the head, exactly as a person across a valley
   * hears nothing). The engine already computes it every frame for the header;
   * this is that number, and not a second projection of it.
   */
  cameraTile(): { x: number; y: number } {
    const at = this.screenCenterTile();
    return { x: Math.round(at.x), y: Math.round(at.y) };
  }

  setLayers(opts: { weather?: boolean; clouds?: boolean; shadows?: boolean }): void {
    if (opts.weather !== undefined) this.showWeather = opts.weather;
    if (opts.clouds !== undefined) this.showClouds = opts.clouds;
    if (opts.shadows !== undefined) this.showShadows = opts.shadows;
    this.applyShadowLighting();
    this.drawForcePreview();
  }

  setReducedMotion(value: boolean): void {
    this.reducedMotion = value;
  }

  /**
   * The frame rate the map may draw, `Infinity` for no limit.
   *
   * Pixi's ticker is the only loop that paints the world, so its `maxFPS` is the
   * whole of the cap; 0 is how Pixi spells "no limit". Changing it does not
   * rebuild a chunk, a sprite or the clock: the frames simply come less often,
   * and every animation that reads `deltaMS` keeps its speed.
   */
  setMaxFPS(fps: number): void {
    this.app.ticker.maxFPS = tickerMaxFPS(fps);
  }

  /** The cap in force, in frames per second; `Infinity` when there is none. */
  get frameCap(): number {
    const limit = this.app.ticker.maxFPS;
    return limit > 0 ? limit : Number.POSITIVE_INFINITY;
  }

  /** The rate the map is really drawing at, in frames per second (0 before a window closes). */
  get measuredFPS(): number {
    return Math.round(this.frameMeter.value(performance.now()));
  }

  getLoading(): boolean {
    return this.loading;
  }

  resize(): void {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.fogSprite.width = w;
    this.fogSprite.height = h;
    this.flash.clear();
    this.flash.beginFill(0xdfefff);
    this.flash.drawRect(0, 0, w, h);
    this.flash.endFill();
    this.flash.alpha = 0;
    this.applyCamera();
    this.updateVisible(false);
    this.emitStatus();
  }

  destroy(): void {
    this.destroyed = true;
    this.endHold();
    for (const w of this.workers) w.terminate();
    this.workers = [];
    this.detachInput();
    this.app.ticker.remove(this.tick);
    for (const [key, view] of this.views) this.unloadChunk(key, view);
    this.chunkCache.clear();
    this.asset.dispose();
  }
}

/** The art-relevant part of a body view: nothing cultural, only the body. */
function lookOf(v: BodyView): BodyLook {
  return {
    id: v.id,
    sex: v.sex,
    skin: v.skin,
    hair: v.hair,
    hairStyle: v.hairStyle,
    build: v.build,
    // The age is state, and a beard is what an age does to a man: without this
    // the painter cannot tell a boy from a grown man, and it drew hair on the
    // jaw of whoever it liked.
    ageYears: v.ageYears,
    frame: v.frame,
    muscle: v.muscle,
    legRatio: v.legRatio,
    posture: v.posture,
    heightM: v.heightM,
    injury: v.injury,
    alive: v.alive,
    // A corpse carries no action (the world now clears it at death): the painter
    // is given a neutral verb rather than the last thing the person was doing.
    action: v.action ?? 'idle',
    onGround: v.onGround,
    // The belly is drawn from the state of the pregnancy, never from an age or
    // a label: a body that is not carrying is a body with no belly.
    pregnant: v.pregnancyDays != null && v.gestationDays > 0 ? v.pregnancyDays / v.gestationDays : 0,
  };
}
