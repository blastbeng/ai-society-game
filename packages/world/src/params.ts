/**
 * Every threshold of the world is a documented parameter. Nothing here is a
 * hidden cap: these values shape *how* the planet is generated, never how much
 * of it exists. The world is unbounded in every direction.
 */

export const WORLD = {
  /** Visual/simulation tile width. A tile is a patch of ground, not a cube. */
  TILE_METRES: 4,

  /** Planet geometry used to derive latitude from the world's y axis. */
  PLANET_LAT_PERIOD_TILES: 36_000,

  /** Elevation. Sea level is 0 m; the height field is open above and below. */
  SEA_LEVEL_M: 0,

  /** Sea floor levels drawn below the sea surface. */
  SEA_FLOOR_MIN_M: -240,

  /** Vertical drawing: one elevation terrace is this many pixels at 1x. */
  LEVEL_PX: 20,

  /** Terrace thresholds in metres. Steps widen with altitude, so peaks stay readable. */
  LEVEL_STEPS: [
    { from: -240, to: 0, step: 12 },
    { from: 0, to: 180, step: 18 },
    { from: 180, to: 720, step: 45 },
    { from: 720, to: 2000, step: 200 },
    { from: 2000, to: 9000, step: 400 },
  ],

  /** Chunk size in tiles (a chunk is a streaming unit, never a world border). */
  CHUNK_TILES: 32,

  /** Coarse hydrology: one flow cell is 8x8 tiles. */
  HYDRO_CELL_TILES: 8,
  /** Hydrology blocks are 512 tiles; each chunk samples its own block. */
  HYDRO_BLOCK_TILES: 512,
  /** Flow is computed on a 1536-tile window (64 tiles of margin each side). */
  HYDRO_WINDOW_TILES: 1536,
  /** Water below this depth does not count as a lake surface. */
  LAKE_MIN_DEPTH_M: 0.35,
  /** Upstream area (in cells) at which a stream is drawn as a river. */
  RIVER_ACCUM_CELLS: 22,
  RIVER_MIN_WIDTH_TILES: 1.7,
  RIVER_MAX_WIDTH_TILES: 4.2,
  /** A river tile is carved this far below its water surface. */
  RIVER_BED_CARVE_M: 1.6,

  /** Spawn: the search is deterministic and always finds the same green place. */
  SPAWN_SEARCH_RADIUS_TILES: 4800,
  SPAWN_SEARCH_STEP_TILES: 96,
  SPAWN_WATER_RADIUS_TILES: 100,
  SPAWN_MOUNTAIN_RADIUS_TILES: 420,
  SPAWN_MOUNTAIN_HEIGHT_M: 280,
  SPAWN_TEMP_MIN_C: 9,
  SPAWN_TEMP_MAX_C: 23,
  SPAWN_ELEVATION_MIN_M: 2,
  SPAWN_ELEVATION_MAX_M: 110,
  SPAWN_MAX_SLOPE_M: 1.6,
  /** Forest cover sampled in a 24-tile square around the spawn candidate. */
  SPAWN_FOREST_COVER_MIN: 0.16,
  SPAWN_FOREST_COVER_MAX: 0.72,

  /**
   * Wall-clock pace of the simulation. One simulated day at 1x lasts exactly
   * REAL_SECONDS_PER_DAY of real time, whatever the tick interval is: the tick
   * advances by a fraction of a minute, derived from these two numbers and from
   * the interval (see `SIM_MINUTES_PER_TICK` in apps/server/src/sim.ts). Changing
   * the pace is a parameter change, never a rewrite of the clock.
   */
  REAL_SECONDS_PER_DAY: 7200,
  /** Simulated minutes that pass per real second at 1x (1440 / 7200 = 0.2). */
  SIM_MINUTES_PER_REAL_SECOND: 1440 / 7200,

  /** Time. One tick is one simulated minute of engine time. */
  MINUTES_PER_HOUR: 60,
  HOURS_PER_DAY: 24,
  DAYS_PER_YEAR: 365,
  MINUTES_PER_DAY: 1440,
  MINUTES_PER_YEAR: 1440 * 365,
  /** Calendar epoch: year 1, first day, 06:00 — a morning world. */
  EPOCH_MINUTES: 6 * 60,
  /** Synodic month used for the moon phase, in days. */
  SYNODIC_MONTH_DAYS: 29.530_588,

  /** Weather sampling. */
  WEATHER_FIELD_SCALE: 0.0011,
  WEATHER_TIME_SCALE: 0.055,
  WIND_BASE_MPS: 2.2,
  WIND_MAX_MPS: 26,
  PRECIP_MAX_MM_H: 28,
  /** Humidity at which fog begins (rises with temperature in weather.ts). */
  FOG_HUMIDITY: 0.74,
  STORM_INSTABILITY: 0.62,

  /** Soil moisture memory used by the renderer and by the river recharge stat. */
  SOIL_MOISTURE_TAU_HOURS: 18,
} as const;

export type WorldParams = typeof WORLD;

/** Drawing: pixel height of one elevation terrace at 1x. Single source of truth. */
export const LEVEL_PX = WORLD.LEVEL_PX;
