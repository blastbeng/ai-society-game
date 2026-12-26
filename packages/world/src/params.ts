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

  /**
   * How far the ground a hand painted slopes down (or up) to meet the ground it
   * did not paint, in tiles.
   *
   * A hole with no shoulder is a wall of one tile: a body that walked into it
   * could not walk out (`BODY.CLIFF_STEP_M` is 6 m over a tile) and the drawing
   * would show a square-cut pit that no spade makes. The shoulder is measured as
   * the distance to the nearest painted tile, so it is round at a corner and
   * straight along a stroke. It is a property of dug ground, not of the tool's
   * range: the tool's own numbers are in `PLAYER.BRUSH_*`.
   */
  BRUSH_EDGE_TILES: 3,

  /**
   * Entries of the ground's lattice memo (see `terrain.ts`). A tile reads its
   * own height and four gradient neighbours, and the field behind each read is
   * twenty-two octaves of noise; the memo answers a repeated question instead of
   * computing it again. It is a cache of a pure function, rounded down to a
   * power of two, evicted by collision: it bounds *memory*, never the world, and
   * a cold process computes exactly the fields a warm one computes.
   */
  HEIGHT_CACHE_CELLS: 16_384,

  /** Coarse hydrology: one flow cell is 8x8 tiles. */
  HYDRO_CELL_TILES: 8,
  /** Hydrology blocks are 512 tiles; each chunk samples its own block. */
  HYDRO_BLOCK_TILES: 512,
  /** Flow is computed on a 1536-tile window (64 tiles of margin each side). */
  HYDRO_WINDOW_TILES: 1536,
  /** Water below this depth does not count as a lake surface. */
  LAKE_MIN_DEPTH_M: 0.35,
  /**
   * How deep a lake's edge may be refined into a cell the coarse flood calls
   * dry. The hydrology decides the *level* on an 8-tile cell and the shore is
   * where the per-tile ground crosses it, so the rim is drawn in the cell next
   * to the lake too — a shore, a couple of metres deep, and never the foot of
   * the cliff or of the valley on the far side of one.
   */
  LAKE_SHORE_REFINE_M: 2.5,
  /**
   * Two cells whose flood table agrees to within this are the same basin: the
   * water stands at one level across it. Used to decide whether a cell the
   * coarse flood calls dry is the lake's own rim or a hollow that drains
   * somewhere else — the latter must never be lifted to the lake's level.
   */
  LAKE_BASIN_EPS_M: 0.01,
  /** Upstream area (in cells) at which a stream is drawn as a river. */
  RIVER_ACCUM_CELLS: 22,
  RIVER_MIN_WIDTH_TILES: 1.7,
  RIVER_MAX_WIDTH_TILES: 4.2,
  /** A river tile is carved this far below its water surface. */
  RIVER_BED_CARVE_M: 1.6,
  /**
   * The deposit the sea lays on its own floor: how many metres of sediment lift
   * the floor at full depth, and the depth over which that lift runs out.
   *
   * A floor read straight from the relief falls away from the shore at the slope
   * of the ground, so the first metre below the surface is one tile wide and
   * every coast is a wall a body cannot wade at. The sea drops what it carries
   * where it slows down, so the first metres under its surface are its own
   * deposit and the floor rises toward the coast:
   * `floor = surface − max(d − lift·(1 − e^(−d/run)), sheet)`. The spine near
   * the shore is `1 − lift/run` of the relief's own, so a gentle coast gets a
   * wide shelf of shallows and a cliff coast a narrow one — the width of the
   * shallows follows from the ground, never from a shape painted on the map.
   * `lift = 0` reads the bare rock. Documented and measured in README §4.
   */
  SEA_BED_LIFT_M: 22,
  SEA_BED_RUN_M: 30,
  /** The thinnest sheet of sea water the world holds above its floor. */
  SEA_BED_SHEET_MIN_M: 0.25,

  /** Spawn: the search is deterministic and always finds the same green place. */
  SPAWN_SEARCH_RADIUS_TILES: 4800,
  SPAWN_SEARCH_STEP_TILES: 96,
  SPAWN_WATER_RADIUS_TILES: 100,
  /**
   * The spawn must not merely *see* water: a body must be able to walk to it.
   * The search floods the passable ground from the candidate and requires a
   * bank within this many tiles (see `reachableWater` in spawn.ts).
   */
  SPAWN_WATER_REACH_TILES: 10,
  /**
   * Every tile within this radius of the spawn must be dry land. The band wakes
   * scattered over `BODY.BAND_SCATTER_TILES` (7), and with the shore drawn on the
   * terrain's own contour a lake may reach the middle of the camp while the
   * centre tile is still dry: a spawn whose people wake in the water is not a
   * spawn. The water the first screen needs is still within
   * `SPAWN_WATER_REACH_TILES`.
   */
  SPAWN_DRY_RADIUS_TILES: 9,
  SPAWN_REACH_EXAMINE: 48,
  /** Share of the ground around the spawn that must be wooded. */
  SPAWN_FOREST_SAMPLES: 0.3,
  SPAWN_MOUNTAIN_RADIUS_TILES: 420,
  SPAWN_MOUNTAIN_HEIGHT_M: 280,
  SPAWN_TEMP_MIN_C: 18,
  SPAWN_TEMP_MAX_C: 30,
  SPAWN_ELEVATION_MIN_M: 2,
  SPAWN_ELEVATION_MAX_M: 110,
  SPAWN_MAX_SLOPE_M: 1.6,
  /** Forest cover sampled in a 24-tile square around the spawn candidate. */
  SPAWN_FOREST_COVER_MIN: 0.16,
  SPAWN_FOREST_COVER_MAX: 0.72,

  /**
   * Wall-clock pace of the simulation. One simulated day lasts exactly
   * REAL_SECONDS_PER_DAY of real time — ten minutes, so one simulated hour costs
   * 25 real seconds at 1× — whatever the tick interval is: the tick advances by
   * a fraction of a minute, derived from these two numbers and from the
   * interval (see `simMinutesPerTick` in apps/server/src/sim.ts). Changing the
   * pace is a parameter change, never a rewrite of the clock.
   *
   * A day therefore passes 144 times faster than the wall clock, and the people
   * still walk at the pace of people on screen: their speed is calibrated in
   * real seconds, not in simulated ones — see `BODY.WALK_MPS_REAL`. In the
   * world's own clock that compresses a day's walk into the ten real minutes
   * the day lasts (about 810 m, 202 tiles); the trade-off is recorded in the
   * dated decision D89 of `project_vision.md`.
   */
  REAL_SECONDS_PER_DAY: 600,
  /** Simulated minutes that pass per real second at 1x (1440 / 600 = 2.4). */
  SIM_MINUTES_PER_REAL_SECOND: 1440 / 600,
  /**
   * The server's tick cadence in real milliseconds. It is shared here so the
   * interface and the server compute the same live-speed ceiling: the fastest
   * rung the band can be lived at is a function of the pace and of this
   * interval, never a number written twice (see `maxLiveSpeedFor`).
   */
  TICK_INTERVAL_MS: 250,

  /**
   * How often the world row is rewritten, in real seconds.
   *
   * A snapshot is the *whole* state — the bodies, the journal, the marks of the
   * ground the band ate — so its size grows with the age of the world: measured
   * on this deployment, 74 KB at t=0, 240 KB at day 100, 730 KB at day 319. The
   * ticker used to write it every second, which is a gigabyte of SQLite writes
   * per quarter of an hour on the world's own SD card, and the cost climbed with
   * the age of the world: that is what made a long run feel heavy.
   *
   * The cadence is a *persistence* parameter and not a truncation: nothing is
   * dropped from the state, the window a hard kill can lose is simply the last
   * few simulated minutes. Player actions still save at once (they call
   * `applySavedWorld`), so nothing a hand does is ever waiting for the timer.
   *
   * The cadence follows what a save *writes*, and that is no longer 46.6 MB.
   * Measured on the deployed store (2026-11-27, session 93): at tick 69 504 the
   * state was **46.6 MB**, of which **42.3 MB was the decision journal** — the one
   * part of the state that never changes once written, rewritten whole on every
   * save. Measured with the kernel's own counters, the deployment wrote **556 MB
   * per minute (~780 GB/day)** to its card, and a save stalled the world for
   * 0.4–6.4 s: the world advanced 11.35 simulated minutes in 120 real seconds, a
   * tenth of what the tick asks for, and 11.3 TB had gone through the NVMe in
   * 1 178 hours. The journal has its own append-only table now, so a save writes
   * the hot state, and this number is a *floor*: `WRITE_BUDGET_MB_PER_DAY` below
   * is what decides the real cadence, from the bytes the process actually wrote.
   *
   * The window a hard kill can lose is the cadence (at most `SAVE_SECONDS_MAX`),
   * never an act of a hand: a player's act saves at once.
   */
  SAVE_SECONDS: 10,

  /**
   * The longest the world may go between two snapshots, in real seconds.
   *
   * The cadence is computed from the bytes a save costs and the day's budget
   * (`WORLD.WRITE_BUDGET_MB_PER_DAY`): a small world is written often, a deep one
   * less often. This is the ceiling that keeps the loss window a known number —
   * however large the world grows, a restart loses at most this much of it, and
   * the chronicle loses nothing at all because an event is a row of its own.
   */
  SAVE_SECONDS_MAX: 600,

  /**
   * How much the process may write to the block device in a day, in MB.
   *
   * It is the constraint that makes a persistent world possible on consumer
   * flash. A 128 GB NVMe has ~103 TB of endurance (measured: 11.3 TB written was
   * 11 % of it, session 93); at 1 GB/day that is two and a half centuries, at
   * 780 GB/day it is four months. The save clock measures the real bytes with
   * `/proc/self/io` — not the size of the JSON — and spaces the snapshots so that
   * the day stays inside this number: the world may grow forever, the writes may
   * not. Chronicle rows, journal entries and player acts are not throttled by it:
   * they are append-only, and they are written once.
   */
  WRITE_BUDGET_MB_PER_DAY: 1024,

  /**
   * How often the whole database is frozen into a consistent copy and sent to
   * the cloud, in real seconds.
   *
   * On the hybrid deployment the live database sits in RAM (`tmpfs`) and the
   * durable copy is a `VACUUM INTO` snapshot pushed by `rclone`. The snapshot is
   * taken from the open connection — one transaction, no downtime — and this
   * interval is therefore *the loss window of the machine*: a power cut loses at
   * most this much real time, which at the world's own pace is a couple of
   * simulated hours. At 900 s a 60 MB database is 96 snapshots a day (~1.2 GB a
   * day gzipped 5:1), well inside Google Drive's 750 GB/day. Shorter is a
   * smaller window and a heavier uplink; the parameter is the trade, not a law.
   */
  SNAPSHOT_SECONDS: 900,

  /**
   * Snapshots kept beside the live database, in RAM.
   *
   * They are what a corrupt download falls back to while the machine is still
   * on, and they cost the size of the world three times over: at 60 MB that is
   * 180 MB of a 1 GB tmpfs.
   */
  SNAPSHOT_KEEP: 3,

  /**
   * The tail of the decision journal a runtime keeps in memory, in entries.
   *
   * The journal is append-only and lives in its own table: it is **never
   * truncated** (it is the record a replay reads, and every entry stays on
   * disk). What no longer lives in memory is its *whole* history. Measured on
   * the deployed world (2026-12-05, session 108): 12 967 entries, **276 MB** of
   * JSON, the largest 231 661 bytes, and a boot that read the table whole died
   * of OOM (exit 137) in a 1.28 GB cgroup after 245 restarts in six hours. The
   * runtime holds the last `JOURNAL_TAIL_ENTRIES` — what the will panel and the
   * deliberation draw from — and the boot folds the table in batches to
   * continue the digest, so memory is a function of this number and not of the
   * age of the world.
   *
   * 128 is a window, a day of decisions at the world's pace; the full journal
   * is read on demand (`Store.readJournal`, a replay, an export). It bounds
   * memory, never the state.
   */
  JOURNAL_TAIL_ENTRIES: 128,

  /**
   * How many rows of the decision journal one save may re-encode, from the
   * plaintext form a world written before session 134 has to the gzip that
   * session 134 writes.
   *
   * The durable cost of a world is its journal (382 MB of 433 MB measured on the
   * deployed world), and every row written since session 134 is already gzip.
   * The history before it is not, and SQLite never shrinks a page by itself:
   * the rows have to be *rewritten* smaller, and `VACUUM INTO` (which the backup
   * already takes) is what makes the freed pages real on disk. Rewriting them
   * all at once at boot is exactly the memory and CPU spike §8 spent session 118
   * removing, so the re-encode is spread over saves: a window of rows per save,
   * behind a cursor that is a row of `settings`, so a boot continues where the
   * last one stopped instead of rescanning a 382 MB record.
   *
   * It is a *storage* budget: it never touches how many entries the world keeps,
   * and a row that a gzip cannot shrink is left as it is and never looked at
   * twice. The window is read in chunks the pass can be stopped between (an
   * entry is up to 231 kB), so the clock below lands on a boundary and a pass
   * always reclaims something.
   */
  JOURNAL_RECLAIM_ROWS: 512,

  /**
   * The wall-clock ceiling of one such pass, in milliseconds.
   *
   * The pass runs inside a save, on the thread that also steps the world, so it
   * must be interruptible: `JOURNAL_RECLAIM_ROWS` bounds the window of rows it
   * may walk and this bounds the time it may spend on it — whichever ends first.
   * The cursor moves to the last row actually examined, so a pass cut short by
   * the clock loses no work: the next save starts at the row after it.
   *
   * It is the point at which the pass stops *looking for one more chunk*, not a
   * hard stop: the read and the gzip of a chunk are the unit it is interrupted
   * between (an entry is up to 231 kB), so a pass costs one chunk beyond the
   * clock. Measured on the game host (`scripts/measure-journal-reclaim.ts`, the
   * deployed journal's shape: 15 099 rows, 24.6 kB each): **mean 294 ms, worst
   * 579 ms per pass, 421 passes, 124 s of CPU in total** to take the record from
   * 378.9 MB to 7.8 MB. That is 3 % of a 10 s save interval, and it is a save
   * that took a third of a second longer — never a world that stutters.
   */
  JOURNAL_RECLAIM_MS: 120,

  /**
   * Snapshots kept in the cloud, in `history/`.
   *
   * A history is what makes a torn or poisoned "latest" recoverable: the newest
   * generation is also the `latest` alias, so three generations are two more
   * chances than one and cost 2 × the world (≈ 50 MB gzipped). It is **not** an
   * archive — an archive is a deliberate export with its own retention — and a
   * cloud folder that grows with every save is a folder that fills the account.
   * The owner's instruction of 2026-12-02: keep at most three.
   */
  SNAPSHOT_HISTORY: 3,

  /**
   * The ceiling of `SNAPSHOT_HISTORY`, and the ceiling of `BACKUP_KEEP_HISTORY`.
   *
   * The owner asked for "max 3 backups", not for a default of 3: an environment
   * that says 24 must be *refused*, not obeyed, because the failure it produces
   * is a full Google Drive discovered weeks later. The ceiling is code, not
   * configuration, and the constructor clamps to it (`backup.ts`).
   */
  SNAPSHOT_HISTORY_MAX: 3,

  /**
   * How long after a refused upload the same snapshot is offered to the cloud
   * again, in real seconds.
   *
   * The uplink is not a promise. Google Drive answers `403 rateLimitExceeded`
   * when the *shared* client id every rclone in the world uses is busy, and a
   * household router drops a connection now and then: neither is a reason to
   * leave the world a quarter of an hour unbacked, which is what waiting for the
   * next scheduled snapshot would do. The snapshot itself is not taken again —
   * it is already frozen in RAM and the cloud simply has not confirmed it — so a
   * retry costs one upload and no SSD write.
   */
  SNAPSHOT_RETRY_SECONDS: 60,

  /**
   * The ceiling of that wait, in real seconds: the interval doubles on every
   * refusal, so a cloud that is down for an hour is asked once a quarter of an
   * hour instead of once a minute, and the first success puts the wait back to
   * `SNAPSHOT_RETRY_SECONDS`.
   */
  SNAPSHOT_RETRY_MAX_SECONDS: 900,

  /**
   * The observation multipliers offered to the player. They change how fast the
   * world is lived, never what it is: at 1× a person crosses the screen at the
   * pace of a person.
   *
   * The ladder doubles at every step and nothing in it is a special case: a
   * multiplier is a *request* for time, and the world answers it up to the pace
   * its people can be lived at. There is one clock, not two. A tick advances it
   * by `minutesPerTick × speed`, but never by more than `BAND_MINUTES_PER_TICK`,
   * because the band is what makes the calendar mean anything: a body's needs
   * are honest only at `BODY.MAX_STEP_MINUTES` a slice, and `BAND_SLICES_MAX`
   * slices are what one tick may pay for. Above that the calendar **waits**, and
   * the speed stored for the world is snapped down to the fastest rung it can
   * actually live (see `maxLiveSpeed`), so the header never promises a pace the
   * world is not keeping.
   *
   * This is a correction, dated 2026-11-21. Until session 83 the calendar took
   * the whole request and the band's clock was snapped forward over the minutes
   * it had not lived, counted in `bandSkipped`. The count was honest and the
   * world was not: ages, pregnancies, weaning and old age were read off the
   * calendar, so a band asked for the top of the ladder aged thirty years in
   * eleven lived days — the live world reached 11 200 calendar days with 11
   * lived, four people dead of an old age they never lived and two births in
   * thirty years. The gap between the calendar and the lived time is exactly the
   * bug the user saw as "nobody is ever born": a population cannot grow in a
   * history its people did not live. Cohorts (S7) are the abstraction that will
   * let a distant population be lived at a coarser grain and so let the calendar
   * move faster honestly; until then it waits for its people and `bandSkipped`
   * stays zero.
   *
   * Determinism is untouched: the slice never changes with the speed, only how
   * many of them a tick contains, and that is a constant, so the same seed
   * walked up and down the same rungs produces the same band and the same state
   * hash.
   */
  SPEED_PRESETS: [
    1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192,
    16384, 32768, 65536, 131072, 262144, 524288,
  ] as const,
  MAX_SPEED: 524288,
  /**
   * Physiology slices the band may be stepped with in one tick: how much of a
   * body's life one tick can pay for. 8 × `BODY.MAX_STEP_MINUTES` = 16 simulated
   * minutes per tick, which at the 250 ms tick and the ten-minute day is a band
   * up to 16× (see `BAND_MINUTES_PER_TICK`). It bounds the clock, and it is
   * never a quantity of time that is thrown away.
   */
  BAND_SLICES_MAX: 8,

  /**
   * The most simulated time one tick may advance the calendar: what the band is
   * able to live in a tick, and therefore all the time the world's one clock may
   * claim. `BAND_SLICES_MAX × BODY.MAX_STEP_MINUTES` at the constants of this
   * build (16 minutes). It is the bound the speed ladder is answered with, not a
   * cap on the state: the world does not lose time, it declines to run ahead of
   * the people who live it.
   */
  BAND_MINUTES_PER_TICK: 16,

  /** Time. One tick is one simulated minute of engine time. */
  MINUTES_PER_HOUR: 60,
  HOURS_PER_DAY: 24,
  DAYS_PER_YEAR: 365,
  MINUTES_PER_DAY: 1440,
  MINUTES_PER_YEAR: 1440 * 365,
  /**
   * Calendar epoch: year 1 begins in the warm season, at 06:00.
   *
   * A choice with a physical reason: the band at t=0 has empty hands — no fire,
   * no clothing, no shelter — and a naked body on a winter night is not
   * survivable. The world therefore starts at the summer solstice, and the
   * first winter arrives after the band has had a season to invent something
   * or to die. This is a parameter of the planet, not a narrative prologue.
   */
  EPOCH_DAY_OF_YEAR: 172,
  EPOCH_MINUTES: (172 - 1) * 1440 + 6 * 60,
  /** Synodic month used for the moon phase, in days. */
  SYNODIC_MONTH_DAYS: 29.530_588,

  /** Weather sampling. */
  WEATHER_FIELD_SCALE: 0.0011,
  WEATHER_TIME_SCALE: 0.055,
  /**
   * Wind is mostly light over land and only occasionally strong: the field adds
   * its range on top of a calm base, and a gust is rarer still. A planet where
   * every hour of every day blows a gale is not a windy planet, it is a bug.
   */
  WIND_BASE_MPS: 0.4,
  WIND_RANGE_MPS: 8.5,
  WIND_GUST_MPS: 9,
  WIND_MAX_MPS: 26,
  PRECIP_MAX_MM_H: 28,
  /** Humidity at which fog begins (rises with temperature in weather.ts). */
  FOG_HUMIDITY: 0.74,
  STORM_INSTABILITY: 0.62,

  /** Soil moisture memory used by the renderer and by the river recharge stat. */
  SOIL_MOISTURE_TAU_HOURS: 18,

  /**
   * The shape of a perturbation placed by a hand from outside the world
   * (`ClimateForcing` in weather.ts): it fades in, it fades out, and its rim is
   * soft. A perturbation is a difference from the air the seed would have had,
   * not a second climate, so it has no border line and no switch.
   */
  FORCE_RAMP_MINUTES: 20,
  /** Share of the radius that is at full strength; the rest is the rim. */
  FORCE_CORE_FRACTION: 0.55,

  /**
   * A storm (`front.ts`): the same mechanism as a perturbation, with a centre
   * that travels. The world raises its own from the seed, so none of these is a
   * schedule of disasters — they are the shape of the mechanism, and the air
   * itself decides whether one is born (`STORM_INSTABILITY`).
   */
  /** How often the world considers raising one: one draw per bucket of minutes. */
  STORM_BUCKET_MINUTES: 60,
  /**
   * The share of buckets that carry a storm. Two days in three have none, and a
   * storm that is born lasts `STORM_MINUTES`, so a world has quiet skies and
   * weather that arrives.
   */
  STORM_CHANCE: 0.08,
  /** Tiles from the place the band lives within which a storm is born. */
  STORM_REACH_TILES: 520,
  /** The radius a storm reaches, before the per-storm variation. */
  STORM_RADIUS_TILES: 46,
  /** How long a storm lives, in simulated minutes. Longer than a bucket: a
   *  storm outlives the hour it was born in. */
  STORM_MINUTES: 480,
  /** Instability the air must already have for a storm to be born in it. */
  STORM_BIRTH_INSTABILITY: 0.2,
  /** The weakest storm the mechanism produces, as a share of its ceiling. */
  STORM_STRENGTH_MIN: 0.3,
  /** What a storm at full strength adds, in each field's own unit. */
  STORM_WIND_MPS: 17,
  STORM_PRECIP_MM_H: 19,
  STORM_HUMIDITY: 0.32,
  STORM_COOL_K: 6.5,
  /**
   * How fast the air aloft carries a front across *this map*, tiles per hour
   * per m/s of wind. The real atmosphere's systems are hundreds of kilometres
   * wide and the simulated region is a few kilometres, so the pace is the
   * fragment's and not the planet's: at 12 m/s a front crosses the reach in
   * about a day, which is what a front does over a district.
   */
  STORM_DRIFT_TILES_PER_MPS_H: 3,
  /**
   * The air aloft steers the storm and does not fall to a dead calm when the
   * surface does: a front that stood still over the place it was born would not
   * be a front. This is that flow, in tiles an hour.
   */
  STORM_DRIFT_FLOOR_TILES_H: 9,
  /** No front outruns the ground it is crossing, whatever the wind says. */
  STORM_DRIFT_MAX_TILES_H: 42,

  /**
   * A fall from the sky (`fall.ts`): matter that arrives from outside the world
   * and does what matter does — it moves ground, it sets what is dry alight and
   * it breaks what stands under it.
   *
   * The one law here is the crater's: its radius grows with the cube root of the
   * energy, which is what impact craters do, so twice the energy is 26 % more
   * diameter and never twice the damage. The other shapes are documented shares
   * of that radius. The constants are in tiles because the map is; the law is the
   * world's. Below `FALL_ENERGY_FLOOR_T` an impact is not an event, it is dust.
   */
  FALL_ENERGY_FLOOR_T: 1,
  /** The tile radius of a crater per cube root of a tonne of TNT. */
  FALL_RADIUS_TILES_PER_CBRT_T: 0.5,
  /** How deep the bowl goes: a share of its radius, in radii. */
  FALL_DEPTH_OF_RADIUS: 0.3,
  /** The ejecta field, in bowl radii. */
  FALL_SPREAD_OF_RADIUS: 2.2,
  /** The blast that breaks what stands, in bowl radii. */
  FALL_BLAST_OF_RADIUS: 2.4,
  /** The ring that can take a spark, in bowl radii. */
  FALL_FIRE_OF_RADIUS: 1.3,
  /** What the blast adds to a body's injury at its very centre. */
  FALL_BLAST_INJURY: 0.9,
  /** And what it takes off its health there: a body at the centre is destroyed. */
  FALL_BLAST_HEALTH: 0.85,
  /** Fronts one impact may start: a fall near a river does not light the valley. */
  FALL_FIRES_MAX: 6,

  /** How often the world considers a fall: one draw per bucket of minutes. */
  FALL_BUCKET_MINUTES: 240,
  /** The share of buckets that carry one: with the energy law, a rare event. */
  FALL_CHANCE: 0.02,
  /** Tiles from the place the band lives within which the world strikes. */
  FALL_REACH_TILES: 520,
  /**
   * The world's own falls are small on purpose. A crater is derived from the
   * seed's own field across the whole bowl, and the tick has 50 ms: a hand calls
   * a big one outside the tick, where that cost belongs, while the planet's own
   * are bounded so the world's clock never pays for a hundred-tile crater.
   */
  FALL_WORLD_ENERGY_MIN_T: 40,
  FALL_WORLD_ENERGY_MAX_T: 4_000,

  /**
   * A rupture of the ground (`fault.ts`): the other geometry in which matter
   * moves — not a bowl, but a **line** with one side gone down and the other
   * gone up. Nothing is created: across the line the two sides carry opposite
   * offsets of `throw / 2`, so the volume one loses is the volume the other
   * gains, and the belt fades back to nothing so a rupture stays a place.
   *
   * The belt is a share of the throw, because a bigger slip breaks a wider
   * ground; the tips close over a share of the half-length, because a rupture
   * that ended in a wall of ground would be a rupture stopped by nothing.
   */
  FAULT_WIDTH_PER_M: 1.2,
  FAULT_WIDTH_MIN_TILES: 2,
  FAULT_WIDTH_MAX_TILES: 14,
  /** Tiles of fade beyond the belt, per tile of belt. */
  FAULT_FADE_OF_WIDTH: 1.6,
  /** Where the step itself happens: a share of the belt, measured from the line. */
  FAULT_CORE_OF_WIDTH: 0.45,
  /** How much of the rupture's half-length it takes to close at a tip. */
  FAULT_TIP_FADE_OF_HALF: 0.25,
  /** The lattice halo the moved ground needs: a tile's gradient is read two tiles out. */
  FAULT_GRADIENT_HALO_TILES: 2,

  /** Tiles over which the grain of the ground is read to find the strike. */
  FAULT_STRIKE_READ_TILES: 6,
  /** A gradient flatter than this is no grain at all, and the seed picks the strike. */
  FAULT_FLAT_GRADIENT: 1e-4,
  /** Tiles over which the local relief of a place is measured. */
  FAULT_RELIEF_READ_TILES: 8,
  FAULT_RELIEF_READ_DIRECTIONS: 8,
  /**
   * Relief under which the ground does not break. This is what keeps the world's
   * own quakes on the broken ground: a plain has no rupture, a range has them.
   */
  FAULT_MIN_RELIEF_M: 12,

  /** How often the world considers a rupture: one draw per bucket of minutes. */
  FAULT_BUCKET_MINUTES: 240,
  /**
   * The share of buckets that carry one, before the relief of the place has its
   * say. With six buckets a day and half the places too flat to break, this is a
   * rupture every three weeks of simulated time: the ground is patient, and a
   * world that shook every day would have nothing to notice.
   */
  FAULT_CHANCE: 0.008,
  /** Places inside the reach the world weighs against each other: it breaks the most broken. */
  FAULT_CANDIDATES: 10,
  /** Tiles from the place the band lives within which the world breaks the ground. */
  FAULT_REACH_TILES: 520,
  /** The world's own throws, from a scarp a body steps over to one a region remembers. */
  FAULT_WORLD_THROW_MIN_M: 0.4,
  FAULT_WORLD_THROW_MAX_M: 9,
  /** Tiles of rupture per metre of throw: a bigger slip breaks a longer line. */
  FAULT_LENGTH_PER_THROW: 18,
  FAULT_LENGTH_MIN_TILES: 12,
  FAULT_LENGTH_MAX_TILES: 220,

  /** What the jolt adds to the injury of a body on the line, at the very line. */
  FAULT_INJURY: 0.45,
  /** And what it takes off its health there: a rupture in open ground throws, it does not bury. */
  FAULT_HEALTH: 0.2,
  /** The divisor of the chronicle's weight: a large rupture reads as a full event. */
  FAULT_SEVERITY_LOG: 3.4,

  /**
   * An eruption (`eruption.ts`): the **third** geometry of moved ground, and the
   * only one whose ledger is open. A bowl takes from one place and lays it on
   * another; a rupture moves one side down and the other up. A vent does what
   * neither can say: the ground **gains matter from below**. The record states
   * exactly how much crossed that line (`liftedM3` up, `returnedM3` back down),
   * because a world that hid it would be a world that invented a mountain.
   *
   * One number decides everything — the volume brought to the surface. The
   * cone's radius grows with the **cube root** of it, like a pile's does, and its
   * height is that volume over the lattice sum of its own footprint; the shares
   * below say how much builds the cone, how much runs out as an apron, how wide
   * and how deep the summit hollow is cut.
   */
  ERUPT_RADIUS_TILES_PER_CBRT_M3: 0.28,
  /** No cone is thinner than this: a vent that opened is a place, not a point. */
  ERUPT_CONE_MIN_TILES: 1.5,
  /** The share of the matter that builds the cone. */
  ERUPT_CONE_SHARE: 0.86,
  /** The share that runs out and cools as an apron. */
  ERUPT_FLOW_SHARE: 0.14,
  /** The apron's radius, in cone radii. */
  ERUPT_FLOW_OF_CONE: 2.4,
  /** How far past the cone's foot the apron's centre sits, in apron radii. */
  ERUPT_FLOW_REACH_OF_TILES: 0.6,
  /** The summit hollow: its radius against the cone's, and its depth against its height. */
  ERUPT_CRATER_OF_CONE: 0.3,
  ERUPT_CRATER_DEPTH_OF_CONE: 0.35,
  /** Tiles over which the fall line is read, to know where the flow runs. */
  ERUPT_FLOW_READ_TILES: 5,
  /** A gradient flatter than this is no fall line at all, and the seed picks one. */
  ERUPT_FLAT_GRADIENT: 1e-4,
  /** Fronts one eruption may start: a flow into a river lights nothing. */
  ERUPT_FIRES_MAX: 5,
  /** What the mouth adds to the injury of a body standing on it. */
  ERUPT_INJURY: 0.8,
  /** And what it takes off its health there: the mouth of a vent is not survivable. */
  ERUPT_HEALTH: 0.7,
  /** The divisor of the chronicle's weight: a mountain that was not there reads full. */
  ERUPT_SEVERITY_LOG: 9.4,

  /** How often the world considers an eruption: one draw per bucket of minutes. */
  ERUPT_BUCKET_MINUTES: 240,
  /**
   * The share of buckets that carry one. Where it opens is the planet's answer:
   * the world weighs a handful of places inside its reach and opens a vent only
   * where **its own ground is volcanic rock**, so a world whose reach holds none
   * has no eruptions — the ground is the list, there is no table of volcanoes.
   */
  ERUPT_CHANCE: 0.004,
  ERUPT_CANDIDATES: 16,
  /** Tiles from the place the band lives within which the world looks for a vent. */
  ERUPT_REACH_TILES: 2_400,
  /**
   * The lattice the world reads its own region on to find volcanic ground — the
   * coarse one over the whole reach, and the fine one over the province it found —
   * and the reason it is a lattice and not a draw: a province is a few hundred
   * tiles wide inside a disc of a million, and a draw finds it once in years.
   */
  ERUPT_SEEK_STEP_TILES: 120,
  ERUPT_REFINE_STEP_TILES: 20,
  /** The world's own volumes, metres cubed: a hill of ash to a mountain of it. */
  ERUPT_WORLD_M3_MIN: 30_000,
  ERUPT_WORLD_M3_MAX: 3_000_000,
} as const;

export type WorldParams = typeof WORLD;

/**
 * The on-screen pace of a person, metres per REAL second at 1× — 21.6 px/s,
 * one four-metre tile every three seconds. Walking in the world's own time and
 * the reach a body is given to keep a goal are both derived from this number
 * and from the day length, so the pace of the clock never changes how far a
 * person can walk in the time they have.
 */
const WALK_MPS_REAL = 1.35;

/**
 * Movement in the world's own time: `WALK_MPS_REAL` scaled by how many
 * simulated seconds one real second carries (`86 400 / REAL_SECONDS_PER_DAY`).
 * At the ten-minute day that is 0.009375 m/s, 0.5625 m a simulated minute.
 */
const WALK_MPS = WALK_MPS_REAL * (WORLD.REAL_SECONDS_PER_DAY / 86_400);

/**
 * The stumble hazard of broken ground (`STUMBLE_SLOPE`), chance per metre
 * walked. The authored die was 0.0016 per simulated minute at the real gait of
 * `WALK_MPS_REAL` 1.35 m/s (81 m a minute), so the ground carries
 * 0.0016 / (1.35 × 60) ≈ 1.975e-5 per metre — one fall every 50.6 km of broken
 * ground. Read per minute instead of per metre it multiplied itself every time
 * the day shortened (6× under the four-hour day, 144× under the ten-minute
 * day, which collapsed the seed 20260101 band: 18 → 5 by day 100, 10 injury
 * deaths of 13). The ground a person walks does not depend on the clock (D90).
 */
const STUMBLE_CHANCE_PER_METRE = 0.0016 / (WALK_MPS_REAL * 60);

/**
 * The reach a body is given to get to a goal before it gives the goal up, in
 * tiles: 135, which is what forty simulated minutes covered under the
 * four-real-hour day (0.225 m/s × 2 400 s / 4 m). It is ground, not clock, so
 * recomputing the minute budget from the pace leaves the reach untouched: at
 * the ten-minute day 0.140625 tiles a simulated minute make it 960 minutes.
 */
const TRAVEL_LIMIT_TILES = 135;

/**
 * The body. Physiology and the reflexes of a human being with empty hands.
 *
 * Every number here is a documented parameter with a physical meaning, and none
 * of them is a cap on the simulated state: a body is created, lives and dies,
 * and the world may hold any number of them. The reflexes below are the *body*
 * (the equivalent fallback layer); what a body decides with a mind arrives in
 * S2 and never replaces this layer.
 *
 * Units are real: kilograms, metres, litres, kcal, watts and °C. The simulation
 * always works in true units and the renderer converts metres into pixels.
 */

export const BODY = {
  /** Bodies of the first band. Not a cap: the band is a starting population. */
  BAND_SIZE: 18,
  /** Youngest and oldest member of the first band, in years. */
  AGE_MIN_YEARS: 2.5,
  AGE_MAX_YEARS: 56,
  ADULT_AGE_YEARS: 16,
  /** A newborn is 0.5 m; an adult 1.64 m (female) / 1.77 m (male). */
  HEIGHT_AT_BIRTH_M: 0.5,
  ADULT_HEIGHT_M: { female: 1.64, male: 1.77 },
  ADULT_HEIGHT_SPREAD_M: 0.06,
  ADULT_MASS_KG: { female: 62, male: 76 },
  ADULT_MASS_SPREAD_KG: 8,
  /** A newborn weighs this much; a body's mass grows with its stature. */
  MASS_AT_BIRTH_KG: 3.3,
  /**
   * Mass against stature: a body is not a scaled photograph of its adult self,
   * it is thinner while it grows, so the curve is the allometric one (2.2).
   */
  MASS_HEIGHT_EXPONENT: 2.2,
  /** Lifespan drawn per individual, in years: a range, never a constant. */
  LIFESPAN_YEARS: { min: 62, max: 88 },

  /**
   * Reproduction. This is the closed core of the body — a mammal's biology, not
   * a script and not a social rule: nothing here counts "couples", chooses a
   * partner or decides that a birth is due. A female of fertile age conceives
   * while she is in her fertile window and a male of fertile age is within reach
   * of her; a pregnancy runs for its gestation and ends in a body; a child too
   * young to feed itself draws its food from its mother. Every number is a
   * measured human figure, and the world decides when they agree.
   */
  FERTILE_FROM_YEARS: 13,
  /** Fertility ends here: the last years of a woman's cycle are not fertile. */
  FERTILE_TO_YEARS: 45,
  /** Length of the ovarian cycle, in days (synodic month, as in biology). */
  CYCLE_DAYS: 29.53,
  /** Ovulation on this day of the cycle; the ovum is viable about a day and a half. */
  OVULATION_DAY: 14.5,
  OVULUM_VIABLE_DAYS: 1.5,
  /** Two bodies conceive only while they are together: this is how close. */
  MATING_DISTANCE_TILES: 2.2,
  /**
   * Conception hazard per hour of a fertile window spent together, ~0.6 %: a
   * cycle of regular company is a conception about one time in four, which is
   * the measured fecundability of a healthy couple. It is a *hazard*, so the
   * time step cannot double the chance of a birth.
   */
  CONCEPTION_HAZARD_PER_H: 0.006,
  /** A body with less fat reserve than this does not conceive: its own brake. */
  CONCEPTION_MIN_RESERVE: 0.22,
  /** A body with less health than this does not conceive either. */
  CONCEPTION_MIN_HEALTH: 0.6,
  /** Gestation of a human being, in days. */
  GESTATION_DAYS: 280,
  /**
   * Days of a pregnancy after which the belly is visible under a garment. Before
   * it, a body is pregnant and nobody can see it: perception reports a body, not
   * a state of the world.
   */
  PREGNANCY_VISIBLE_DAYS: 150,
  /** The energy a pregnancy costs on top of the mother's own rate, kcal/day. */
  PREGNANCY_KCAL_PER_DAY: 300,
  /** What a birth costs the mother: energy burned and water lost. */
  BIRTH_KCAL: 1200,
  BIRTH_WATER_L: 0.5,
  /**
   * Nursing. A child younger than this cannot feed itself and draws its food
   * from its mother; a mother who is away, dead or empty leaves it to its own
   * reserves, which is how an infant dies when its mother does.
   */
  WEAN_DAYS: 730,
  /**
   * Energy and water one nursing child draws in a day, at most — the size of a
   * mouthful, not a supply created by the world: every kcal of it is paid out of
   * the mother's own store, so a body nursing two children either eats for two
   * or spends her reserve, and never gives what she does not have.
   */
  LACTATION_KCAL_PER_DAY: 520,
  LACTATION_WATER_L_PER_DAY: 0.8,
  /**
   * The price of a pregnancy overlapping a lactation.
   *
   * Human milk output falls through a pregnancy: progesterone and oestrogen
   * suppress the action of prolactin, so a body that conceives while still
   * nursing gives its older child less each day, and by term what it makes is
   * mostly colostrum for the child it carries. This is the fraction of a day's
   * milk the older child still draws near term; the yield runs linearly from 1
   * at conception to this floor at `GESTATION_DAYS` (`milkYield`). It is a
   * state of the body, not a dial toward more or fewer births: it prices an
   * overlap the body already pays, so a band whose food lets a nursing mother
   * conceive now carries both mouths. A body with a full store gives more at
   * the floor than a thin one gives at full yield, because what she gives is
   * always bounded by her own reserve.
   */
  LACTATION_PREGNANCY_FLOOR: 0.2,
  /**
   * The return of a nursing mother's cycle. Lactational amenorrhoea is the
   * body's own spacing — it is why a band does not double in a season — and the
   * body, not a calendar, decides when it ends: a nursing mother ovulates again
   * only once `AMENORRHOEA_MIN_DAYS` have passed since the birth **and** her own
   * fat reserve has come back above `AMENORRHOEA_RESERVE`. A body that never
   * recovers waits for the weaning (`WEAN_DAYS`), which stays the ceiling.
   *
   * Both numbers are measured human figures, not a dial. The median return of
   * ovulation in a well-nourished nursing mother is 6–12 months, so 365 days is
   * the conservative end of that range; and suckling suppresses ovulation only
   * while the mother is in energy balance, which is why her store — the same
   * `reserveFraction` her appetite and her frame are read from — is the second
   * half of the rule. A thin body stays amenorrhoeic however long it nurses,
   * so an abundance of food is what shortens the interval and the ground's own
   * productivity, not this constant, is what a band's growth answers to.
   */
  AMENORRHOEA_MIN_DAYS: 365,
  AMENORRHOEA_RESERVE: 0.55,
  /** How far a child can be from its mother and still nurse from her. */
  NURSING_RANGE_TILES: 3,
  /** Age (days) up to which a body cannot walk and is carried by its mother. */
  CARRY_UNTIL_DAYS: 365,
  /** How far from the carrier a carried body stands, in tiles. */
  CARRY_OFFSET_TILES: 0.35,
  /** Share of a carried body's skin that the sky reaches. */
  CARRIED_EXPOSURE: 0.2,
  /**
   * Inheritance. A child's adult stature and temperament are its parents' mean,
   * pulled back toward the population mean (regression, 0.45) and drawn with a
   * spread of its own: siblings resemble each other and are never copies.
   */
  INHERIT_REGRESSION: 0.45,
  INHERIT_HEIGHT_SPREAD_M: 0.045,
  INHERIT_MASS_SPREAD_KG: 5,
  INHERIT_TRAIT_SPREAD: 0.16,
  /** Where the band lives: a home range around the spawn, in tiles. */
  BAND_SCATTER_TILES: 7,
  HOME_RADIUS_TILES: 20,
  /**
   * What counts as something to eat: the standing productivity under the feet
   * at or above which gathering is worth the walk to it. One number, read by
   * the reflex that looks for food, by the policy's own `forage` verb and by the
   * test that ends a walk — before session 51 it was the literal `0.16` written
   * three times, which is three answers to one question.
   *
   * A tile is never *empty*: a take keeps `1 − TAKE_SHARE` of what stands, so a
   * patch eaten three times still grows a little. Below this bound the ground is
   * not worth stopping for, and a hungry body that finds nothing above it in
   * reach walks home instead — the reflex that pins a band to the range it has
   * eaten, measured in session 51 (`project_vision.md`: 6.6–11.0 tiles from
   * where it started at thirty and at sixty days alike).
   */
  EDIBLE_FOOD: 0.16,

  /** Basal metabolic rate: 24 kcal per kg per day, as in physiology. */
  BMR_KCAL_PER_KG_DAY: 24,
  /** Activity multipliers applied to the BMR. */
  ACTIVITY: { idle: 1.25, walk: 2.4, work: 2.9, sleep: 1.02 },
  /** Glycogen store: ~30 kcal per kg of body mass (≈ 2 100 kcal for 70 kg). */
  GLYCOGEN_KCAL_PER_KG: 30,
  /** Fat reserve: ~950 kcal per kg of body mass; starvation is what eats it. */
  FAT_KCAL_PER_KG: 950,
  /** Water: 0.052 L per kg (≈ 3.6 L for 70 kg). */
  WATER_CAPACITY_L_PER_KG: 0.052,
  /**
   * How the body *looks* follows from what it has lived, and these are the
   * bands that turn state into a silhouette. Fatness is the fat reserve read
   * between `gaunt` and `heavy` (below the first the body is gaunt); it is not a
   * stored "body type". `lean` is the reserve below which a body is in low
   * energy availability and cannot hold its lean mass: a thin body is a thin
   * body, and the same person can be light one year and heavy the next.
   */
  FRAME_RESERVE: { gaunt: 0.12, lean: 0.55, heavy: 0.95 },
  /**
   * Lean mass: a body shows the work it has done over roughly this many days.
   * A labourer is muscular because they have been working, and a body that stops
   * loses it again on the same time constant.
   */
  MUSCLE_TAU_DAYS: 12,
  /**
   * The load of a full day of hard walking, in tiles walked per day: the unit in
   * which `Body.activity` is measured. It is a *reference*, not a cap — a body
   * that walks twice as far simply reads as trained as a body can be.
   *
   * Tuned on the world it has to describe: the distance an adult of a seeded
   * band actually walks, summed body by body over eighteen simulated days on
   * four seeds (measured 2026-11-12, 38 adults) — p10 750 tiles a day, median
   * 875, p90 975, maximum 1016. With 900 as the reference a forager reads as a
   * trained body, which is what it is; the separation between a labourer and a
   * body that hardly moves grows as the world invents work that is not walking.
   */
  LOAD_REF_TILES_PER_DAY: 900,
  /** A completed forage is work beyond the walk that reached it, in tiles-equivalent. */
  FORAGE_LOAD_TILES: 60,
  /** Insensible loss: 0.036 L per kg per day, before sweat and heat. */
  WATER_LOSS_L_PER_KG_DAY: 0.036,
  /** One drink at a water tile. */
  DRINK_L: 0.45,
  /** Energy needed to evaporate one litre of sweat (2.4 MJ). */
  SWEAT_J_PER_L: 2_400_000,
  /** Drinking and foraging take this long once the body has arrived. */
  DRINK_MINUTES: 2,
  FORAGE_MINUTES: 20,
  /**
   * How often the list of picked ground is swept of the marks that have grown
   * back (simulated minutes). It is a sweep of a *compaction*, not a cap: a mark
   * that is complete changes no sense anywhere, but sweeping on every take would
   * charge the whole list to every meal.
   */
  PICK_SWEEP_MINUTES: 60,
  /** An idle / wandering spell before the body re-evaluates. */
  WANDER_MINUTES: 9,
  /** A body stands in a windbreak this long, then weighs its needs again. */
  SHELTER_MINUTES: 30,
  /**
   * The shelter a place must give (0..1, `structureShelterAt`/`LocalSense`) for
   * a body to count it as out of the wind. Below it the ground is open. It is the
   * one threshold the reflexes and a proposed windbreak-rule share: a heap that
   * does not clear it is not worth a day of hands, and a body already standing in
   * a lee above it has no reason to raise another here.
   */
  SHELTER_MIN: 0.28,
  /**
   * The window the heat the moving air takes from a body is averaged over, in
   * simulated minutes (`Body.windKcal`): the memory the lee is proposed from.
   *
   * Half a day, because that is the shortest window that holds both the night a
   * naked body shivers and the afternoon the air moves, and because both extremes
   * are wrong in the same way: a measure that forgot within the hour would turn
   * every gust into a building site, and one that remembered a week would keep
   * proposing a lee through a calm. It is a measurement window like
   * `STRUCTURE.LEE_TRIAL_DAYS`, never a life of the measure: the burden is
   * re-measured every step, and a body that walks into a lee sees it fall.
   *
   * Measured both ways (session 146): the deployed world's band and two fresh
   * seeds, before and after the proposal was moved onto this measure — see
   * `MEASURE.md` §"Session 146".
   */
  WIND_MEASURE_MINUTES: 720,
  /** The body re-evaluates its action at most this often (simulated minutes). */
  DECISION_MINUTES: 2,
  /**
   * The longest slice of simulated time a body is stepped by at once.
   *
   * The band is stepped by exactly the time the tick advanced, so at 1x a body
   * moves a third of a metre per step and walks instead of teleporting. Only a
   * legacy snapshot, a stall, a fast-forward, a script or a test can produce a
   * longer slice, and then `stepBodies` cuts it into pieces of this length
   * (session 123: the cut used to live only in `stepBand`, so a caller that
   * stepped ten minutes at a time simulated a different world — the same seed
   * conceived at day 110 instead of day 21–25). A body never crosses ground it
   * did not walk on, and the length of a slice is never a choice of the caller.
   */
  MAX_STEP_MINUTES: 2,
  /**
   * A body that cannot reach a goal in this long gives it up and looks again.
   * Derived from the ground (`TRAVEL_LIMIT_TILES`, 135 tiles), not from the
   * clock: 960 simulated minutes at the ten-minute day's 0.140625 tiles a
   * simulated minute. Fixed at 40 minutes it would shrink the reach to 5.6
   * tiles and a builder back from the bank would drop the heap it was raising
   * (session 174, D89).
   */
  TRAVEL_LIMIT_MINUTES: Math.ceil(TRAVEL_LIMIT_TILES / ((WALK_MPS * 60) / WORLD.TILE_METRES)),

  /** Thermoregulation. Core temperature is a real state, not a bar. */
  TARGET_CORE_C: 37,
  SKIN_DELTA_C: 1.2,
  /**
   * Dry heat loss of a naked body, W per K of skin-to-air difference. The
   * measured range for a resting adult is 5–9 W/K, the low end being a body
   * that has already vasoconstricted: that is the state that matters here,
   * because the reflex below is what keeps a naked band alive through a night.
   */
  DRY_LOSS_W_PER_K: 6.5,
  /** Wind multiplies the loss: 1 + 0.11 · v^1.15. */
  WIND_COUPLING: 0.11,
  WET_COUPLING: 2.2,
  /** Solar gain on a naked body at the zenith, W. */
  SOLAR_GAIN_W: 140,
  /** Shivering can add at most this much heat, at a metabolic cost. */
  SHIVER_MAX_W: 320,
  /** Huddling with another body adds this much, up to `HUDDLE_MAX`. */
  HUDDLE_W: 110,
  HUDDLE_MAX: 330,
  /**
   * The share of its skin a body does not lose heat through when it is pressed
   * into a huddle: the skin that touches another body is not exposed to the air.
   *
   * Conduction alone (the `HUDDLE_W` term) is not what keeps a band alive
   * through a cold night, because two bodies at rest differ by less than a
   * degree and heat flows only down that difference. What a huddle really does
   * is *cover*: a body in a crowd of `crowding` has this share of its surface
   * out of the wind and out of the sky, and it is why the band's own bodies are
   * the only shelter it has before it invents one. Measured 2026-11-13: without
   * it a naked adult sleeping in the open lost 7 K of core in a winter night and
   * the band was extinct by day 739 on seed 5; the huddle was worth 0.2 K.
   */
  HUDDLE_COVER: 0.35,
  /** Skin deficit (K) at which the huddle term saturates; neighbours sit at resting skin. */
  HUDDLE_DRIVE_K: 6,
  HUDDLE_RADIUS_TILES: 2.6,
  /**
   * Bodies whose skin is close enough to exchange heat with this one: three
   * neighbours already saturate a huddle, and they are the three whose heat is
   * credited to their bond (see `relation.ts`).
   */
  HUDDLE_SHARERS: 3,
  /** Below this core the first answer to cold is another body, not a view. */
  HUDDLE_BELOW_C: 36.55,
  /** How far a body looks for its own when there is no windbreak to be found. */
  HUDDLE_SEARCH_TILES: 20,
  /** Heat capacity of the body, J per kg per K. */
  HEAT_CAPACITY_J_PER_KG_K: 3500,
  /**
   * Heat is exchanged through the skin, and skin goes with the square of the
   * third power of mass, not with mass: a child has a fifth of an adult's mass
   * but a third of its surface, so it does not lose heat five times faster. The
   * reference body is the 70 kg adult the loss coefficients were measured on.
   */
  REFERENCE_MASS_KG: 70,
  /** Respiration and small losses, W. */
  RESPIRATION_W: 10,
  /** Sweating capacity, W. */
  SWEAT_MAX_W: 400,
  /**
   * A windbreak does not subtract heat: it removes the wind. A body under a
   * full canopy or in the lee of a ridge feels a fraction of the air the field
   * carries, and loses heat accordingly — which is why a forest keeps a naked
   * body alive on a night a gale over open ground would kill it.
   */
  SHELTER_WIND_CUT: 0.85,
  /** Canopy overhead removes this fraction of the solar gain. */
  CANOPY_SOLAR_CUT: 0.8,
  /** And this fraction of the rain: standing under a tree keeps a body drier. */
  CANOPY_RAIN_CUT: 0.85,
  /**
   * Vasoconstriction: in the cold the skin cools far below the core (up to
   * ~6 K), which is what keeps a naked body alive in air it could not survive
   * with a skin at core temperature. It saturates within this many K of cold.
   */
  VASOCONSTRICTION_C: 6,
  VASOCONSTRICTION_RANGE_C: 1.5,
  /** Thresholds of the thermoregulatory response. */
  SHIVER_BELOW_C: 36.4,
  SWEAT_ABOVE_C: 37.3,
  HYPOTHERMIA_C: 35,
  HYPERTHERMIA_C: 40,
  CORE_DEATH_LOW_C: 30,
  CORE_DEATH_HIGH_C: 42.5,

  /** Fatigue rises while awake for 16 h and falls while asleep for 8 h. */
  AWAKE_HOURS: 16,
  SLEEP_HOURS: 8,
  SLEEP_ABOVE: 0.85,
  SLEEP_AT_NIGHT_ABOVE: 0.4,
  WAKE_BELOW: 0.16,
  /** Daylight below this counts as night for the sleep reflex. */
  NIGHT_DAYLIGHT: 0.12,

  /** Reflex thresholds as fractions of capacity. */
  THIRST_BELOW: 0.7,
  /**
   * A body standing at a bank drinks its fill (`decide`, reflex 1b): it stays
   * at the water until its store is this full, a draught of `DRINK_L` every
   * `DRINK_MINUTES`. The line sits just below 1 because the two minutes of
   * metabolism between two draughts take a sip of the store: a reflex that
   * asked for exactly full would call the body back to the water for ever.
   * Under the ten-minute day one draught is a dozen tiles of walking, so a body
   * that left the bank the moment it was no longer below `THIRST_BELOW`
   * carried twelve tiles of ground and turned back from anything farther
   * (session 174).
   */
  DRINK_FILL_BELOW: 0.98,
  HUNGER_BELOW: 0.45,
  FORAGE_PLAN_BELOW: 0.7,
  /**
   * Appetite follows the reserve (2026-11-13).
   *
   * `FORAGE_PLAN_BELOW` is the store fraction below which a body with a full
   * fat reserve stops what it is doing to eat. Hunger is not only the last
   * meal, though: a body with an empty reserve eats while there is still room
   * in it, because a deficit that has been carried for weeks is felt before the
   * stomach is empty. The extra hunger is linear in the missing reserve and it
   * is gone at `APPETITE_RESERVE_FULL`, so the loop has a resting point instead
   * of a ratchet: a thin body eats more, lays down fat, and its appetite falls
   * back to `FORAGE_PLAN_BELOW` as the reserve returns. A body never forages to
   * the brim at `APPETITE_MAX_BELOW`: a full store leaves no room for a meal.
   */
  APPETITE_RESERVE_FULL: 0.75,
  APPETITE_MAX_BELOW: 0.97,
  COLD_SEEK_BELOW_C: 36.2,
  /** Below this fraction of body water an action is interrupted, not finished. */
  EMERGENCY_WATER_BELOW: 0.32,
  HOT_SEEK_ABOVE_C: 38.1,

  /**
   * Movement. The pace of a person, in metres per REAL second at 1×.
   *
   * The world keeps two clocks, and this parameter is where they meet. A
   * simulated day lasts `WORLD.REAL_SECONDS_PER_DAY` of real time, so one real
   * second carries 86 400 / REAL_SECONDS_PER_DAY simulated seconds. On the
   * screen the body must cross the ground at the pace of someone walking —
   * 21.6 px/s, one four-metre tile every three seconds at 1× — so its speed in
   * the world's own time is this number scaled by that ratio.
   *
   * A person therefore walks the way a person walks on screen, and the
   * multiplier fast-forwards the whole world without changing the pace of a
   * person. At the ten-minute day the world's own time compresses that walk: a
   * simulated day covers 810 m (202 tiles), not the 19 km of a wall-clock
   * afternoon, because the day is ten real minutes (D89).
   */
  WALK_MPS_REAL,
  /** Movement in the world's own time: see `WALK_MPS_REAL`. */
  WALK_MPS,
  /** Speed multiplier in shallow water. */
  WADE_SPEED: 0.5,
  /** Deepest water a body wades into, metres. */
  WADE_DEPTH_M: 1.1,
  /** Deepest water a body walks into to drink, metres. */
  DRINK_DEPTH_M: 0.55,
  /**
   * A rise or fall larger than this, over one tile, is a cliff face and not a
   * slope: the body walks around it. Six metres over a four-metre tile is 56°,
   * which nobody climbs; anything below that is walked, slowly (see
   * `SLOPE_SLOWDOWN`) and sometimes on hands and knees (see `STUMBLE_SLOPE`).
   * A smaller threshold does not model a person, it fragments the map: on a
   * 45° hillside every straight step is over the limit while the diagonal ones
   * are not, and the band ends up in a lattice of one-tile cells with no walk
   * out — that is a defect of the rule, measured on seed 7, and not terrain.
   */
  CLIFF_STEP_M: 6,
  /** Slopes above this slow the body: speed / (1 + SLOPE_SLOWDOWN · (slope − 1)). */
  SLOPE_SLOWDOWN: 0.55,
  SLOPE_MIN_SPEED: 0.25,
  /** Reach at which a body is considered to have arrived at a goal. */
  REACH_TILES: 1.3,
  /**
   * The radius at which a body stands *on* a place, rather than near it.
   *
   * A tile is a square of one tile, so a body whose distance to the centre of a
   * place is below half a tile is rounded into that tile: it is standing on the
   * ground it named. `REACH_TILES` is not that radius — 1.3 tiles is a step and
   * a half, and treating it as arrival is how a thirsty body came to stand in a
   * dry neighbour tile, be told it had arrived, drink nothing, ask again and die
   * there (measured 2026-11-13: bodies dead of dehydration with `action: drink`
   * and a goal unchanged for hours, two tiles from the bank).
   *
   * The walk and the arrival test must use the same radius, or the body is
   * declared arrived exactly where the walk refuses to take another step.
   */
  ARRIVE_TILES: 0.35,
  /**
   * Motion a step buys but that is shorter than a tile is carried to the next
   * step, up to this many tiles. It is a bound on banked motion, not on where a
   * body may go: a body that cannot walk banks at most one tile, so clearing an
   * obstacle does not teleport it. Without the carry a step smaller than a tile
   * was discarded, and at the pace the server runs — a twentieth of a simulated
   * minute per tick — a body on a terrace took two hundredths of a tile per
   * tick and therefore took none, standing still until it died of thirst beside
   * water it could see (production, 2026-11-12).
   */
  STEP_CARRY_MAX_TILES: 1,
  /**
   * Motion never buys more than twelve tiles in one step — a fast-forwarded
   * world walks that in a single call — so the substep loop is bounded well
   * above it. The bound is on the work one step may do, not on where a body may
   * go: a walker that disagrees with the ground about a hair's width must not be
   * able to hang the tick on it.
   */
  STEP_SUBSTEPS_MAX: 12,
  /** Search radii of a need scan, in tiles, widened while nothing is found. */
  SCAN_RADII: [2, 4, 7, 11, 16, 23, 34, 50, 72],
  SCAN_BEARINGS: 12,
  /**
   * Kcal of expected meal that buy a body one tile of extra walking in the
   * choice of where to work. A gathering place is ranked by its distance less
   * what an act there is expected to put in the mouth, so the two foods are
   * compared in **one currency** — plants by `FORAGE_KCAL_PER_PRODUCTIVITY`,
   * game by its animal's meal times `FAUNA.CATCH_CHANCE` — and a body walks a
   * little further for a fuller hand.
   *
   * It replaces a bonus written for game alone, in a unit of its own (session
   * 123). That bonus could reach 1.5 where the whole range of plant productivity
   * bought 0.8, so a hare beside a patch outranked a meadow five to one, the band
   * hunted all day for an expected 12 kcal an act, and the first conception on
   * the reproduction seed moved from day 22 to day 110. One currency has no such
   * edge: game is preferred exactly when the sward is poorer.
   */
  SCAN_KCAL_PER_TILE: 1750,
  /** Injury from moving over broken ground: chance per metre walked (`STUMBLE_CHANCE_PER_METRE`). */
  STUMBLE_SLOPE: 1.15,
  STUMBLE_CHANCE_PER_METRE,
  STUMBLE_INJURY: 0.22,
  /**
   * Above this injury the damage drains health; below it the body carries it and
   * heals. Without a threshold a band living on broken ground could never heal:
   * every bruise kept health from recovering while it slowly drained it.
   */
  INJURY_FAILS_ABOVE: 0.45,

  /** Health decline per hour at the edge of each failure; 0 restores slowly. */
  HYPOTHERMIA_DECLINE_PER_H: 0.02,
  HYPERTHERMIA_DECLINE_PER_H: 0.03,
  DEHYDRATION_DECLINE_PER_H: 0.02,
  DEHYDRATION_BELOW: 0.2,
  STARVATION_DECLINE_PER_H: 0.006,
  RECOVERY_PER_H: 0.004,
  /** Foraging: kcal gathered per unit of the biome's own flora productivity. */
  FORAGE_KCAL_PER_PRODUCTIVITY: 1400,
  /** The share of a plant's water that counts as drunk while foraging. */
  FORAGE_WATER_L: 0.08,
  /**
   * Lipogenesis: the share of a meal that a body cannot hold in its glycogen
   * store which is laid down as fat. The rest is the cost of digesting and
   * converting it.
   *
   * This is the only way a fat store ever grows, and without it the reserve is
   * a one-way quantity: it falls with every cold night, every pregnancy and
   * every day of work and never comes back, so a band's fertility is spent once
   * and the band is extinct by its third generation even while it eats
   * (measured 2026-11-13: the mean reserve of the women fell 0.79 → 0.31 in
   * 1 900 days, and nobody was alive at day 20 000).
   */
  FAT_FROM_SURPLUS: 0.85,

  /**
   * A share of a meal, handed to a body that is failing (S4).
   *
   * The first exchange of matter between two adults the world has — milk was the
   * only one, and a child is not a peer. A body gathers a handful of food; if a
   * body it can see is failing badly and stands within `SHARE_REACH_TILES`, part
   * of that handful is eaten by the other instead. It costs the giver its own
   * meal, and it is the one thing a hand can do with food that is not yet in a
   * stomach: the meal is divided at the patch it was picked on, before anybody
   * swallows it. Nothing is carried and nothing is stored, so the world gains no
   * inventory — only an account, measured in the kcal that actually moved,
   * between the two bonds (`relation.ts`).
   *
   * What decides it is measurement, not a custom: the receiver's store, in the
   * same fraction the body layer uses for its own hunger, and the distance
   * between two bodies. What the giver never does is the prohibited thing — it
   * hands over food that exists, and only what it has just picked.
   *
   * Measured before the mechanism was built (session 100): a forage yields a
   * mean **342 kcal** and a body almost never has more than its store can hold,
   * so a "surplus at the meal" is not a thing the world produces — 0 surplus
   * meals in 6 days on seed 1234. What the world does produce is a body under
   * `HUNGER_BELOW` standing next to a body that is eating: 342–643 such pairings
   * in 10 days on the two seeds sampled. That is the door this mechanism uses.
   *
   * Since session 102 the account has **two sides**: matter handed to a body
   * this one already owes cancels that debt before it creates one, and a body
   * that is owed is fed a little earlier than a stranger.
   */
  SHARE_REACH_TILES: 2.6,
  /** The receiver's store fraction below which a share is offered. */
  SHARE_RECEIVER_BELOW: 0.3,
  /**
   * The store fraction under which a body this one *owes* takes a share.
   *
   * A debt is an account, and an account is a reason to feed somebody before
   * they are failing: a body that fed this one is a mouth as soon as it is
   * hungry, at the same point the body layer calls hunger, instead of waiting for
   * `SHARE_RECEIVER_BELOW`. The value equals `HUNGER_BELOW` on purpose — a debt
   * buys an earlier place in the queue, not a different idea of hunger — and it
   * is its own parameter so the claim of a debt can move without moving hunger.
   * A creditor above `SHARE_RECEIVER_BELOW` is handed **at most what is owed**,
   * never a gift, and only by a picker that is not itself failing (its own store
   * above `SHARE_RECEIVER_BELOW`): a hungry body eats its own handful first, so a
   * debt is a claim on food to spare, never on a body that is going under
   * (`handOver`, `body.ts`).
   */
  SHARE_CREDITOR_BELOW: 0.45,
  /** The share of a picked meal that goes to the other body, 0..1. */
  SHARE_FRACTION: 0.5,
  /** The most one meal hands on, kcal: half a day's store, not a store. */
  SHARE_MAX_KCAL: 400,
  /** Below this a share is not worth the act: it stays with the picker, kcal. */
  SHARE_MIN_KCAL: 40,
  /** The reference a received share's trust is measured against, kcal. */
  SHARE_TRUST_REFERENCE_KCAL: 600,
  /**
   * How much trust a received share buys, saturating: being fed is an outcome
   * between two people like heat shared or a way blocked. It never moves the
   * giver's own bond — nothing about giving pays the giver back.
   */
  BOND_SHARE_TRUST: 0.1,
  BOND_SHARE_AFFECTION: 0.06,
  /** The chronicle is told of a share once per pair per this many minutes. */
  SHARE_EVENT_GAP_MINUTES: 240,

  /**
   * A meal kept in the hands for a body this one owes (S4, session 113).
   *
   * Until now matter changed hands only at the patch it was picked on: a debt
   * could be paid only where food happened to be gathered, by a picker that owed
   * whoever stood next to it at that minute. A body that owes somebody and is
   * not itself failing now keeps part of its handful **in its hands** — a state
   * on the body, conserved like any store — and hands it over when the two are
   * within `SHARE_REACH_TILES`, wherever that happens. Nothing is created: the
   * kcal kept leave the meal the picker would have eaten, and they become the
   * creditor's store only when they are actually handed over.
   *
   * The body keeps at most what it still owes (`debtKcal - handKcal`), at most
   * `HAND_KEEP_FRACTION` of the handful and never more than `HAND_KCAL_MAX` in
   * its hands: a handful is carried back, not a harvest. Food in the hands is
   * **not** food in the stomach: when the body itself falls under
   * `SHARE_RECEIVER_BELOW`, or when there is no living creditor left, it eats
   * what it carries before the step's metabolism is paid. A debt is not a claim
   * on a hungry body (session 102's rule), and a meal held for nobody is its own.
   *
   * The payment itself is `SHARE_MAX_KCAL` per step at most (a share, not a
   * store), it never exceeds the debt or the creditor's room, and it goes through
   * `exchange` like any other meal, so what settles the account is exactly the
   * matter that moved and the chronicle tells it as a meal given back.
   */
  HAND_KCAL_MAX: 800,
  /** The share of a picked meal a body may keep in its hands for a debt, 0..1. */
  HAND_KEEP_FRACTION: 0.5,
  /**
   * How far a carrier will walk to bring a carried meal to the one it owes, in
   * tiles (S4, session 116).
   *
   * Until now a meal carried for a debt was paid only where a forage or a
   * meeting happened to bring the two together: the walk never turned toward
   * the creditor, so a debt owed to somebody who was not standing by stayed in
   * the hands until chance. A body that owes, is not itself failing and has
   * nothing more urgent on it now walks to the creditor — but only one within
   * this radius. Beyond it the meal waits in the hands for a meeting, exactly as
   * before: a creditor who has gone far is not a reason to abandon the ground a
   * body lives on. A value of 0 disables the seeking (the carrying of session
   * 113 is then unchanged), which is how the mechanism is measured against
   * itself.
   */
  HAND_SEEK_TILES: 24,

  /** A body that has not moved this long is stuck, and breaks out by reflex. */
  STUCK_MINUTES: 12,
  /** A body stuck against a wall looks for a way round it (nodes explored). */
  ROUTE_NODES: 2000,
  /** After a goal could not be routed the body drops it for this long. */
  ROUTE_RETRY_MINUTES: 6,

  /**
   * Which water a body can walk to is one flood over a disc of ground, shared
   * by every body standing in it. Forty-eight tiles covers the whole home range
   * of a band with room to spare, so the flood is made once and read by all;
   * a body that leaves the disc has it re-made around itself.
   */
  WATER_COVER_RADIUS_TILES: 48,
  /**
   * How far the water disc grows when it comes up empty.
   *
   * The radius above is a *budget of the flood*, not a property of the ground:
   * a body twenty steps beyond it used to be told there was no water, and told
   * so while a river ran one bend away. Measured (session 32, `scripts/measure-water.ts`,
   * 3 281 sampled places on seeds 1234/42/7): with a 48-tile disc **7.4 % of the
   * ground had no bank the walker could reach and 7.5 % of the places a thirsty
   * body walks from never arrived**; the histogram of the true walk
   * (`scripts/measure-water.ts`, seed 42) showed **37 of 41** stranded places
   * needed a walk of 49–96 steps, and exactly one needed more than 96.
   *
   * So the disc is re-flooded once at this radius before a body is told it has
   * no water. 96 steps is 384 m: beyond it the answer is a desert, and that is
   * the honest answer. The cost is paid only where the first disc failed and is
   * cached for every body standing there (measured: 0.15 s for 48, 0.66 s for
   * 96, 2.5 s for 192 — which is why the ceiling is 96 and not 192).
   */
  WATER_COVER_GROW_TILES: 96,
  /**
   * Discs of walkable ground the water flood keeps (oldest evicted first).
   *
   * A cache of a pure function (seed, ground, centre, radius), never state and
   * never a cap: one disc shared by the whole band was enough while the band
   * stood on one place, but the ten-minute day (D89) holds two places far
   * apart, and every 2-minute decision of a body standing past the rim of the
   * disc held re-flooded 9 409 tiles around itself. Measured on seed 1234,
   * session 174: **3 465 floods in 20 days, 83 s of the 91 s the band ran**.
   * With the discs kept, each place is flooded once.
   */
  WATER_COVER_DISCS: 8,
  /** Longest walk a body will follow to a bank before giving up on that water. */
  WATER_PATH_STEPS: 600,

  /**
   * Perception of other bodies. This is the eye and the ear, not a social rule:
   * what is here is how far a person can see, what stops the view, how far a
   * cry carries, and how many bodies a mind can hold at once. What a body does
   * with what it sees is decided in `decide` from its needs.
   */
  /**
   * A person is a readable figure out to here — posture, a wound, a belly. Six
   * hundred metres is a dot, and a dot is not evidence: what a body can act on
   * is what it can read, which is about a hundred metres of open ground.
   */
  SIGHT_TILES: 24,
  /**
   * The eyes at night. A dark-adapted person reads a figure at a few tens of
   * metres and no further, while a cry still crosses the valley: the radius
   * falls from `SIGHT_TILES` to this one as the light goes.
   */
  SIGHT_NIGHT_TILES: 16,
  /** Daylight at which the eyes are fully adapted to the dark. */
  SIGHT_DUSK_DAYLIGHT: 0.35,
  /**
   * What a full moon grants of the dark-to-day adaptation. A moon at the top of
   * its arc lights the ground enough to read a figure at about twenty tiles; a
   * new moon grants nothing and the eyes stop at `SIGHT_NIGHT_TILES`. It is a
   * legibility of the senses, not a physical lux: night vision is logarithmic,
   * and this is the number that makes a moonlit night different from a black one
   * *for the person walking in it*.
   */
  SIGHT_MOON_GAIN: 0.5,
  /** The eyes sit this fraction of the body's height above the ground it stands on. */
  SIGHT_EYE_FRACTION: 0.93,
  /** Sight lines remembered by `BodyWorld`, evictable and never state. */
  LOS_CACHE: 20000,
  /** A rise this far above the sight line is a crest, and hides what is behind it. */
  LOS_CLEARANCE_M: 0.6,
  /**
   * A cry is sound and goes over a crest: a distressed infant is heard through
   * terrain out to here. 90 tiles is 360 m, which is the crossing of a small
   * valley — a cry that carries, not a cry that is always heard.
   */
  CRY_HEAR_TILES: 90,
  /** Below this loudness a sound is not a signal, it is noise. */
  CRY_AUDIBLE: 0.15,
  /** A body younger than this cries: it cannot yet say what is wrong. */
  CRY_UNTIL_DAYS: 730,
  /** The deficit (1 − energy fraction) over which an infant's cry is hunger. */
  CRY_HUNGER_SPAN: 0.5,
  /** The deficit (1 − water fraction) over which an infant's cry is thirst. */
  CRY_THIRST_SPAN: 0.4,
  /** The stiffness/injury over which a cry is pain. */
  CRY_PAIN_SPAN: 0.3,
  /**
   * Attention. A person holds a handful of others in mind at once; that is the
   * capacity of a mind, not a limit on the world (see the cap audit: every body
   * is in the state whether or not it is attended to).
   */
  ATTENTION_MAX: 6,
  /** Salience is distance in tiles minus these bonuses: an urgent body wins. */
  SALIENCE_CRY_TILES: 60,
  SALIENCE_KIN_TILES: 25,
  SALIENCE_DISTRESS_TILES: 12,
  /** Injury at which the "this body is hurt" bonus saturates. */
  SALIENCE_INJURY_FULL: 0.35,
  /**
   * Two bodies occupy volume and cannot share the ground.
   *
   * A person is about half a metre across, which on a four-metre tile is a tenth
   * of a tile: this is the distance at which two bodies are inside each other,
   * and no more. It is deliberately small — a band that cannot stand closer than
   * a metre and a half of air is not a group of people, and a huddle is heat at
   * arm's length, not a diagram of personal distance.
   */
  PERSONAL_SPACE_TILES: 0.16,
  /** How long a mother stays with a child whose cry she answered, in minutes. */
  NURSE_MINUTES: 20,

  /**
   * Bonds between two bodies: what one of them has learned about the other from
   * what actually happened between them. These are quantities of a *relation*,
   * not a catalogue of feelings written by hand: every one of them is moved only
   * by a measured outcome of the world (heat received, milk given, a cry
   * answered, a way blocked, a body found dead), and all of them decay if
   * nothing happens.
   *
   * The reference for the warmth term is about forty minutes of a full huddle
   * (110 W for 2 400 s ≈ 63 kcal), so one night beside a body is an
   * acquaintance and a week of nights is trust.
   */
  BOND_WARMTH_REFERENCE_KCAL: 63,
  /** Share of the remaining gap closed by one reference huddle, per quantity. */
  BOND_TRUST_GAIN: 0.25,
  BOND_AFFECTION_GAIN: 0.35,
  BOND_RESENTMENT_EASE: 0.5,
  /** The most a shove that blocks the way costs, over the whole distance. */
  BOND_BLOCK_FEAR: 0.06,
  BOND_BLOCK_RESENTMENT: 0.12,
  /** A push shorter than this is two bodies breathing, not a body blocked. */
  BOND_BLOCK_MIN_TILES: 0.01,
  /** Grief: how much a known body found dead adds to distress, once. */
  BOND_GRIEF_DISTRESS: 0.45,
  /** Time constant of forgetting, in days: what is not renewed fades. */
  BOND_TAU_DAYS: 30,
  /** The dead are forgotten more slowly, because nothing renews their memory. */
  BOND_DEAD_TAU_MULT: 4,
  /** Below this a quantity is no longer a memory of anything. */
  BOND_FORGET_BELOW: 0.02,
  /** A debt smaller than this is forgotten with the rest of the bond, kcal. */
  BOND_FORGET_DEBT_KCAL: 60,
  /** How many bonds the inhabitant sheet shows (the state holds all of them). */
  BOND_VIEW_MAX: 6,
  /**
   * Two outcomes closer than this are one occasion: a night in a huddle is one
   * night, not nine hundred steps, and `contacts` counts occasions.
   */
  BOND_CONTACT_GAP_MINUTES: 30,
  /**
   * What one conversation is worth to a bond. The reference is the whole of
   * `TALK.MINUTES`: a conversation kept to its end closes six per cent of the
   * remaining trust and nearly eight of the affection, which is a little less
   * than a cold night in a huddle (a quarter of the trust) and a great deal less
   * than milk. A band that speaks every day becomes a band that knows each other;
   * one that speaks once does not. The ease takes the edge off fear and of a
   * grudge, in proportion to the same share: time spent harmlessly is evidence.
   */
  BOND_TALK_REFERENCE_MINUTES: 10,
  BOND_TALK_GAIN: 0.06,
  BOND_TALK_AFFECTION: 1.25,
  BOND_TALK_EASE: 2,

  /**
   * Affect. Two continuous quantities, because a mood that is a word is a
   * catalogue: distress is how far the body is from what it needs, fear is how
   * much it expects harm from what it can see. Both are state — they persist and
   * they are in the snapshot — and both are smoothed, because a body carries the
   * hour it has had and not only the instant it is in.
   */
  DISTRESS_TAU_HOURS: 3,
  FEAR_TAU_HOURS: 6,
  /** Core temperature below the set point that is a whole distress, in K. */
  DISTRESS_COLD_SPAN_K: 2.5,
  /** Glycogen fraction below which hunger is distress. */
  DISTRESS_HUNGER_BELOW: 0.35,
  /** Injury that is a whole distress. */
  DISTRESS_INJURY_SPAN: 0.4,
  /** Health lost that is a whole distress. */
  DISTRESS_SICK_SPAN: 0.5,
  /**
   * How the bonds move a decision. A warmth huddle prefers a body it trusts and
   * avoids one it fears: the weight is in units of the search radius, so a bond
   * can move the choice by a third of the distance the body is willing to walk —
   * never so far that a huddle scatters.
   */
  BOND_PREFERENCE_WEIGHT: 0.3,
  /** Above this fear a body will not choose that one while another is in reach. */
  BOND_AVOID_ABOVE: 0.35,
  /** A feared body is given this much more room, as a share of personal space. */
  BOND_FEAR_SPACE: 2,
  /** Distress that makes a body seek contact this much earlier (K). */
  BOND_DISTRESS_CONTACT_C: 0.45,

  /** Cell of the spatial grid used by body spacing, in tiles. */
  GRID_CELL_TILES: 4,
  /** Cell of the grid used by looking: coarse, because sight is a long radius. */
  PERCEPTION_CELL_TILES: 24,

  /**
   * What a body senses of the air is the physical weather field sampled on a
   * grid of 8 tiles (32 m) and one hour, then interpolated in space and time.
   * Air is a continuum: a body does not meet a new microclimate every step, and
   * sampling the field exactly per body per minute costs fifty times more for a
   * difference no physiology can feel. The grid *is* the field, only coarser.
   */
  SENSE_CELL_TILES: 8,

  /**
   * The will (S2). A deliberation is asked outside the tick and its answer is
   * an *intention*: an order to perform one of the body's own primitive actions,
   * never a command that overrides the body. It stops binding after this many
   * simulated minutes, and a place further than `INTENT_MAX_TILES` is refused as
   * meaningless (a body does not walk a hundred tiles to stand still).
   */
  INTENT_MINUTES: 20,
  INTENT_MAX_TILES: 120,
  /** How often the server asks one body, in simulated minutes. A cadence of the
   *  engine, chosen to stay inside `LLM_BUDGET_PER_MINUTE`; it is not a cap on
   *  anything the world can do. */
  WILL_TICK_MINUTES: 30,

  /** Evictable caches, never caps on the world. */
  TILE_CACHE: 24000,
  WEATHER_CACHE: 4096,
  LOCAL_CACHE: 8192,
  /** Bounded answers of `BodyWorld.waterWithin` (a pure function of seed, ground
   *  and place): evictable, and only ever a cost cache, never a cap. */
  WATER_WITHIN_CACHE: 8192,
} as const;

/**
 * What a body keeps beside itself (S6).
 *
 * A band that eats well does not stop eating: until this unit, the meal that did
 * not fit a full stomach and could not be laid down as fat was **destroyed** —
 * `layAside` added only what the reserve had room for and the rest of the handful
 * vanished. On the measured runs of 2026-12-16 the fat reserve stands at its own
 * capacity from about the twentieth day on every seed (`meanReserve` 1.000), so
 * that destruction is not an edge case: it is where every surplus of the world
 * went.
 *
 * The store is that surplus, kept: matter set aside beside the stomach, beside
 * the hands and beside the fat reserve, conserved like any other store of the
 * body (it is in the snapshot and in the digest, and the chronicle's shares move
 * it through `exchange` like everything else). It is **matter, not money**: what
 * a body keeps is whatever the ground gave it, and the world has no inventory of
 * named goods because it has no goods — only what was picked.
 *
 * Keeping costs something, and the cost is the world's own: the air rots it.
 * `SPOIL_PER_DAY` is the share of a kept meal that is lost in a day at
 * `SPOIL_REF_C`, and it doubles every `SPOIL_Q10` degrees, so a store is worth
 * keeping in a cold season and worthless in a heat wave — the same weather the
 * sky, the soil and the rivers already run on, never a second number. A store
 * that spoils is a store that can be *measured*: `Body.storeSpoiledKcal` carries
 * what the air took, and it is the column a session reads to prove the cost.
 *
 * Only what the body cannot use is kept: the stomach first, the fat second (at
 * its conversion cost, `BODY.FAT_FROM_SURPLUS`), the store third. So no reserve
 * changes and no fertility constant moves (D7) — the store cannot make a body
 * thin, and it cannot make a mother fertile, because it is what was left over.
 *
 * What the store is *for*: a body that is under its own appetite eats from it
 * before it walks (`MEAL_KCAL` at a time, never more than its stomach holds), so
 * the food a good week leaves stands between the body and a bad one; and a body
 * that carries more than `GIVE_ABOVE` of what it can carry can hand part of it to
 * somebody failing beside it, which is the first exchange the world has that is
 * caused by a surplus rather than by a debt.
 *
 * `MAX_KCAL: 0` is not a game mode: it is the mechanism off, the control arm a
 * measurement compares against on the same tree (`--no-store`).
 */
export const STORE = {
  /**
   * What one body can keep beside itself, kcal. A bundle of what was picked, not
   * a granary: two to three days of one adult's food, and it is carried, so it is
   * bounded by the body that carries it. It bounds *this body's cache* and never
   * the world: what exceeds it is left on the ground where it was picked (the
   * handful not taken), and a hundred bodies can keep a hundred bundles.
   */
  MAX_KCAL: 6000,
  /**
   * The share of a kept meal the air takes in one day at `SPOIL_REF_C`, 0..1.
   *
   * Fresh gathered food in warm air wilts, molds and is eaten by everything
   * smaller than a person; 0.25 a day is a hand's breadth of that, and it is the
   * price of keeping instead of eating.
   */
  SPOIL_PER_DAY: 0.25,
  /** The air temperature the daily loss is stated at, °C (a mild day). */
  SPOIL_REF_C: 18,
  /**
   * Degrees per doubling of the loss: the rot of the world is a Q10 law, as
   * every biological rate is. 10 °C doubles it; freezing nearly stops it, and a
   * store kept through a frost is the food a band has in the spring.
   */
  SPOIL_Q10: 10,
  /**
   * The most a body eats out of its own store at one step, kcal: one meal. It is
   * the appetite of a body that has been waiting, not the whole bundle, and it is
   * never more than the stomach has room for.
   */
  MEAL_KCAL: 600,
  /**
   * A mouthful below which nothing is moved, kcal — the same floor the hands use
   * (`BODY.SHARE_MIN_KCAL`), stated here so a store of crumbs is not a store.
   */
  MIN_KCAL: 40,
  /**
   * The share of what a body can carry it keeps before it gives anything away,
   * 0..1: a gift out of a surplus is what is above the part a body keeps for
   * itself. A body hands over what it can spare, never the bundle it lives on.
   */
  GIVE_ABOVE: 0.5,
} as const;

/**
 * Practice that becomes a specialty (S6, issue #11).
 *
 * A body that has gathered every day for a season gathers better than the same
 * body on its first morning. These are the numbers of that law (`skill.ts`): a
 * skill is keyed by the primitive act that built it, grows asymptotically with
 * every completed act, halves whenever `FORGET_HALF_DAYS` pass without one, and
 * multiplies the yield of its act by `1 + YIELD_GAIN · level`. None of them is a
 * cap on the world: there is no list of trades, no ceiling on how many acts a
 * body may perform and no per-body skill count.
 */
export const SKILL = {
  /**
   * The share of the remaining gap one completed act closes, 0..1: the level
   * approaches 1 and never passes it, so the first day teaches more than the
   * hundredth. 0.01 is a level of about half after 70 acts (six to eight days of
   * gathering) and about 0.8 for a body that forages most days of a season.
   */
  GAIN_PER_ACT: 0.01,
  /**
   * Days without the act in which a level halves: a month of doing something
   * else costs half of what the hands knew, and the season gone is not erased.
   */
  FORGET_HALF_DAYS: 30,
  /**
   * The most a full practice adds to the yield of its act, 0..1: at level 1 the
   * same ground gives `1 + 0.6` of what it gives a novice, and at level 0 it
   * gives a novice exactly what the world gave before this law existed.
   */
  YIELD_GAIN: 0.6,
  /**
   * The share of the appetite threshold a full practice adds when a body plans
   * gathering while it still has reserve left, 0..1 (`decide`): at level 1 a
   * practised gatherer goes to gather while its store stands under
   * `FORAGE_PLAN_BELOW + 0.2` (0.9) instead of 0.7, bounded by
   * `BODY.APPETITE_MAX_BELOW`. This is the decision layer reading the skill: a
   * specialty shows in when a body chooses to practise it, not only in what its
   * hands bring back. At level 0 the threshold is the one the world had before
   * this law existed.
   */
  PLAN_THRESHOLD_GAIN: 0.2,
} as const;

/**
 * Two people talking to each other.
 *
 * A conversation is not a verb of the body — the body layer's vocabulary is the
 * handful of things a body does to survive, and `talk.ts` keeps it that way. A
 * conversation is a **hold**: two bodies that are not failing at anything and
 * that stand within a certain distance stay where they are for a while, and the
 * words (when a mind answers for them) are history. The hold is state on the
 * body; the words are journaled; the encounter is in the chronicle.
 *
 * Every number here is a threshold of the mechanism or a budget of one request.
 * None of them limits how many people a world may have, how often they may meet
 * over a life, or what they may say: a body that has talked waits, a body that
 * has not talks again as soon as it is quiet and in company.
 */
export const TALK = {
  /**
   * How close two bodies must stand, in tiles, to hold a conversation: 2.4 tiles
   * is under ten metres, which is the distance at which two naked people with no
   * words for shouting actually speak. It is also under `ONTOLOGY.TEACH_REACH_TILES`
   * (2.5): a conversation is exactly the situation in which one mind may show
   * another what it has worked out, so the two mechanisms meet where they should.
   */
  RANGE_TILES: 2.4,
  /**
   * How long a conversation holds the two bodies, in simulated minutes. Ten: at
   * the world's pace (ten real minutes per day, 2.4 simulated minutes a real
   * second) that is a little over four seconds of a person standing and
   * speaking — long enough to be seen, short enough that nobody starves for
   * it, because the body layer keeps survival above company anyway.
   */
  MINUTES: 10,
  /** How often the world looks for two people who could speak, simulated minutes. */
  CADENCE_MINUTES: 10,
  /**
   * Simulated minutes a body waits after a conversation before it is drawn into
   * another. An hour and a half: people spend most of a day apart, and a band of
   * twenty that talked every ten minutes would be a chorus, not a band.
   */
  COOLDOWN_MINUTES: 90,
  /** Below this age a body has no words to exchange yet: it is talked *to*. */
  MIN_AGE_YEARS: 3,
  /**
   * A body takes part only while nothing is failing on it. These are the stores
   * below which the body layer already has something more urgent to do (thirst,
   * hunger), widened a little: a conversation is what a comfortable body does.
   */
  WATER_MIN: 0.45,
  ENERGY_MIN: 0.35,
  /** Above this distress a body is not company: it is a body with a problem. */
  DISTRESS_MAX: 0.45,
  /**
   * A body that finds itself this far from the one it was speaking with has left
   * the conversation, in tiles. It is not a leash: the hold only keeps a body
   * that has nothing else to do, and a thirst pulls it away at the first step.
   */
  LEAVE_TILES: 6,
  /**
   * The size of a deficit (or of the gap between two bodies) that is worth
   * naming as what a conversation is about, 0..1. A tenth: a body that has drunk
   * and eaten still notices that the other one has not, and a pair with nothing
   * at all between them is a pair standing in the same place.
   */
  TOPIC_SALIENCE: 0.1,
  /** The most lines one exchange may carry: a turn or two, never a script. */
  LINES_MAX: 3,
  /** Characters of one line. A longer line is cut at a word: a bubble, not a page. */
  LINE_CHARS: 240,
  /**
   * How far the camera may be from a speaker and still *read* the words, in
   * tiles (56 m). Beyond it the map shows only the badge over the head: a player
   * standing across a valley cannot hear a conversation, and drawing the words
   * anyway would be an interface that lies about the world.
   */
  READ_TILES: 14,
  /**
   * The token room one exchange is asked for. Like `PLAYER.SPEAK_ANSWER_TOKENS`
   * this is measured, not guessed: a reasoning model spends completion tokens on
   * its thinking before it writes the lines, and a room too small returns an
   * empty answer that is not a refusal.
   */
  ANSWER_TOKENS: 700,
  /** How long the world waits for the words before the bodies stay silent. */
  ANSWER_DEADLINE_MS: 45_000,
  /**
   * The weight the *first* exchange between two people carries in the chronicle.
   *
   * Only the first is told: two people who have already spoken talking again is
   * the most ordinary thing a band does — it moves their bond and it shows on the
   * screen while it lasts, but it is not news, and a chronicle that told every
   * conversation would bury the inventions, the deaths and the storms under a
   * line a minute. What is news is a stranger becoming somebody, and that happens
   * once per pair.
   */
  SEVERITY_FIRST: 0.12,
  /**
   * The languages the people of this world can be *heard* in. The words are the
   * interface's translation of what the bodies say — the same convention the
   * chronicle uses for the events it tells — and the world's own invented words
   * (its names, its lexemes) are never translated at all.
   */
  LANGS: ['it', 'en'] as const,
} as const;

/**
 * What the air takes back of a body that has stopped.
 *
 * A corpse is matter, and matter in a world of weather does not stay as it fell:
 * it gives itself back to the ground at a rate the air decides. Warmth, water and
 * frost are the only three things in this block, because they are the three
 * things that act on it; there is no "stage of decay" here and no catalogue of
 * what a body looks like after a week, because that would be a picture drawn by
 * hand rather than a process.
 *
 * The numbers say what the world does: in warm wet air a body is gone in days,
 * in the cold it lasts a season, and nothing decays while the ground is frozen
 * faster than a fifth of the summer rate.
 */
export const DECAY = {
  /** Fraction of a body given back per day at the reference temperature, dry. */
  RATE_PER_DAY: 0.09,
  /** The air this rate is quoted at, °C. */
  REFERENCE_C: 15,
  /** How much faster each 10 °C of warmth makes it (van 't Hoff's rule). */
  Q10: 2,
  /** Rain, dew and standing water speed it by up to this fraction. */
  MOISTURE_GAIN: 0.8,
  /** What is left of the rate when the ground is frozen. Never zero: nothing is. */
  FROST_SLOW: 0.2,
  /**
   * Decay at which nothing of the body is left to draw and the record leaves
   * the state. It is not truncation: the death is in the chronicle, the memory
   * of it is in everybody who was there, and the matter went where matter goes.
   */
  GONE_AT: 0.995,
} as const;

/**
 * Mourning: what a body does when it finds one of its own dead.
 *
 * A death in this world is not a number on a counter — it is a person who was
 * there and is not, and the people who knew them are the ones who answer it. The
 * mechanism is one hold (`Body.mourn`), the same shape a conversation uses: the
 * body walks to where the person lies, stands there, and the world draws it.
 * Nothing is written about grief and no behaviour is named after a custom; what
 * the block holds is how long the body stays, how close, and how much of the
 * loss it keeps feeling while it does.
 *
 * It is deliberately *not* a cultural rule: any mammal that knows another one
 * dead can stand by it, and whether a band ever invents a rite around it is the
 * band's business (S2/S4), not this block's.
 */
export const MOURN = {
  /**
   * Simulated minutes a body stands by the dead: two hours. At the world's pace
   * (ten real minutes a day, 25 real seconds to the simulated hour) that is
   * fifty real seconds of a person standing still — long enough to be seen and
   * to be a decision, short enough that it does not starve a band, because
   * every need ranks above it anyway.
   */
  MINUTES: 120,
  /**
   * How close it stands, in tiles (6.4 m). A body's length and a half: near
   * enough to read as standing by the person, far enough that the sprite is not
   * on top of the one on the ground — and since each mourner approaches from its
   * own side and stops at this radius, several of them spread around the body
   * instead of piling on it.
   */
  STAND_TILES: 1.6,
  /**
   * The distress a mourner is kept at while it stands there, 0..1. Grief is a
   * quantity of the body (`relation.grieved` adds to it) and the mood otherwise
   * drifts back to what the needs say within the hour; this floor is what keeps
   * the loss legible on the face and in the sheet for as long as the body stands
   * by the dead. It sits under `TALK.DISTRESS_MAX`, so a mourner is still
   * somebody another person can speak to.
   */
  DISTRESS: 0.35,
} as const;

/**
 * The will, as a resource of the deployment.
 *
 * Every cadence above is in *simulated* minutes, because that is the pace the
 * world is lived at. The council of models, on the other hand, is finite and
 * answers in *real* time, and the two clocks diverge as soon as the player
 * observes the world faster than 1x: at 8192x a minute of real time is 27
 * simulated hours, so six questions each "due every twenty minutes of the world"
 * became six questions due on every tick — thousands of model calls per minute
 * of real time, on an SBC, for a world whose people had moved a third of a metre.
 * Measured on this deployment before the floor existed: 532 questions in 23
 * minutes for 26 accepted answers, with the fallback chains churning through
 * every provider on each one.
 *
 * The floor does not change what the world is, and it does not change the
 * cadence of a world observed at 1x (twenty simulated minutes are a hundred real
 * seconds there): it only says that no matter how fast the world is lived, one
 * question of the same kind costs at least this much real time, and no more than
 * `MAX_IN_FLIGHT` questions may be outstanding at once. The answers that do
 * arrive are journaled as always, so a replay reads the same world.
 */
export const WILL = {
  /** Least real milliseconds between two questions of the same kind. */
  MIN_REAL_MS: 1200,
  /** How many questions of the whole will may be outstanding at once. */
  MAX_IN_FLIGHT: 2,
} as const;

/**
 * The open ontology (S2). A rule an invented record may carry is expressed over
 * the closed vocabulary of `ontology.ts`: facts of the core state, one measured
 * outcome per primitive action, a modifier with a bounded factor and duration,
 * and a cost paid out of the body's own store. Nothing here names a culture, a
 * technique or a thing: every value is a physical quantity.
 */
export const ONTOLOGY = {
  /** How often a body weighs its rules against its state (simulated minutes). */
  RULE_CHECK_MINUTES: 2,
  /** Bounds of a modifier: a factor outside this range is not a mechanism. */
  FACTOR_MIN: 0.5,
  FACTOR_MAX: 2,
  /** A modifier lives between these simulated minutes. */
  MODIFIER_MIN_MINUTES: 30,
  MODIFIER_MAX_MINUTES: 480,
  /** Between two firings of the same rule: the effect must be over for a while. */
  RULE_GAP_MINUTES: 60,
  /** A rule may read at most this many conditions: a decision is not a formula. */
  PREDICATE_MAX_TERMS: 4,
  /** A cost may not exceed this many kcal (or litres) in one firing. */
  COST_MAX: 900,
  /** Realisations of the outcome needed before a body may propose a rule. */
  PROPOSE_MIN_REALISATIONS: 4,
  /** A body proposes at most with this probability per cadence, drawn from its id. */
  PROPOSE_CHANCE: 0.18,
  /**
   * Wind (m/s) above which a heap raised for warmth is worth the day of labour it
   * takes. Below it the air is still enough that a body standing in the open loses
   * little to it, and the idea a cold body reaches — raise earth as a lee — would
   * cost more than it saves. It is the air the windbreak breaks, so it belongs to
   * the proposal, not to the body: the same heap still stands and shelters when
   * the air later moves faster.
   */
  SHELTER_RAISE_WIND_MPS: 2,
  /** The running mean of an outcome keeps at most this many realisations. */
  BASELINE_TAU: 40,
  /** Realisations of the outcome that make a trial decidable. */
  TRIAL_REALISATIONS: 6,
  /**
   * Realisations of its own outcome a record keeps as its trail (`Concept.evidence`).
   *
   * The trail is the constitution's `evidence[]`: what a record's firings actually
   * gave, so a mind's knowledge has a measured history and not only a counter. It
   * is a **cache of a measurement, not a log** — adoption is decided by
   * `adoption.realisations/wins/losses` and by the open windows in `effects`, and
   * the inhabitant sheet reads the latest realisations, never an older one. So the
   * trail is kept to the window its readers can see, and this number is that
   * window: one number, read by the settlement that appends and by the view that
   * exposes, so the two cannot drift.
   *
   * It is a parameter and not a literal because the cost is not a detail. Measured
   * on the deployed world (session 144, 11 512 kB of state, 4 323 records): the
   * trail held 24 realisations per record — **85 682 entries, 6 170 kB, 53.6 % of
   * the whole state** — of which everything past the sixth was written to every
   * save and every snapshot for no reader at all. At six, the same world is
   * **6 995 kB (−39.2 %)** and the sheet shows exactly what it showed before.
   */
  EVIDENCE_KEEP: 6,
  /** Win ratios at which a rule is adopted or rejected. */
  ADOPT_WIN_FRACTION: 0.6,
  REJECT_WIN_FRACTION: 0.4,
  /** A technique nobody has used for this long is forgotten (simulated days). */
  FORGET_DAYS: 60,
  /** A rejected rule is kept this long, so the Codex can show the refusal. */
  REJECT_KEEP_DAYS: 10,
  /** A concept label the world (or a model) wrote is kept at most this long. */
  LABEL_MAX: 32,
  /*
   * The property bag of a concept: what a mind says *about* an idea, beside the
   * rule that makes it executable. These are bounds of one description, and a
   * bag past them is refused with a reason (`too-many-props`, `prop-key`,
   * `prop-key-length`, `prop-value-length`, `prop-type`, `duplicate-prop`) —
   * never trimmed. A trimmed record would be a record the world never said.
   */
  /** Properties one concept may carry: a bag past this is a table, not a record. */
  PROPS_MAX: 16,
  /** Characters of one property's key. */
  PROP_KEY_MAX: 32,
  /** Characters of one property's text value. */
  PROP_VALUE_MAX: 48,
  /*
   * The outer size of a claim, before any of it is interpreted. A claim states a
   * few things about one action; a longer list is not a decision but a formula.
   * These are the numbers of the schema gate (`reason: 'schema'`), and they are
   * parameters here because a limit written twice drifts.
   */
  CLAIM_EFFECTS_MAX: 3,
  CLAIM_COSTS_MAX: 3,
  CLAIM_PARENTS_MAX: 4,
  CLAIM_PARENT_ID_MAX: 80,
  /*
   * Transmission (S3): how a record moves from one mind to another. These are
   * physical and cognitive quantities, never cultural ones: how far a lesson
   * carries, how much trust makes a body show what it knows, how often a
   * record survives the copy, and how much of its numbers survives with it.
   */
  /** How often two bodies may learn from each other (simulated minutes). */
  TRANSMIT_CHECK_MINUTES: 60,
  /** A body shows what it knows only to somebody within this many tiles. */
  TEACH_REACH_TILES: 2.5,
  /** Trust toward the learner below which a body does not show what it knows. */
  TEACH_TRUST_MIN: 0.2,
  /** Chance that a willing teacher and an attentive learner make the copy. */
  TEACH_CHANCE: 0.35,
  /** Chance that merely watching somebody use a record is enough to copy it. */
  IMITATE_CHANCE: 0.12,
  /** How long after a use the doing is still visible to an observer (minutes). */
  IMITATE_WINDOW_MINUTES: 240,
  /** A record must have been realised this many times before it can be shown. */
  TRANSMIT_MIN_REALISATIONS: 1,
  /** Largest relative distortion of a modifier's factor in one copy. */
  TRANSMIT_FACTOR_DRIFT: 0.12,
  /** Chance that one threshold of the condition moves by its own resolution. */
  TRANSMIT_THRESHOLD_DRIFT: 0.25,
  /*
   * The lexicon (S3): what happens to a word when it is said to somebody. A name
   * is not a property of an idea, it is a possession of a mind; these are the
   * physical chances of hearing it, hearing it wrong, and keeping it.
   */
  /** Chance that a name said by a teacher reaches the learner at all. */
  WORD_KEPT: 0.9,
  /** Chance that a name that was heard comes out one sound different. */
  WORD_DRIFT_CHANCE: 0.25,
} as const;

/**
 * Raising matter (unit 3 of the real-world programme): the construction
 * capability.
 *
 * A structure is not a thing the code knows the name of — it is a **mass of
 * matter a body has lifted off the ground and piled up**, standing on a
 * footprint, with the height its own mass and the ground's own substance give it.
 * The rule that orders it is an invented `create` effect (`ontology.ts`); these
 * are the physical limits of the act: how much matter can be moved, how deep a
 * pair of hands scratches, how far the windbreak of a pile reaches, and how many
 * minutes of one body's labour a kilogram costs.
 *
 * Nothing here names a hut, a wall or a house. A hut is a shape the world may
 * one day give this pile of earth; the pile is the capability.
 */
export const STRUCTURE = {
  /** Matter a heap may hold: below this it is a bucket of earth, above it a hill. */
  MATTER_MIN_KG: 400,
  /**
   * The most one body can raise. It is not a taste: it is
   * `KG_PER_MINUTE × MAX_WORK_MINUTES`, the earth one pair of hands moves in a
   * day of labour, and a rule that asks for more is asking for more hands.
   */
  MATTER_MAX_KG: 9_600,
  /** Footprint side, in tiles: a 4 m heap … a 12 m mound. */
  SPAN_MIN_TILES: 1,
  SPAN_MAX_TILES: 3,
  /** How deep a body scratches the ground for the matter it raises (m). */
  TAKE_DEPTH_M: 0.3,
  /**
   * How far past the footprint a body gathers the earth it heaps (tiles). A heap
   * cannot be raised out of the ground it stands on alone — taken from under
   * itself it would be a slab no taller than the depth it was scratched from.
   */
  GATHER_REACH_TILES: 2,
  /** The steepest a heap of loose earth stands (degrees, from the horizontal). */
  ANGLE_OF_REPOSE_DEG: 35,
  /** Height at which a raised mass gives a full windbreak (m). */
  FULL_SHELTER_M: 2.2,
  /** A raised mass is never taller than this (m). */
  MAX_HEIGHT_M: 3.5,
  /** The shelter of a raised mass reaches this far past its footprint (tiles). */
  REACH_TILES: 2,
  /**
   * The cell a heap is filed under for a look-up, in tiles.
   *
   * A bucket, not a rule of the world: a body's every sense asks what the heaps
   * around it break of the wind, and with the heaps standing in one list that
   * question cost the whole band one read of every heap the world had ever
   * raised — a band that builds got slower every day it lived (measured, session
   * 127: seed 1234, 1000 days, was still running after 80 minutes while the same
   * run with nothing raised took 10). Eight tiles is more than twice the reach
   * (`REACH_TILES` 2 plus half the widest footprint), so a heap is filed in one
   * cell, or two when it straddles a boundary, and the answer is unchanged.
   */
  INDEX_CELL_TILES: 8,
  /** Matter one pair of hands moves in a minute of work (kg): a basket an hour. */
  KG_PER_MINUTE: 20,
  /** Work a heap costs one body, in minutes: a floor and a ceiling. */
  MIN_WORK_MINUTES: 20,
  MAX_WORK_MINUTES: 480,
  /** Ground steeper than this cannot hold a raised mass: it is a face, not a floor. */
  MAX_SLOPE: 0.35,
  /** How far a body looks for ground to raise matter on (tiles). */
  SITE_RADIUS_TILES: 8,
  /** Load booked on the body per minute of building, in tiles walked. */
  WORK_LOAD_TILES: 0.5,
  /**
   * How long a raised heap is on trial, in simulated days: the window in which
   * the warmth it returns is measured against the fuel its own hours cost.
   *
   * A heap is a lee, and a lee is felt at night and in the wind. Three days is
   * the shortest window that holds at least one cold night and one moving day in
   * the spawn's own weather, so the verdict is about what the heap is for and
   * not about the afternoon it was raised in. It is a measurement window, never
   * a life of the heap: the heap stands, and the record is what is judged.
   */
  LEE_TRIAL_DAYS: 3,
  /** The same window in simulated minutes, which is what the body layer reads. */
  LEE_TRIAL_MINUTES: 3 * 1440,
  /**
   * How long a heap is assumed to stand, in simulated days: the life its labour
   * is paid off over.
   *
   * A heap is a **capital good**: a day of labour spent once, returning warmth
   * every hour it stands. Nothing in this model wears it away — no rain erodes a
   * mound, no hand moves it — so its life is not a measurement the world has, and
   * it must be declared. A season is the assumption: a mound of earth a metre and
   * a half high, open to the weather of a whole year, is not what a family keeps
   * for a generation, and it is not gone by the next morning either.
   *
   * **Why this number exists at all (session 148).** The trial used to compare
   * the heap's warmth *inside its window* against its whole labour, which asks a
   * capital good to repay itself in three days — and the world then rejected
   * techniques that really paid. Measured on seed 1234 over 150 days: of **36**
   * trials closed, **5** were judged worth the hours; read again when the run
   * ended, **19 of the same 36** (52.8 %) had by then returned more warmth than
   * their hours cost (median 206 kcal booked at the verdict, 886 kcal by the end,
   * against 703 kcal of labour). The verdict was wrong about the heap, and the
   * band abandoned a technique that worked.
   *
   * It is a parameter and not a law of the world: when erosion lands, the life is
   * whatever the erosion model gives, and this constant must go.
   */
  LIFE_DAYS: 120,
  /**
   * The shortest window a heap's rate of return may be read over, in days.
   *
   * A new raising settles the trial it displaces (`settleRaisingTrial`,
   * `dueOnly = false`), so a body that raises twice in a day would otherwise
   * judge the first heap on a few minutes of lee and call the rate whatever the
   * arithmetic said. A day is one night — the hour a lee is worth anything — and
   * below it the divisor stays at a day, which *lowers* the rate it reads: the
   * verdict is never made generous by measuring less.
   */
  MIN_WINDOW_DAYS: 1,
  /**
   * How many times its own labour a heap must give back in warmth, over its life,
   * to be worth the hours.
   *
   * The two sides are both energy: `Structure.savedKcal` is the dry heat loss a
   * body standing in the lee did not suffer (`DRY_LOSS_W_PER_K` integrated over
   * the minutes), and the cost is the metabolic energy of lifting the earth
   * (`ACTIVITY.work − idle` over the work minutes). One means a heap that gives
   * back, over its life, less heat than it cost in food is judged not worth
   * raising — and the rule that ordered it is what is measured, never the body.
   */
  LEE_WORTH_RATIO: 1,
} as const;

/**
 * A decision taken together (S4).
 *
 * These are the physical quantities of people acting as a group: how far apart
 * they can stand and still be one group, how many of them make a group, how
 * often the world looks for one, and how long an agreement binds those who hold
 * it. Nothing here names an institution, a role or a procedure — those are the
 * world's to invent, and it will do it out of the same body layer.
 */
export const COLLECTIVE = {
  /** Bodies must stand within this many tiles of each other to decide together. */
  REACH_TILES: 6,
  /** A group smaller than this is a person, not a group. */
  MIN_MEMBERS: 3,
  /** How often the world looks for a group that must decide (simulated minutes). */
  CADENCE_MINUTES: 120,
  /** How long an agreement binds those who took it (simulated minutes). */
  INTENT_MINUTES: 30,
  /**
   * How close a body must stand to the people acting on a decision to fall in
   * with them (tiles). A decision is a thing done, not a thing said: it travels
   * to whoever can see where the others are going, which is a few steps away
   * and not the whole band.
   */
  CARRY_REACH_TILES: 4,
  /**
   * How many hands a decision may pass through before it is somebody's story
   * and not the group's order. A decision taken by three people and repeated by
   * a witness of a witness is still the same place; a fourth hand is a rumour.
   */
  CARRY_HOPS: 2,
  /**
   * Members described in full in the question a model is asked. A context
   * budget of one request, never a limit on who takes part: the decision binds
   * every member, and the observation says how many were left out.
   */
  QUESTION_MEMBERS: 8,
  /**
   * How far past the failing threshold a body's need must be before the group
   * it is in is worth asking: one resolution step of that fact. Below this the
   * body is merely wanting, and a group of people merely wanting is not news.
   */
  TRIGGER_DEPTH: 1,
} as const;

/**
 * A practice: what a body remembers of a decision it took part in (S4).
 *
 * A decision binds for `COLLECTIVE.INTENT_MINUTES` and then it is over. A body
 * that has taken part in the same agreement three times does not need a fourth
 * one to know where its people go, and these are the three quantities that say
 * how that memory is made, how far it reaches and how long it lives. None of
 * them is a limit on how many practices a world may have: a practice is one
 * entry per need and per verb (six needs, three verbs in practice), and a world
 * of ten thousand bodies holds as many as its people have lived.
 */
export const NORM = {
  /**
   * How many agreements about the same need, performed with the same verb, make
   * a place *where we go* instead of a place where we happened to be. Two is a
   * coincidence and four is a season; three is the smallest number that cannot
   * be one bad afternoon.
   */
  REPEATS: 3,
  /**
   * How far from the place it names a body will still go there for a practice
   * (tiles). A band that has moved a hundred metres keeps its bank; a band that
   * has moved across the valley looks for water where it now lives, and the
   * practice fades from disuse rather than dragging people back.
   */
  REACH_TILES: 12,
  /**
   * How long a practice no longer taken part in is remembered, in simulated
   * days. It is the same kind of clock that fades a bond (`BOND_TAU_DAYS`) and
   * forgets a rule: what is remembered is what keeps being done.
   */
  FORGET_DAYS: 30,
  /**
   * How close to the place a body must stand, and be doing the verb, to count
   * as *keeping* its practice right now (tiles). Two bodies that keep the same
   * practice from two tiles apart are at the same bank, not in two different
   * lives; beyond this they are merely both thirsty in the same valley.
   */
  SHARE_TILES: 2,
  /**
   * The interval at which an expectation is read (simulated minutes). Practices
   * are memories that move with the feet; reading them every hour is enough to
   * see a band keep a place together, and it keeps the pass off the per-step
   * path of a large world.
   */
  EXPECT_MINUTES: 60,
  /**
   * Trust credited to a bond when two people who hold the same practice are at
   * the same place for the same need in the same hour. It saturates, so a
   * lifetime of sleeping in the same lee cannot turn into an unbounded number:
   * keeping each other company is familiarity, not devotion.
   */
  TOGETHER_TRUST: 0.02,
  /**
   * Trust removed when a body that shares the practice is expected at the place
   * — it needs the same thing, it is within reach, and a way exists — and does
   * not come. It is a *felt* let-down, never a punishment applied by the world:
   * nothing is taken from the body that stayed away.
   */
  MISS_TRUST: 0.06,
  /** Resentment added by the same let-down. */
  MISS_RESENT: 0.04,
  /**
   * How long before the same pair can be marked as let down again (simulated
   * minutes). Without it, an hour of thirst beside a sleeper would be a
   * hundred found faults; a day is one wrong, remembered.
   */
  LETDOWN_REFIRE_MINUTES: 1440,
} as const;

/**
 * A leader: the body a group follows when nobody has convened it (S4).
 *
 * A decision taken together has one form with no language — what most of the
 * group's own bodies were about to do (`collective.ts`). This is the other form,
 * and the body layer grows it on its own: a body that others *fall in with*
 * heading somewhere for a need they share (`carry.ts`) earns **standing**, and a
 * body whose standing is high enough is presumed when its group convenes next —
 * the group walks where that body was already going. Nothing is named and
 * nothing is written down: standing is the set of *distinct people* who took
 * that body's lead within the last month — a person counts once however often
 * they follow, because a leader everybody follows is nobody. A follower stops
 * counting `FORGET_DAYS` after the last time it fell in, exactly like a practice.
 * These are the two numbers that say how many people make a lead and how long a
 * follower counts; neither caps how many leaders a world may have (a body is a
 * leader only while people are following it, and any number of bodies may be
 * followed).
 */
export const LEADER = {
  /**
   * How many **distinct people** must fall in with one body's orders before its
   * own answer can stand for the group. One person is a coincidence, three
   * different people is the band's own answer — the same reasoning as
   * `NORM.REPEATS`, and the same floor: a body nobody has followed does not lead
   * a group that would otherwise decide by majority. The number was re-measured
   * when standing became a headcount of followers rather than a tally of events
   * (session 112): it is a threshold of people, not of occurrences.
   */
  MIN_FOLLOWS: 3,
  /**
   * How long a follower keeps counting after it last fell in, in simulated days.
   * It is the practice's own clock (`NORM.FORGET_DAYS`): a person who has not
   * taken this body's lead for a month is no longer following it, and a body
   * nobody follows any more is nobody's lead. Each follower expires on its own
   * clock, so a lead renewed by one person yesterday is not carried by somebody
   * who stopped following a month ago.
   */
  FORGET_DAYS: 30,
  /** The same window in simulated minutes, read by `lead.ts`. */
  FORGET_MINUTES: 30 * 1440,
} as const;

/**
 * The camp: the place a band holds (S6).
 *
 * A camp is not a settlement and not a building — it is the ground a group of
 * people keeps its life on, and it exists only as long as somebody holds it.
 * The record is one place with a lifetime: taken at a minute, left at a minute.
 *
 * Two things made this hard before (session 51, 2026-11-16): a home that belongs
 * to a *body* disperses the band, and a band that travels pays for the ground it
 * walks over. The first is answered here — the home belongs to the place, and
 * every holder of the place shares it, so the band moves as one because there is
 * one anchor, not because a script says so. The second was answered by the
 * terrain cache (session 53): a tile that was computed once is free to walk over.
 *
 * The numbers below are geometry and patience, never a capacity model: what a
 * ground can feed is *measured* on the ground itself (the food standing on it)
 * and what the band needs is *measured* on the bodies (their own reserve), which
 * is why nothing here says how many people a place holds.
 */
export const CAMP = {
  /**
   * The ground a place is: the disc the band's leash lets it reach
   * (`BODY.HOME_RADIUS_TILES`), not a circle drawn on the map. A place is the
   * area its people can walk to and come back from in a day, and the chest of
   * facts is the same one for both, so the two can never disagree.
   */
  GROUND_RADIUS_TILES: 20,
  /**
   * How far out the next place is looked for, nearest ring first: a band walks
   * to the closest ground that feeds it, and only looks further if there is
   * none. The last ring is the edge of what a band can reach in a season.
   */
  SEARCH_RINGS_TILES: [26, 34, 44, 58, 76, 100] as readonly number[],
  /** Bearings tried on every ring: 16 is every 22.5°, the same in every world. */
  SEARCH_BEARINGS: 16,
  /**
   * Tiles between two samples of a candidate ground (5 × 5 = 25 samples a
   * site). The ground is a field, not a grid: 8 tiles is finer than the scale
   * on which forage changes.
   */
  SAMPLE_STEP_TILES: 8,
  /**
   * When the ground is *spent*: the share of the standing forage the band has
   * already picked out of it. This is a measure of the eating, not of the biome:
   * a thin savanna ground nobody has touched is a hard place, not a spent one,
   * and a rich forest eaten down to half is spent whatever it grows.
   *
   * It regrows (`FLORA.REGROWTH_DAYS`), which is what makes a strain a season
   * and not a verdict: a band that stays within what its ground regrows never
   * reaches this share and never has a reason to break camp.
   */
  SPENT_PICKED: 0.55,
  /**
   * A ground is *fresh* when at most this share of it has been picked: it is
   * what a band is looking for when it sets out, so a place the last band ate
   * down to `SPENT_PICKED` is not a place the next one takes.
   */
  FRESH_PICKED: 0.25,
  /** Fresh water must be within this many tiles of a place, or nobody lives there. */
  WATER_REACH_TILES: 12,
  /**
   * A body counts as hungry below this fraction of its energy reserve: the same
   * threshold the body layer uses to feel hungry (`BODY.HUNGER_BELOW`), so a
   * hungry body and a hungry band are one fact and not two.
   *
   * It was written as a literal `0.3` (session 89) while `BODY.HUNGER_BELOW` is
   * `0.45`: a second, lower line nobody in the body layer used. Measured on
   * 1 095 simulated days, gateway off, seed 1234 (session 161, run 50190734719):
   * the place never strained once and nobody was ever sent out, although people
   * were below `HUNGER_BELOW` — the camp was reading a different line than the
   * people it holds. One threshold now, read from the same constant.
   */
  HUNGRY_RESERVE: BODY.HUNGER_BELOW,
  /**
   * The place is failing when this share of its holders are hungry: one person
   * with an empty belly is not a reason to move a camp, a quarter of the band is.
   */
  HUNGRY_SHARE: 0.25,
  /**
   * A strain must hold for this long before the band acts on it (12 h): a bad
   * afternoon is not a reason to move a camp, a bad day is.
   */
  PATIENCE_MINUTES: 720,
  /**
   * A *spent ground* is slower than hunger (3 days). Hunger is an emergency; a
   * ground one has to walk all day to eat from is a season turning, and a band
   * does not break camp because the afternoon was thin. The measurement of a
   * 20-day run (2026-11-22) put a fed band at 209 tiles walked a body a day with
   * the ground around it at 0.51 of what it held — the ground was going, not
   * gone, which is exactly the state this clock describes.
   */
  SPENT_PATIENCE_MINUTES: 4320,
  /**
   * A *worn ground* is slower still than a spent one (3 days): the ground still
   * feeds the band — nobody is hungry and nothing is picked out to `SPENT_PICKED`
   * — but more of it has been taken than `FRESH_PICKED`, so it is no longer the
   * fresh place a band would choose. After this patience the grown bodies with
   * no small child in care set out for a fresh ground and keep the same people:
   * the ones who carry a child keep the worn one, so one people comes to hold
   * two grounds without parting. This is a floor on a founding, never on the
   * state, and it reuses `FRESH_PICKED` as the line of wear.
   */
  THIN_PATIENCE_MINUTES: 4320,
  /**
   * How long a place must feed its band again before a strain is over (1 day).
   *
   * The patience clock is only a reason to move if the shortage is one shortage
   * and not a nightly dip: hunger in this world comes and goes with the day's
   * reserve, and clearing `strainedSince` on the first calm hourly look made a
   * strain "one unbroken failing hour" — measured on 400 simulated days, gateway
   * off, seeds 1234 and 7 (session 161, run 50195991734): 28 and 59 failing
   * spells, the longest 5.93 h and 8.93 h, never the 12 h of patience, although
   * the spells bridged over a day apart run 22–29 h. A strain ends only after a
   * whole day of feeding the band; if hunger returns the next night it is the
   * same shortage and the clock keeps running. This is a hysteresis on an
   * existing signal, not a second rule: the failing test is unchanged.
   */
  EASE_MINUTES: 1440,
  /**
   * How often the place is looked at (1 h). The strain is a duration of days, so
   * an hour is fine resolution; sampling the ground every tick would spend the
   * tick's budget on an answer that cannot have changed. The last look is
   * `Camp.regardedAt` in the state, not a modulo of the tick: the band's clock
   * advances in fractions of a minute, and an `% 60` test on it never comes out
   * even (measured, 2026-11-22: the place was never regarded at all).
   */
  REGARD_MINUTES: 60,
  /**
   * A place is reconsidered at most this often (6 h). Looking for a place costs
   * a walk over the ground, and a band that has just set out is not asked again
   * while it is on the way.
   */
  RECONSIDER_MINUTES: 360,
  /** How long a body has to reach the place it was sent to before giving up (3 d). */
  FOUNDING_LIMIT_MINUTES: 4320,
  /** How close to the site counts as arrival, in tiles. */
  ARRIVE_TILES: 1.5,
  /**
   * How much better the next ground must be to be worth leaving this one: one
   * sample of the field, so that a band does not walk for a rounding error.
   */
  BETTER_MARGIN: 0.05,
  /**
   * How many people it takes to make a new place (S6, session 119).
   *
   * A place whose ground is failing on *hunger* sends only the mouths it is
   * failing — the hungry holders, the body that walked the errand and the
   * children of those who go — and the rest keep the old ground, so the world
   * comes to hold more than one place. A handful is not a band: when fewer than
   * this many people would go, the place moves whole, exactly as it did before.
   * This is a floor on a *founding*, never on the state: no place is closed,
   * nobody is dropped, and a world with three places holds all three.
   */
  SPLIT_MIN_HOLDERS: 4,
} as const;

/**
 * The settlement: what a held place took of the country when it was founded
 * (S6, issue #10).
 *
 * A camp is geography plus people; a settlement adds the **measured site** the
 * founders read before they walked there and the **footprint** of ground the
 * place actually occupies, tile by tile, with its elevation level. Nothing here
 * is a preference table and nothing here names a kind of dwelling: the site is
 * the same quantities weather, hydrology and flora already compute (food,
 * walkable ground, fuel, shelter, picked share, water, a ford, the wind), read
 * on a disc around the candidate point; the footprint is the dry walkable tiles
 * within reach of the centre, each carrying the level the terrain gives it.
 *
 * The numbers are geometry (how wide a survey and a footprint are), never a
 * judgement of what a good place is: the recording says what was measured and
 * the chronicle says why the band went.
 */
export const SETTLE = {
  /**
   * Radius of the disc a site is surveyed on, in tiles: the ground a band can
   * know without walking further than it walks in a day.
   */
  SITE_RADIUS_TILES: 12,
  /**
   * Tiles between two survey samples. Smaller than the camp's sampling step
   * because the survey is what the founding records, and a coarse step would
   * miss a river or a grove that sits between samples.
   */
  SITE_STEP_TILES: 4,
  /**
   * Radius of the ground the settlement occupies, in tiles: the footprint's
   * tiles are those the place can actually stand on (dry and walkable), each
   * with its own elevation level, so the isometric map can draw the settlement
   * on the terrain it sits on.
   */
  FOOTPRINT_RADIUS_TILES: 6,
} as const;

/**
 * The claim: the ground a held place answers for (S6, issue #12).
 *
 * A claim is the first relation between two places that is not a migration: the
 * disc a camp feeds from, written as a record so a take on it can be attributed
 * to the place that took. It is not territory, not a border and not a law — it
 * is the same radius the camp's own leash gives (`CAMP.GROUND_RADIUS_TILES`),
 * and the record says only who holds it, where its centre is and since when.
 * Nothing forbids entry: the claim is a fact the world compares another take
 * against, and what the world does about it is `PRESS`.
 *
 * The overlap of two claims is measured on the tiles themselves — every integer
 * tile inside both discs — because a sampled grid can read a thin lens as empty
 * (session 163). There is no stride parameter to get wrong.
 */
export const CLAIM = {
  /** Radius of the ground a place answers for, in tiles. */
  RADIUS_TILES: CAMP.GROUND_RADIUS_TILES,
} as const;

/**
 * What grows on the ground, and what taking it costs the ground (S0/S4).
 *
 * The biosphere is a **flow, not a pool**: `groundFood` says how much a tile can
 * hold, and every gathering act takes a share of what is standing there, which
 * then grows back. Without this a meadow is a bottomless bowl — measured
 * 2026-11-16 on the shipped band: eighteen people spent ten days at 0.975 of
 * their glycogen capacity and at the ceiling of their fat reserve, walking 131
 * tiles a day between them, and never had a reason to move. Scarcity is not
 * authored here; it is what taking something away means.
 */
export const FLORA = {
  /**
   * The share of what stands on a tile that one gathering act takes. A person
   * strips a patch rather than mowing it: two or three passes leave it bare and
   * the next meal is a walk away.
   */
  TAKE_SHARE: 0.35,
  /**
   * Days for picked ground to grow back to what its biome can hold. It is the
   * time constant of the flora the biome already models, and it is what makes a
   * band roam instead of standing still: the range a band needs is its daily
   * appetite times this number of days.
   *
   * Tuned on the measured world, not by taste (`npx tsx
   * scripts/measure-ground.ts --days 10 --seeds 1234,7 --regrow N`, the same
   * harness that reads `--take 0` as the world before this unit). Every row is
   * the same world with one number moved; walking is the range across the seeds
   * tried, `forages` and `roam` are seed 1234, and the deaths are seeds
   * 1234 / 13 / 7 over thirty simulated days:
   *
   *   regrow  tiles/body/day   forages   roam   dead after 30 days (3 seeds)
   *   0       131–144          5 791    9.6    0 / 0 / 0
   *   3       180–193          5 152    10.3   —
   *   6       200–214          4 970    10.4   0 / 0 / 0
   *   12      166–253          4 844    10.9   4 / 1 / 0  (hypothermia)
   *   20      177–286          4 703    13.2   7 / 1 / 0  (hypothermia)
   *
   * The curve is monotone in one direction and saturates: a longer regrowth
   * buys more walking, more ground stripped and fewer meals per walk, and past
   * about a fortnight it starts to cost lives — not of hunger but of exposure,
   * because a band that must walk twice as far meets the cold fronts away from
   * its windbreak. This world has no shelter, no clothing and no fire yet (S1–S2),
   * so the shipped value is the one that keeps the first month survivable on
   * every seed tried while the ground still visibly thins (mean loss under the
   * band 0.53 of what the biome can hold). When a body can pay for its exposure,
   * raising this number is the knob that makes the world scarce — one number, no
   * new mechanism.
   */
  REGROWTH_DAYS: 6,
} as const;

/**
 * The grievance and the press: how a take on ground two places both claim
 * becomes a relation between two places (S6, issue #12).
 *
 * Two places whose claims overlap are a relation with a measured cause. Shared
 * ground is what the relation is about: a press is a meal a body takes on a
 * tile its own place and another place both claim — ground that only the other
 * place claims is a take outside the taker's place, not an overlap, and opens
 * nothing between the two places (session 163). The injury is a fact of the
 * ground, recorded to the calorie on the pick mark (`PickMark.camp`). A wronged
 * body resents the taker; the place watches the overlap on its own clock; the
 * relation ends when the overlap has been picked out (`exhausted`), or when it
 * stays quiet for a season (`quiet`), or when one of the two places closes
 * (`yielded`). While it lasts, a place sends its own people back to work the
 * overlap (`sendPresser`): never to fight — no body is moved or hurt by this
 * mechanism, only given the gathering errand its own camp would give for food,
 * and what follows is whatever the bodies do themselves. An overlap that ended
 * `exhausted` rests for as long as its flora takes to grow back (`REST_MINUTES`):
 * a take on it still wrongs a witness, but no new grievance opens between the
 * same two places until the rest has passed (session 164). The numbers are
 * cadence and geometry; the world names none of it.
 */
export const PRESS = {
  /** How often a place looks at the overlap it is in a grievance over. */
  REGARD_MINUTES: 60,
  /** How often a place sends somebody to work the overlap while it lasts. */
  SEND_EVERY_MINUTES: 120,
  /** How long the errand to work the overlap lasts. */
  ERRAND_MINUTES: 180,
  /** How long an overlap may go without a take before the grievance ends quietly. */
  QUIET_MINUTES: 7 * WORLD.MINUTES_PER_DAY,
  /**
   * How long a record of wrongs between two peoples may go without a take
   * either way before it closes quiet (session 166).
   *
   * It is a year, while a place-level grievance falls quiet in a week
   * (`QUIET_MINUTES`): a record between two peoples outlives the single
   * overlap that opened it, so it has to survive the seasons between one
   * grievance and the next.
   */
  PEOPLE_QUIET_MINUTES: WORLD.DAYS_PER_YEAR * WORLD.MINUTES_PER_DAY,
  /** Share of the overlap picked out at which the grievance ends exhausted. */
  SPENT_PICKED: CAMP.SPENT_PICKED,
  /**
   * How long after a grievance ends `exhausted` no new one opens between the
   * same two places. It is the flora's own regrowth time (`FLORA.REGROWTH_DAYS`):
   * the ground that was picked out has grown back by the time the rest passes,
   * so a take cannot reopen a fresh grievance on the same spent lens just to
   * close it `exhausted` at the first regard (57 of 67 grievances on seed 7,
   * session 163). Only `exhausted` rests; `quiet` and `yielded` do not.
   */
  REST_MINUTES: FLORA.REGROWTH_DAYS * WORLD.MINUTES_PER_DAY,
  /**
   * The least glycogen fraction a body must have before it is sent to work the
   * overlap: a body that is failing eats where it stands.
   */
  MIN_ENERGY: CAMP.HUNGRY_RESERVE,
  /** Tiles from a take within which the wronged bodies of the other place feel it. */
  WITNESS_TILES: 8,
  /** Resentment raised in a wronged body by a full wrong (0..1). */
  WRONG_RESENTMENT: BODY.BOND_BLOCK_RESENTMENT * 0.5,
  /** Share of trust lost by a wronged body at a full wrong. */
  WRONG_TRUST: 0.05,
} as const;

/**
 * The accord between two peoples (S6, issue #27): how often the world asks
 * whether two peoples that have wronged each other should lay the wrongs down,
 * how much wrong must have accumulated before the reflex lays them down when
 * no model answers, how long a laid-down accord stands, and how long after it
 * ends the same two peoples may be asked again.
 *
 * The numbers are physical: two days and 20 000 kcal a side is roughly what a
 * small band loses in a few days of a live grievance, and a fortnight
 * (`LIFE_MINUTES`) is a season's turn on the ground. They are parameters, not
 * magic constants, and they bound nothing about who may make an accord.
 */
export const ACCORD = {
  /** How often the world looks at the wrongs between two peoples for an accord. */
  CADENCE_MINUTES: 720,
  /** How long the wrongs must have stood before the reflex lays them down. */
  MIN_MINUTES: 2 * WORLD.MINUTES_PER_DAY,
  /** The least kcal each side must have lost before the reflex lays them down. */
  MIN_LOSS_KCAL: 20_000,
  /** How long an accord stands before it closes `kept` (a fortnight). */
  LIFE_MINUTES: 14 * WORLD.MINUTES_PER_DAY,
  /** How long after an accord ends the same two peoples may be asked again (broken). */
  RETRY_MINUTES: 7 * WORLD.MINUTES_PER_DAY,
  /**
   * The longest wait between two questions over the same wrongs that were laid
   * down and broken: a year, the same span after which a record of wrongs
   * itself falls quiet (`PRESS.PEOPLE_QUIET_MINUTES`). Each further broken
   * accord doubles the wait until it reaches this; a kept accord clears it.
   */
  MAX_RETRY_MINUTES: 365 * WORLD.MINUTES_PER_DAY,
  /** Room the answer to the accord question is given, in tokens. */
  ANSWER_TOKENS: 160,
} as const;

/**
 * Cohorts: a population far from the ground the world's own life is centred on
 * is lived at a coarser clock (S7, issue #13).
 *
 * A place is a group of bodies on a ground; the place the world reports as
 * current (`currentCamp`: the held place with the most living holders) is the
 * ground the world's life is centred on. A body whose own place is another
 * ground farther than `WATCH_TILES` from it belongs to a **cohort**: the world
 * keeps every one of its bodies, their ids, their stores, their bonds, their
 * records — nothing is truncated and no identity is dropped, which is the rule
 * for every LOD of this world — and it steps them by `SLICE_MINUTES` instead of
 * `BODY.MAX_STEP_MINUTES` (2). That is granularity, not existence: a distant
 * group decides, eats and walks in coarser slices, so the world can grow a
 * population across a wide ground without the tick paying full price for every
 * person in it. A body that walks back within `WATCH_TILES` of the current
 * place — or a group whose place becomes the current one — is lived at full
 * frequency again from the next slice.
 *
 * `SLICE_MINUTES = 0` turns the cohort clock off: a distant ground is still
 * recorded and served as a cohort (identity kept), and every body is lived at
 * full frequency. That is the default while the coarse step is not yet both
 * faithful and cheaper — see `SLICE_MINUTES`.
 */
export const COHORT = {
  /**
   * Tiles between a held place and the world's current place beyond which its
   * holders are a cohort. 120 is past the last ring a place is looked for on
   * (`CAMP.SEARCH_RINGS_TILES` ends at 100): a ground a band would walk to for
   * a new place — a fresh split 26 to 100 tiles away — is its own neighbourhood
   * and is lived at full frequency; a people further than that has drifted out
   * of it and is a distant population.
   */
  WATCH_TILES: 120,
  /**
   * The slice (simulated minutes) a cohort's bodies are stepped by, against
   * `BODY.MAX_STEP_MINUTES` (2) for the bodies around the current place; `0`
   * leaves every body at full frequency and is the default.
   *
   * **Measured, and still off by default (sessions 187, 188, 189 and 192).**
   * Session 189 made a cohort slice live every minute the way the body layer
   * does — physiology and action in windows of at most `BODY.MAX_STEP_MINUTES`,
   * the air read once per tile the body stands on in the slice, the sun
   * refreshed every window (`stepCohort` / `liveBody` / `actBody` / `airFor` in
   * `packages/world/src/body.ts`) — and measured it with
   * `scripts/measure-cohorts.ts` (`measure-cohorts.yml` run `51128862947` on
   * `58ec57d`, gateway off, 160 simulated days per seed + 20 simulated days per
   * slice arm with the band placed on grounds 240 to 780 tiles apart; the
   * baseline of the same harness on session 188's code is run `51121292371` on
   * `7eec7f7`):
   *
   * - **thermal honesty restored** — a 40-minute slice kept the living core
   *   temperature at 35.9–38.5 °C on seed 1234 and 34.0–38.3 °C on seed 7
   *   against 31.4–41.9 °C before, and ended **18 of 18 alive on seed 7** where
   *   session 188 lost 9 (6 hypothermia, 3 hyperthermia);
   * - **seed 1234** — every arm ends 18 of 18 alive, 0 deaths; cost per
   *   simulated day (the band, 99.7 % of the tick): off 3 859 ms, 10 4 470
   *   (+16 %), **20 2 883 (−25 %)**, **40 2 561 (−34 %)**;
   * - **seed 7** — off ends 18 alive (0 deaths), **10 ends 17 alive (1
   *   dehydration death)** at 12 255 ms/day (+1.5 % against 12 076), **20 ends
   *   16 alive (2 dehydration deaths)** at 8 715 ms/day (−28 %), **40 ends 18
   *   alive (0 deaths)** at 6 367 ms/day (−47 %).
   *
   * **Session 190 added the wake and the once-per-slice decision (D105) and
   * session 192 measured them** (`measure-cohorts.yml` run `51866973263` on
   * `d4acd00`, gateway off, step 4 min, 160 simulated days per seed + 20-day
   * arms; the control arm is the new full-frequency world, whose trajectory the
   * wake rule changed on purpose — its digest is `7d16c29bb4b35652` on seed
   * 1234 and `f14277da6710af66` on seed 7):
   *
   * - **seed 1234** — every arm 18 of 18 alive, 0 deaths; cost off 5 581 ms/day,
   *   10 6 598 (+18 %), 20 5 715 (+2 %), **40 5 295 (−5 %)**;
   * - **seed 7** — off 18 alive, 0 deaths; 10 ends **18 alive** (17 910 ms/day,
   *   +20 %); **20 ends 17 alive (1 dehydration) at 14 993 ms/day (+0.2 %)**;
   *   **40 ends 17 alive (1 starvation) at 13 712 ms/day (−8 %)**; core
   *   temperature stays inside the control's own range on every arm (seed 7
   *   33.0–38.3 °C against 33.5–38.3 off; seed 1234 35.8–38.5 against
   *   36.0–38.5 off).
   *
   * So the coarse step is thermally honest at every slice, and the clock stays
   * **off (0) because the slice does not pay**: the cost is the per-window
   * work. A cohort slice still lives every body-layer window (physiology,
   * action, a perception grid per window), and the slice saves only the
   * per-slice shared passes — on seed 7 at 20 minutes the cohort bodies cost
   * 11 598 ms/day against 14 705 ms/day for the whole band at full frequency,
   * and the few near bodies across the fixture's grounds pay more (3 051
   * ms/day), so the whole tick is flat. With the clock off the distant places
   * are still recorded and served as cohorts and every body is lived at full
   * frequency. Also measured: in the real 160-day trajectories on seeds 1234
   * and 7 no place ever lay past `WATCH_TILES`, so the world opened **0**
   * cohorts on its own.
   */
  SLICE_MINUTES: 0,
  /**
   * The most body-layer windows one cohort slice resolves. A loop guard, never
   * a cap on the world: a cohort slice is lived in windows of at most
   * `BODY.MAX_STEP_MINUTES` (2) — each window the bodies' physiology and then
   * their action — so a slice of 40 minutes is 20 windows and 64 covers any
   * documented slice with room to spare; it stops a malformed state (a slice
   * far beyond any documented clock) from spinning the tick.
   */
  ACTS_MAX: 64,
};

/**
 * Naming: how a world gets the sounds its people call each other and its ideas.
 *
 * Nothing here is a language and nothing here is a name. These are the bounds of
 * one naming act — how many words can be in a name, how long a word can be, how
 * often the world asks, how far a word travels when it is said — plus the
 * cadence of the reflex that speaks when no model answers. The names themselves
 * are produced at runtime by a model, out of the band's own state; the reflex is
 * the equivalent fallback of §"Determinism, LLM, replay", never authored content.
 */
export const NAMING = {
  /**
   * How often the world looks for somebody with no name and asks for one
   * (simulated minutes). Names are the first thing a band needs, so this is the
   * shortest cadence in the engine: a newborn is named in the hour it is born.
   */
  CADENCE_MINUTES: 20,
  /** How often the world asks for a word for an idea nobody has named yet. */
  CONCEPT_CADENCE_MINUTES: 45,
  /**
   * How often the world asks for a word for a settlement nobody has named yet.
   * Slower than an idea: a place keeps its name for as long as it is held, so
   * the world can take its time over it.
   */
  SETTLEMENT_CADENCE_MINUTES: 90,
  /**
   * How often the world asks for a word for a people nobody in it has named
   * yet (simulated minutes). Like a place, a people outlives the question: the
   * same cadence as a settlement, so the world can take its time over it.
   */
  PEOPLE_CADENCE_MINUTES: 90,
  /**
   * How many people are described in one naming question. A context budget of a
   * single request, never a limit on who can be named: the next cadence names
   * the rest, and a world with a band of forty names forty people in five asks.
   */
  QUESTION_PEOPLE: 12,
  /**
   * Room the answer to a naming question is given, in tokens.
   *
   * A naming answer is a *batch*: an id and one to three sounds for every person
   * in the question, in JSON. Measured on this deployment, a reasoning model
   * given the engine's default 700 tokens spent all of them thinking and
   * answered nothing — the band came back named by the reflex while a model was
   * answering. 1200 tokens is the room one batch needs. It is the budget of a
   * *request*, never of the world.
   */
  ANSWER_TOKENS: 1200,
  /** Parts one name may hold: one word, or a name and a family word, or three. */
  PARTS_MIN: 1,
  PARTS_MAX: 3,
  /** Characters of one part of a name. A name is a short sound, not a sentence. */
  PART_MIN: 2,
  PART_MAX: 20,
  /** Characters of the whole name as it is written down by the world. */
  NAME_MAX: 64,
  /**
   * How many of the band's names a naming question is shown, so the new name
   * sounds like the names already in use: a habit is visible in its examples.
   */
  HABIT_EXAMPLES: 12,
  /** Words one idea may be named with, and their length (see `ONTOLOGY.LABEL_MAX`). */
  WORD_MIN: 2,
  WORD_MAX: 24,
  /** Parts one word for an idea may hold ("red water", "cold sleep"). */
  WORD_PARTS_MAX: 3,
  /**
   * How far from the mind that named an idea the word is adopted by the other
   * holders of the same idea, in tiles. A word is heard by the people standing
   * near the one who said it, and nobody else.
   */
  SPREAD_TILES: 14,
  /**
   * The geographic reach of a band's naming habit, in tiles: two groups further
   * apart than this are shown each other's words only as a divergence, never as
   * one vocabulary.
   */
  BAND_TILES: 60,
} as const;

/**
 * The consumers of the biosphere (unit 2 of the real-world programme).
 *
 * Flora was a food chain with one link: nothing ate the grass, nothing ate the
 * grass-eaters, and no ground a band lived on ever walked away from it. These
 * are the *mechanisms* of a fauna, not its content: a species is a physical
 * classification with a climate, moisture and productivity envelope (the same
 * rule as `TreeSpecies` in `biomes.ts`), a herd is a population derived from the
 * seed and the ground it stands on, and every number here is a rate of matter,
 * energy, distance or time. No species is placed by hand, no herd is authored,
 * and nothing here reads a wall clock.
 *
 * The scale is the world's own: a tile is 16 m², one unit of `groundFood` is the
 * plant mass a grazer eats there, and `KCAL_PER_KG_MEAT` is what a body with
 * empty hands gets out of an animal small enough to catch.
 */
export const FAUNA = {
  /**
   * Tiles across one territory cell: the ground one herd lives on. A cell is an
   * area (24 tiles ≈ 96 m a side), never a region of a hand-drawn map; the
   * species is chosen from the climate *at the cell's own centre*, filtered by
   * the species' envelope exactly as a tree is, so a cell on a biome edge holds
   * the mix of the ground it stands on and two neighbouring cells can hold
   * different animals.
   */
  TERRITORY_TILES: 24,
  /** Tiles a herd drifts from its cell centre: the radius of its circuit. */
  CIRCUIT_TILES: 7,
  /** Hours one full circuit takes. Slow enough that the herd seen now is near it. */
  CIRCUIT_HOURS: 9,
  /**
   * Minutes a body's senses and the map keep the herd index they built before
   * asking again. The index is a **cache of a pure function** — an evicted entry
   * costs a computation and changes nothing — and it is refreshed at the pace a
   * herd moves, so the grazing a body reads is the herd's ground within a few
   * minutes of where the map draws it.
   */
  REFRESH_MINUTES: 20,
  /**
   * Tiles across one block of the herd cache the senses read. The cache is a
   * **cache of a pure function** — a block that fell out costs a recomputation
   * and changes nothing — and one block answers every tile question inside it
   * for `REFRESH_MINUTES`, so a body scanning a hundred bearings does not pay a
   * `herdLand` per bearing.
   */
  SENSE_GRID_TILES: 16,
  /** Most blocks the sense cache holds at once (a cache, never a cap on herds). */
  BLOCK_CACHE: 2048,
  /**
   * Share of the ground cover a grazing herd takes from the tile its animals
   * stand on, at a herd of `GRAZE_FULL` animals, and the radius the grazing is
   * felt within. Grazing is read **where the herd stands now**: it is a function
   * of the present, not a history, so a meadow a herd has left is the meadow it
   * is, and a band can never starve for a reason it cannot see (the dated
   * decision in `project_vision.md`, session 123).
   */
  GRAZE_SHARE: 0.42,
  GRAZE_TILES: 1.7,
  GRAZE_FULL: 8,
  /** Most of a tile's ground cover one herd can remove, 0..1. */
  GRAZE_MAX: 0.6,
  /**
   * Share of a herd a take removes when it lands, and the days the herd takes to
   * grow it back. A take is matter: what leaves the herd arrives, to the
   * calorie, in the body that took it.
   */
  TAKE_SHARE: 0.12,
  HERD_REGROWTH_DAYS: 90,
  /**
   * Most a take can remove from one herd, 0..1: no herd with an animal to spare
   * is wiped by one act. A herd of a single animal is taken whole — animals are
   * counted whole — and the mark then says the whole of it is missing.
   */
  TAKE_MAX: 0.6,
  /**
   * Chance per act of gathering that a body with empty hands takes *small* game
   * from a herd within reach. A handful of grass is a meal; a hare is a day's
   * food, so the act is rare — and it only ever works on a catchable species.
   *
   * An act is `BODY.FORAGE_MINUTES` (20) and a hare is ~3 000 kcal, so 0.4 % is
   * an expected ~12 kcal per gathering act: a real second source beside a
   * handful of plants (~400 kcal), never a replacement for it. Measured against
   * the demography of session 122 (the unit that asked for consumers) so the
   * fauna cannot become a dial that keeps a band alive on its own.
   */
  CATCH_CHANCE: 0.004,
  /** Meat actually eaten of an animal's mass: hide, bone and offal are not a meal. */
  MEAT_SHARE: 0.6,
  /** kcal in a kilogram of meat, as a body with empty hands can use it. */
  KCAL_PER_KG_MEAT: 1500,
  /**
   * The meal small game must put on a tile for the ground to be worth working
   * for it, kcal.
   *
   * A hare stands ~3 150 kcal of usable meat at its feet and this floor is a
   * little under a third of that: an animal within about a stride of the body.
   * Past it the ground holds only the trace of a herd at the edge of its reach,
   * and a body on its way to a meadow does not stop for a trace — without the
   * floor the band stopped at picked ground beside a hare, foraged nothing, and
   * the first conception of the reproduction seed moved from day 22 to day 110
   * (measured this session).
   */
  WORTH_HUNT_KCAL: 1000,
  /** Tiles within which a disturbed animal may charge a body. */
  DANGER_RADIUS_TILES: 1.8,
  /** Charges per body-minute, per unit of the animal's danger and per animal. */
  CHARGE_PER_MIN: 0.00002,
  /** Injury a charge lays on the body it reaches, 0..1 of the animal's danger. */
  CHARGE_INJURY: 0.18,
  /** Tiles within which a predator is felt as a threat: fear, before a bite. */
  THREAT_TILES: 14,
  /** Tiles within which a predator's bite lands. */
  BITE_TILES: 1.3,
  /** Minutes between two bites of the same herd on the same body. */
  BITE_MINUTES: 240,
  /** Injury a bite lays on the body, 0..1. */
  BITE_INJURY: 0.22,
  /** Fear per minute a body inside a predator's threat radius carries. */
  FEAR_PER_MIN: 0.015,
  /**
   * Animals of one herd drawn on the map at most. A crowd, not twenty sprites:
   * the *population* is the count every sense and every take reads and it is
   * never truncated — only the drawing is budgeted.
   */
  DRAWN_MAX: 6,
} as const;

/**
 * The material of the ground: what a place is made of, and how far a step
 * carries on it.
 *
 * These are the thresholds of `materialOf` (`material.ts`), and every one of
 * them is a fact about matter, not a difficulty setting: the temperature at
 * which standing water freezes, the depth at which a sea bed stops being sand
 * and becomes silt, the slope at which a surface sheds and shows rock, the
 * water balance of a bog. The names of the nine substances and their colours are
 * in `MATERIALS`; these are the numbers that decide *which* of them a point is.
 *
 * A material that never changed anything would be paint, so the surface a body
 * stands on multiplies the length of its step by its **bearing** (see
 * `MATERIALS`): rock and soil carry a walker as far as the seed's own ground
 * did, sand about a tenth less, a bog a quarter, knee-deep snow nearly a third.
 * That is the whole of the effect on the simulation — one number per substance,
 * read in one place (`stepDistance`) — and it is what makes a causeway across a
 * marsh a thing a person would want, and a basin dug into clay a place that
 * holds water instead of swallowing it.
 */
export const MATERIAL = {
  /** At or below this air temperature standing water is ice. */
  ICE_MAX_C: -2,
  /** At or below this, ground that is not bare rock wears snow. */
  SNOW_MAX_C: 0.5,
  /** A bed shallower than this is sand (worked by the waves); deeper is silt. */
  BED_SAND_DEPTH_M: 6,
  /** A slope this steep (metres per tile) sheds everything and shows rock. */
  ROCK_SLOPE: 2.2,
  /** The fan below it: gravel, or rock where the rock is bare. */
  GRAVEL_SLOPE: 1.1,
  /**
   * How often a rounded outcrop breaks through gentler ground, and the least
   * slope it does it on. Without this the material of a flat place would be a
   * pure lookup of its climate, and two meadows a hundred metres apart could
   * not be one on sand and one on clay.
   */
  OUTCROP: 0.78,
  OUTCROP_SLOPE: 0.6,
  /** Dry enough, and warm enough, to be sand rather than soil. */
  SAND_MAX_MOISTURE: 0.28,
  SAND_MIN_C: 5,
  /** Wet and cold: what a bog accumulates. */
  PEAT_MIN_MOISTURE: 0.72,
  PEAT_MAX_C: 12,
  /**
   * The water balance of the ground water *laid*: silt on a floodplain and clay
   * where it stands and dries. It is deliberately far above an ordinary meadow's
   * (0.45–0.55), because a meadow is not a river bank: at 0.50 the whole of the
   * spawn was silt, every step cost a fifth more than the seed's own pace, and a
   * band that used to reach the water before dark no longer did. Measured, not
   * guessed (session 79: the walk, the fire and the nursing tests all failed).
   */
  CLAY_MIN_MOISTURE: 0.68,
  SILT_MIN_MOISTURE: 0.62,
  /**
   * The worst a surface may carry — a floor, never a substance: the slowest
   * earth in `MATERIALS` is snow at 0.72, and a body that could not walk at all
   * would be meeting a wall, which the walk already knows how to refuse.
   */
  BEARING_FLOOR: 0.6,
} as const;

/** Drawing: pixel height of one elevation terrace at 1x. Single source of truth. */
export const LEVEL_PX = WORLD.LEVEL_PX;

/**
 * Fire: what a flame needs, how fast it runs and what it leaves behind.
 *
 * Nothing here names a weather, a biome or an event: the numbers say how much
 * wind a front rides, how damp the air must be to stop it, how much must grow on
 * the ground ahead for it to cross, how deep the flame front is and how long the
 * ground takes to come back. The air and the ground are read from the same field
 * the rest of the world reads, so a fire behaves like fire and not like a table.
 */
export const FIRE = {
  /** Tiles a minute the head runs at the reference wind and humidity. */
  SPREAD_BASE_TILES_PER_MIN: 1.4,
  /**
   * The ground a spark takes at the moment it is lit, in tiles. A spark is not a
   * front yet: it becomes one only if the air and the ground let it, which is
   * why a fire that cannot spread is still a fire and still burns what it lit.
   */
  SPARK_TILES: 0.5,
  /**
   * How many directions the front is divided into. Each one carries its own
   * radius and reads the ground and the air under its own head, which is what
   * makes a fire follow the land instead of growing as a shape. 24 is 15° of
   * arc: fine enough that a coastline holds a flank, coarse enough that a
   * front costs 24 tile reads a step.
   */
  SECTORS: 24,
  /** How far past the head of a sector its ground is read, in tiles. */
  LOOKAHEAD_TILES: 0.75,
  /**
   * The most ground one call may walk a head over, in tiles. A sector takes its
   * whole step inside one tick, so the ground it crosses has to be read along
   * the way — reading only the far end lets a front step over a lake and reach
   * the dry bank beyond it — and the walk must move at most one tile at a time,
   * or rounding skips a tile wherever the ray passes a corner. The walk is
   * therefore one read per tile, never a stride, and this is the ceiling on how
   * far a single call can take the head: at the fastest live rung (16×) a tick
   * is ~9.6 minutes and a front running at 8 tiles a minute wants ~77 of them,
   * well inside it. A call
   * asking for more than this is a call for more than one tick; the head takes
   * what it can read and the rest waits. At 24 sectors this is at most ~6 100
   * tile reads per fire per call, ~5 µs each on the Pi: a few milliseconds for a
   * fast front on a coarse tick, and a world without fire costs nothing.
   */
  MAX_STEP_TILES: 256,
  /** Wind at which the front runs at its full wind factor, m/s. */
  WIND_REF_MPS: 8,
  /** What a dead calm still does: a fire crawls without wind, it does not stop. */
  WIND_MIN_FACTOR: 0.25,
  /**
   * How much a sector running straight downwind gains over one running across
   * it, at the reference wind: 1 means no preference. A fire runs with its head,
   * and a front with no head is a circle that eats a meadow evenly.
   */
  WIND_ALIGN_GAIN: 1.3,
  /** The floor of the downwind factor: a fire into the wind creeps, it never stops. */
  WIND_ALIGN_MIN: 0.12,
  /**
   * How much steeper ground speeds a flame: the multiplier per metre the ground
   * rises over one tile along the way the flames are going. A fire climbs a
   * slope because the fuel above it is preheated, and it starves going down.
   */
  SLOPE_GAIN_PER_RISE: 1.2,
  /** The floor of the slope factor: downhill a front slows, it does not freeze. */
  SLOPE_MIN: 0.35,
  /** The ceiling of the slope factor: a cliff face does not make an explosion. */
  SLOPE_MAX: 2.2,
  /** Humidity at which a front cannot run at all, share of saturation. */
  HUMIDITY_STOPS: 0.78,
  /** Humidity at which the dry factor is 1, share of saturation. */
  HUMIDITY_REF: 0.32,
  /** Rain from this rate upwards puts a front out, mm/h. */
  RAIN_STOPS_MM_H: 0.4,
  /** Ground held wetter than this by a recent shower does not catch. */
  WET_GROUND_STOPS: 0.75,
  /** How much standing wetness slows a front that is already running. */
  WET_GROUND_CUT: 0.8,
  /**
   * Food the ground ahead must carry for the front to cross it. The number is in
   * the same unit as `groundFood` (biome productivity × soil moisture): grass,
   * scrub and forest pass it; bare rock, sand, ice and open water do not.
   */
  MIN_FUEL: 0.1,
  /** Fuel at which the front runs at its full fuel factor. */
  FUEL_REF: 0.75,
  /** How far behind the head the flame front still burns, in tiles. */
  FRONT_TILES: 2,
  /**
   * Days the ground takes to come back after the front has passed. It is also
   * how long a spent `Fire` stays in the state: while its scar is still visible
   * the record is what draws it, and a record whose scar has regrown is a
   * record of nothing.
   */
  REGROWTH_DAYS: 45,
  /**
   * Radiant load of standing in the front: °C of core per minute.
   *
   * A body does not cook in two minutes. `INJURY_PER_MIN` is what kills a body
   * caught in flames (about seven minutes to a full burn); the core rises in
   * step with it, so a body that crosses the front is scorched and a body that
   * is *held* in it dies of its burns and not of an impossible fever. The old
   * value was 4 °C a minute, which made the flame front a blowtorch that killed
   * a whole band of eighteen in a place it merely stood near.
   */
  HEAT_C_PER_MIN: 0.5,
  /** Burns taken per minute in the front, 0..1 of the body's injury. */
  INJURY_PER_MIN: 0.14,
  /** Fear per minute in the front, 0..1. */
  FEAR_PER_MIN: 0.5,
  /** Tiles a body runs from a front it is standing in. */
  FLY_TILES: 14,
  /**
   * How a body running from a front weighs the ground on the way out, sampled at
   * `ESCAPE_SAMPLES` distances across the run.
   *
   * A body is not carried by its intention: a burnt body on a steep face crawls
   * at a fraction of its walk, and the flank that looked nearest the axis is the
   * one that holds it in the flames. The ways out — the flank it is on, the
   * other flank, the radial out of the fire, back the way it came — are costed
   * in one unit (a metre of climb, a tile of loose earth, a wade, a unit of
   * heat), so a better ground does not alone send a body through flames it has
   * already left behind: the flame is the dominant term by design. Session 79: a
   * body burnt on a rocky knoll at 2.4 m per tile was left crawling at a fifth
   * of its walk until it died of its burns, and the old reflex had no way to
   * know — it kept to the flank the axis pointed at whatever the ground was.
   */
  ESCAPE_SAMPLES: 3,
  /** Rise over a tile, in metres, that an escaping body takes without cost. */
  ESCAPE_SLOPE_M: 0.5,
  /** Cost of one metre of climb over a tile, per sample. */
  ESCAPE_SLOPE_COST: 4,
  /** Cost of a tile of loose earth (`1 − bearing` is the unit), per sample. */
  ESCAPE_GROUND_COST: 2,
  /** Cost of a sample taken in water: a wade is not a run. */
  ESCAPE_WADE_COST: 3,
  /**
   * Cost of a sample taken in flame, per unit of heat. The dominant term by
   * design: it is what keeps a body out of the fire it is leaving, and it makes
   * the surcharges a "cross in front" or "go back through it" rule unnecessary,
   * because the ground itself says which way is burning.
   */
  ESCAPE_FIRE_COST: 12,
  /** How far the smoke of a front is read, in tiles (a fire is seen from afar). */
  SMOKE_TILES: 18,
  /**
   * The burnt area, in tiles, at which the chronicle lists a fire as severe as
   * it can be (severity is a weight of the chronicle, clamped to 1). It is the
   * unit of the *report*, never a limit: a front that has taken more ground than
   * this is reported at 1 and goes on burning.
   */
  SEVERITY_AREA_TILES: 400,
} as const;

/**
 * A request written on the ground: the one way a hand may ask for work.
 *
 * The hand cannot build. Building is an idea the band holds, and the hours are
 * the band's: a request is a **notice in force at a place**, read only by the
 * bodies close enough to walk to it, and it is answered by a body that holds a
 * record of that shape and has nothing more urgent on it. Nothing is assigned,
 * nothing is owed, and a request nobody takes simply lapses — which is why the
 * numbers below bound the *ask* and never the world.
 */
export const ORDER = {
  /**
   * How far from the place asked for a body still hears the request, in tiles
   * (4 m each). A notice is carried by the band, not by the air: farther than
   * this it is not perceived at all, so a hand cannot summon a body across the
   * map for a job.
   */
  SEEK_TILES: 32,
  /** How long a request stands before it lapses, in simulated days. */
  LIFE_DAYS: 10,
  /** The same life in simulated minutes. */
  LIFE_MINUTES: 10 * 1440,
  /**
   * How many requests one world may carry at the same time. A budget of the
   * hand, not of the world: the simulation is limited by none of these and a
   * world nobody touches holds no request at all.
   */
  STANDING_MAX: 3,
  /** Simulated minutes between two requests from the same hand. */
  COOLDOWN_MINUTES: 30,
} as const;

/**
 * What a person from outside the world may do to it — and what it costs.
 *
 * The player is an external presence: they speak to one body and they may hand
 * matter to it. These numbers are **budgets of the player's influence**, never
 * caps on the world: no body is limited by them, no idea is, and nothing about
 * the simulation is truncated. A world with nobody playing is unaffected by
 * every one of them.
 *
 * Everything here is either a limit on one act (how many words fit in a line,
 * how much food one hand can carry) or a limit on how often the same hand may
 * act (a cooldown in simulated minutes, a real-time rate, a daily budget).
 */
export const PLAYER = {
  /** Characters of one spoken line. A longer message is a speech, not a word. */
  SPEAK_MAX_CHARS: 240,
  /**
   * How many of the last exchanges with a body are given back to it as its own
   * memory of being addressed. A mind's conversation memory, not the world's.
   */
  SPEECH_MEMORY: 6,
  /** Simulated minutes before the same body can be addressed again. */
  SPEAK_COOLDOWN_MINUTES: 1,
  /**
   * How many models one question may be asked of when the first answer cannot be
   * used (a line that repeats one this body already said, an answer that leaves
   * the world, an empty line). Two: one second opinion, drawn from a *different*
   * model, and then the body speaks with its own state. A person is waiting, and
   * a person waits for an answer, not for a search.
   */
  SPEAK_MAX_ATTEMPTS: 2,
  /**
   * The token room one line of dialogue is asked for. Measured on this
   * deployment, not guessed: a reasoning model writes its thinking first, and the
   * cheap cloud model at the end of every chain spent 383 completion tokens on a
   * one-sentence answer — at 320 it stopped mid-thought and returned an *empty*
   * line with `finish_reason: length`, which is not an answer and which the chat
   * used to report as "no model answered". A line that does not fit in this room
   * is re-asked with twice as much, but the first request should already fit.
   */
  SPEAK_ANSWER_TOKENS: 700,
  /**
   * How long the game keeps a person waiting for an answer, in milliseconds.
   * This is not a per-model timeout (that is `LLM_TIMEOUT_MS`): it is the whole
   * walk down the chain, and the walk is divided between its groups so that the
   * cheap model at the bottom is always asked. Measured: 5.6 s for that model
   * alone, 1–3 s for a healthy fast provider, 10–20 s for a provider that is
   * merely slow; a question that gives less than this never reaches the end.
   */
  SPEAK_ANSWER_DEADLINE_MS: 45_000,
  /**
   * How much two lines may share before the second is the first said again. The
   * comparison is on the words the two lines have in common, in any order: a
   * body that answers "Ciao, sto bene grazie e tu?" to every sentence it is ever
   * addressed with is not a person, it is a recording, and the world says so
   * instead of showing the recording.
   */
  SPEECH_REPEAT_SHARE: 0.7,
  /**
   * Letters a word needs before it is *what a sentence is about*, for the test
   * that asks whether an answer answers. Five, because the short words of a
   * sentence are its grammar in every language this world has heard (Italian
   * "come", "stai", "bene"; English "what", "your", "does") while the words a
   * question is asked *about* are longer ("acqua", "trovare", "coldest",
   * "night"). It is the threshold of a comparison of words, never of a corpus:
   * there is no dictionary here, and no list of words a person may not say.
   */
  ANSWER_WORD_MIN: 5,
  /**
   * The most a hand can carry in one act. Food is handed over as energy; the
   * body takes what fits in its own stores and the rest is not created.
   */
  GIFT_KCAL_MAX: 1_200,
  GIFT_WATER_L_MAX: 1.5,
  /** The default hand: one meal, one drink. */
  GIFT_KCAL: 600,
  GIFT_WATER_L: 0.8,
  /** Simulated minutes before the same body can be given matter again. */
  GIFT_COOLDOWN_MINUTES: 60,
  /**
   * Kilocalories one world may receive from outside in one simulated day. It is
   * a budget of the god hand — what keeps a world from being a hand-fed zoo —
   * and it is summed from the action journal, not stored as a second state.
   */
  GIFT_BUDGET_KCAL_PER_DAY: 6_000,

  /**
   * The air a hand may push. A perturbation is a real difference of
   * temperature, humidity, precipitation or wind over a disc of ground (or, with
   * no radius, over the planet) for a documented time: these are the ceilings of
   * one act, in each field's own unit, and they are the reason a god cannot boil
   * a world by typing a large number.
   */
  FORCE_TEMP_MAX_K: 12,
  FORCE_HUMIDITY_MAX: 0.45,
  FORCE_PRECIP_MAX_MM_H: 18,
  FORCE_WIND_MAX_MPS: 14,
  /** How far one perturbation reaches, in tiles (4 m each). */
  FORCE_RADIUS_MIN_TILES: 4,
  FORCE_RADIUS_MAX_TILES: 48,
  FORCE_RADIUS_TILES: 12,
  /** Its life, in simulated minutes. */
  FORCE_MINUTES_MIN: 30,
  FORCE_MINUTES_MAX: 720,
  FORCE_MINUTES: 180,
  /**
   * The same field cannot be pushed twice over the same air while the first
   * perturbation is still in force — the air is already being moved there. It is
   * a cooldown measured in simulated time and it ends when the air is left
   * alone, so it costs nothing to a world nobody touches.
   */
  FORCE_OVERLAP_TILES: 16,
  /**
   * How many perturbations one world may carry at the same time. A budget of the
   * hand, not of the world: nothing in the simulation is limited by it and a
   * world with nobody playing holds none.
   */
  FORCE_ACTIVE_MAX: 8,

  /**
   * A storm a hand raises (`front.ts`): one act that gives the air a strength,
   * a radius and a life, and lets the wind of the place decide where it goes.
   * The numbers are the hand's — a world nobody touches raises its own storms
   * and is limited by none of these.
   */
  STORM_STRENGTH_MIN: 0.1,
  STORM_STRENGTH_MAX: 1,
  STORM_STRENGTH: 0.6,
  STORM_RADIUS_TILES: 46,
  STORM_RADIUS_MIN_TILES: 8,
  STORM_RADIUS_MAX_TILES: 120,
  STORM_MINUTES: 480,
  STORM_MINUTES_MIN: 60,
  STORM_MINUTES_MAX: 720,
  /** The most distance a hand may put between itself and a storm it raises. */
  STORM_REACH_TILES: 2_400,

  /**
   * A fall a hand calls down (`fall.ts`). The energy is the act's one number and
   * everything else is derived from it: a crater, the ground it throws, the blast
   * and the ring that can take a spark. The range runs from a pit to a scar a
   * region remembers, which is a catastrophe and not a gesture — the confirmation
   * and the preview exist for that.
   */
  FALL_ENERGY_MIN_T: 100,
  FALL_ENERGY_MAX_T: 500_000,
  FALL_ENERGY_T: 5_000,
  /** The most distance a hand may put between itself and the ground it strikes. */
  FALL_REACH_TILES: 2_400,

  /**
   * A rupture a hand raises (`fault.ts`). The hand chooses only the force and
   * the length of it; the strike is the ground's answer, read from the grain of
   * the relief where it points, exactly as the wind decides where a storm goes.
   * The range runs from a crack a body steps over to a scarp a region walks
   * around — the confirmation and the preview exist for that.
   */
  FAULT_THROW_M: 2.5,
  FAULT_THROW_MIN_M: 0.2,
  FAULT_THROW_MAX_M: 25,
  FAULT_LENGTH_TILES: 60,
  FAULT_LENGTH_MIN_TILES: 8,
  FAULT_LENGTH_MAX_TILES: 400,
  /** The most distance a hand may put between itself and the ground it breaks. */
  FAULT_REACH_TILES: 2_400,

  /**
   * An eruption a hand opens (`eruption.ts`). The hand chooses **how much matter
   * comes up** and nothing else: the cone, the hollow, the apron and where the
   * apron runs are the volume's and the ground's answers. The range runs from an
   * ash hill a walk crosses to a mountain a region lives beside.
   */
  ERUPT_M3: 2_000_000,
  ERUPT_M3_MIN: 200_000,
  ERUPT_M3_MAX: 200_000_000,
  /** The most distance a hand may put between itself and the vent it opens. */
  ERUPT_REACH_TILES: 520,

  /**
   * The ground a hand may move. One act takes matter out of a bowl of ground and
   * lays the same matter down downhill (see `ground.ts`): these are the sizes of
   * that act. They are the hand's numbers, not the world's — a world nobody
   * touches has no moved ground and is limited by none of them — and they are
   * the reason a god cannot carve a canyon in one click.
   */
  SHIFT_RADIUS_MIN_TILES: 4,
  SHIFT_RADIUS_MAX_TILES: 24,
  SHIFT_RADIUS_TILES: 10,

  /**
   * The brush: how the hand says *where* the ground moves.
   *
   * A stroke is the path the hand dragged, and the ground it painted is that
   * path grown by the brush's radius. The radius is the tool's width, the stroke
   * ceiling is how far one gesture may wander from where it began (a stroke
   * across the map would be an act the size of a region, which is a terrain
   * generator and not a hand), and the painted ceiling is how many tiles one act
   * may take — a bound of one *act*, never of the world: a world nobody touches
   * has no strokes at all.
   */
  BRUSH_RADIUS_MIN_TILES: 1,
  BRUSH_RADIUS_MAX_TILES: 12,
  BRUSH_RADIUS_TILES: 3,
  BRUSH_STROKE_MAX_TILES: 512,
  BRUSH_REACH_TILES: 96,
  BRUSH_MAX_TILES: 4_096,
  /**
   * How hard a `smooth` takes the stroke's own relief away, 0..1: one rake does
   * not make a plate, it takes a bite out of the bumps, and a second rake over
   * the same ground goes further. It is a property of the hand's tool, so it
   * lives here and not in the world.
   */
  BRUSH_STRENGTH_MIN: 0.05,
  BRUSH_STRENGTH_MAX: 1,
  BRUSH_STRENGTH: 0.5,
  /**
   * How many tiles a levelling, a filling or a smoothing is measured on when the
   * act reports how much matter it moves. It is the resolution of a *report*
   * (and of the daily budget's arithmetic), never a limit on the act: the act
   * moves the ground of every tile the hand painted.
   */
  BRUSH_VOLUME_SAMPLES: 4_096,
  /** How far the bowl's centre goes down, in metres. */
  SHIFT_DEPTH_MIN_M: 0.5,
  SHIFT_DEPTH_MAX_M: 20,
  SHIFT_DEPTH_M: 4,
  /** How wide the removed matter is spread, in tiles. */
  SHIFT_SPREAD_MIN_TILES: 6,
  SHIFT_SPREAD_MAX_TILES: 48,
  SHIFT_SPREAD_TILES: 16,
  /**
   * Metres cubed one world may move in one simulated day. Summed from the action
   * journal, like the food budget: a budget of the hand, and a world nobody
   * touches spends none of it.
   */
  SHIFT_BUDGET_M3_PER_DAY: 80_000,
  /**
   * The same ground cannot be moved twice within this many simulated minutes:
   * the material of one slide is still settling while the next one starts. It
   * ends by itself, so it costs nothing to a world nobody touches.
   */
  SHIFT_COOLDOWN_MINUTES: 60,
  /** How far from the previous act's rim "the same ground" begins, in tiles. */
  SHIFT_OVERLAP_TILES: 2,

  /**
   * The sizes a hand offers itself, as a starting point and never as a rule.
   *
   * Each is a `(mode, radius, depth, spread)` the sliders can be set to with one
   * press, so a hand that wants a pond does not have to know that a pond is a
   * bowl of four tiles and three metres. They are **sizes of matter**, not
   * kinds of place: the world is not told "here is a lake", it is told "take
   * this ground down this far", and whether water stands in it afterwards is
   * the hydrology's answer (see `basin.ts`). Every one of them is measured
   * against `SHIFT_BUDGET_M3_PER_DAY` in the tests, because a preset that cannot
   * be applied is a button that lies.
   */
  GROUND_PRESETS: [
    { id: 'channel', mode: 'dig', radiusTiles: 1, depthM: 4, spreadTiles: 6 },
    { id: 'pond', mode: 'dig', radiusTiles: 4, depthM: 8, spreadTiles: 8 },
    { id: 'lake', mode: 'dig', radiusTiles: 8, depthM: 5, spreadTiles: 16 },
    { id: 'bay', mode: 'dig', radiusTiles: 12, depthM: 3, spreadTiles: 24 },
    { id: 'mound', mode: 'raise', radiusTiles: 5, depthM: 5, spreadTiles: 10 },
    { id: 'hill', mode: 'raise', radiusTiles: 7, depthM: 6, spreadTiles: 14 },
    { id: 'ridge', mode: 'raise', radiusTiles: 4, depthM: 16, spreadTiles: 8 },
    { id: 'terrace', mode: 'level', radiusTiles: 6, depthM: 0, spreadTiles: 12 },
    { id: 'reclaim', mode: 'fill', radiusTiles: 8, depthM: 0, spreadTiles: 16 },
    { id: 'rake', mode: 'smooth', radiusTiles: 7, depthM: 0, spreadTiles: 12 },
  ] as readonly { id: string; mode: 'dig' | 'raise' | 'level' | 'fill' | 'smooth'; radiusTiles: number; depthM: number; spreadTiles: number }[],

  /**
   * The volumes a hand offers itself for water, in metres cubed.
   *
   * Same idea as `GROUND_PRESETS` and the same reason: a hand that wants a pond
   * should not have to know that a pond is twelve thousand cubic metres. They
   * are **sizes of matter**, not kinds of place — the world is told how much
   * water arrives and the ground decides where it stands.
   */
  WATER_PRESETS: [
    { id: 'spring', verb: 'pour', volumeM3: 800 },
    { id: 'pool', verb: 'pour', volumeM3: 4_000 },
    { id: 'pond', verb: 'pour', volumeM3: 12_000 },
    { id: 'lake', verb: 'pour', volumeM3: 40_000 },
    { id: 'dry', verb: 'drain', volumeM3: 4_000 },
    { id: 'empty', verb: 'drain', volumeM3: 40_000 },
  ] as readonly { id: string; verb: 'pour' | 'drain'; volumeM3: number }[],

  /**
   * How wide a body of water one pour may set down, in tiles.
   *
   * It is the size of the **tool**, not of the world: a hand carries a lake or a
   * pond, not a sea, and a basin wider than this is refused with the rim it
   * would have had. `PLAYER.BRUSH_MAX_TILES` is the same kind of number for the
   * brush, and the simulated state is never truncated by either.
   */
  POUR_MAX_TILES: 2_500,
  /**
   * How far out the hand looks for the shore of the bowl it pours into, in
   * tiles: water leaves over the lowest ground around it, and this is the ring
   * that ground is read on. A shore beyond the ring is under-measured — the
   * body stands lower than it would — which is the safe direction.
   */
  POUR_RIM_TILES: 12,
  /** The smallest and largest body of water one act may move, in metres cubed. */
  WATER_VOLUME_MIN_M3: 100,
  WATER_VOLUME_MAX_M3: 60_000,
  /** The volume a water act starts with, metres cubed. */
  WATER_VOLUME_M3: 12_000,

  /**
   * How many tiles a *report* of the water reads over one act's own ground.
   *
   * The act moves every tile the hand painted; this is only the resolution at
   * which the map tells the hand what the water will do, because the hydrology
   * of a whole basin costs a block (~105 ms measured) and a preview that
   * stuttered would be a preview nobody drags. Above this many tiles the box is
   * read on a stride and the report says so (`BasinReading.sampled`).
   */
  BASIN_SAMPLE_TILES: 4_096,

  /**
   * The fire a hand may light: one place, no size — the front makes its own size
   * out of the air and the ground it crosses, which is the whole point of it
   * being a mechanism. What the hand controls is how often, where and how many
   * at once; the world decides the rest.
   */
  /** Simulated minutes before the same ground may be lit again. */
  FIRE_COOLDOWN_MINUTES: 90,
  /** How far from an earlier fire's ignition "the same ground" begins, in tiles. */
  FIRE_OVERLAP_TILES: 3,
  /** Fires one world may carry at the same time. A hand limit, not a world limit. */
  FIRE_ACTIVE_MAX: 6,
  /** Fires one hand may light in one simulated day, counted from the journal. */
  FIRE_MAX_PER_DAY: 6,

  /**
   * Acts a single account may make per real minute, across every body and every
   * world. A rate, not a quota: the world does not stop when it is reached.
   */
  ACTIONS_PER_MINUTE: 20,
} as const;

/**
 * A body's own policy (S5).
 *
 * This is the mechanism by which an individual changes because of what it lived
 * through: one shared network, the *situation* of each body as its input, and a
 * step of policy gradient taken on the outcomes the bodies actually measured.
 * Nothing here names a behaviour: the numbers are the cadence of the step, the
 * weights of an outcome measured on a store, and the size of the memory a mind
 * trains on. The proof of learning — "demonstrated / not yet demonstrated" — is
 * `PROOF_WINDOW`, `PROOF_MARGIN` and `PROOF_Z`, and it is a *claim about a body*,
 * never a gain handed to the player.
 */
export const POLICY = {
  /** How often the shared policy takes one step of training (simulated minutes). */
  TRAIN_EVERY_MINUTES: 60,
  /** Experiences one step is taken on. */
  BATCH: 32,
  /** Fewer experiences than this in the pool and the step waits: a batch is not one story. */
  MIN_SAMPLES: 4,
  /**
   * Experiences kept for training. This is the *window of a mind*, not the
   * history of the world (that is the chronicle): an experience is a training
   * sample, and the pool is the memory the trainer can draw from.
   */
  POOL: 256,
  /** Learning rate of one step, in weight units (the batch is normalised by its spread). */
  LR: 0.05,
  /** Time constant, in samples, of the per-action gain baseline. */
  BASELINE_TAU: 24,
  /**
   * The share of a body's discretionary decision left to chance.
   *
   * Not a tuning nicety: a softmax policy has a fixed point at a point mass, and
   * as one verb's probability reaches 1 its own gradient `(1 − p)` vanishes — the
   * mind then stops trying the other three *and* stops learning at all. Measured
   * in session 49 on the weights without this floor: after 719 steps a band's
   * training pool held exactly **one** verb for each seed tried, and the mean
   * outcome of its acts had fallen from −0.11 to −0.22 per hour, because the one
   * verb left was not the one that served it. At 0.1 a body keeps 2.5 % on every
   * one of its four quiet verbs, which is enough for the world to go on living
   * all of them and for the gradient to keep its footing.
   */
  EXPLORE: 0.1,
  /** An act whose outcome window is shorter than this is not an outcome (simulated minutes). */
  MIN_WINDOW_MINUTES: 1,
  /*
   * What an outcome is worth: the weights of the fractions of a store a body
   * gained or lost over the window, per simulated hour. They are the *shape* of
   * the gain and they are declared, because a gain that can be maximised
   * without living well would teach a body to do exactly that.
   */
  W_ENERGY: 1.6,
  W_WATER: 1.4,
  W_WARMTH: 1.2,
  W_REST: 0.5,
  W_INJURY: 1,
  /** The price of death in the same units: the end of the possibility of acting. */
  DEATH_PENALTY: 6,
  /*
   * The proof. A body's first `PROOF_WINDOW` outcomes are the "before"; its most
   * recent window is the "after". Learning is demonstrated only when the
   * difference is positive by `PROOF_MARGIN` *and* larger than `PROOF_Z` standard
   * errors of the difference — otherwise the body is declared "not yet
   * demonstrated", which is the honest answer and the one the sheet shows.
   */
  PROOF_WINDOW: 12,
  PROOF_MARGIN: 0.02,
  PROOF_Z: 1.96,
  /** Training steps between two rows of the journal (telemetry, never the state). */
  JOURNAL_STEPS: 24,
  /*
   * What a batch is made of (S5). The constitution says the pipeline that curates,
   * labels and enriches the training batch is driven by the LLM chain, and that
   * when the chain is off or degraded the equivalent labeling computed from the
   * measured outcomes is used and training never blocks. These are the numbers of
   * both halves: the emphasis one experience may carry, and the four things the
   * world's own label reads (what it gave, how new the situation was, how often it
   * has been read, how long ago it was). No number here is a goal, a score or a
   * reward for anybody: they decide what a mind reads, and the gain it learns from
   * is still only what its own body measured.
   */
  /** The least emphasis one experience of a curated batch may carry. */
  CREDIT_MIN: 0.25,
  /**
   * The most emphasis one experience may carry.
   *
   * This is the clamp that keeps one death from shouting down a batch. `gain` is
   * measured in fractions of a store per hour, so the loss of a body is some twenty
   * times a mild hour; session 49 measured what happens uncompressed — the loudest
   * windows of a month replayed every hour while the rest of the pool was never
   * read twice. The step is divided by the *total* emphasis, so the clamp moves
   * learning inside the batch and never makes the step bigger than `LR` says.
   */
  CREDIT_MAX: 2,
  /**
   * Mean feature difference at which a situation counts as entirely new.
   *
   * Every feature is in 0..1, so this is how far, averaged per feature, a situation
   * has to stand from the situations already read to be worth reading for being new
   * rather than for what it gave. At 0.3 a body that has spent its life foraging on
   * a coast reads a night in the trees as new, and another noon on the same beach
   * as not.
   */
  NOVELTY_SCALE: 0.3,
  /** How much of the choice is novelty rather than what the experience gave, 0..1. */
  NOVELTY_WEIGHT: 0.5,
  /**
   * Time constant, in simulated minutes, of how much a past experience still teaches.
   *
   * 4 320 = three simulated days: an experience of last week still counts, at about
   * a third of what it did the hour it happened. Without it a mind would read its
   * oldest life as if it were its newest.
   */
  RECENCY_MINUTES: 4_320,
  /** How often the batch is curated, in simulated minutes (720 = twelve hours). */
  CURATE_EVERY_MINUTES: 720,
  /**
   * How many experiences one question shows a chooser. An LLM-context budget,
   * never a cap on the pool.
   *
   * 16 and not 96: with the situation of each life written out, 96 lives were a
   * 54 000-character question and every model of the live chain failed on it
   * (timeouts, HTTP 400/413, 429 — measured 2026-11-26). 40 lives in the compact
   * form were ~10 700 characters and the fast models still timed out on the
   * answer. 16 lives were ~4 850 characters and were still not answered by the
   * live chain: the walk spent its eight attempts on a 429, an embedding id, a
   * transcription id and a prompt-guard classifier while the last model got
   * 1 500 ms of the clock. 8 lives are ~2 900 characters — a question a small
   * model can read inside one attempt. The model chooses *priority* among what it
   * is shown; it never decides *exposure*, because the step fills the rest of its
   * batch from the world's own label (`trainPolicy`), so a smaller question does
   * not make a smaller step.
   */
  CURATE_CANDIDATES: 8,
  /** A choice older than this is not read: the world it was made about has moved on. */
  CURATE_STALE_MINUTES: 1_440,
  /**
   * How long a silence buys, in simulated minutes (60 = an hour).
   *
   * A question that got no answer is not a choice: the cadence above would keep
   * the world from asking again for twelve hours, and a chain that was busy at
   * that minute (or a gateway that came back a minute later) would leave the
   * batch to the reflex for the rest of the day. The world asks again in an hour.
   */
  CURATE_RETRY_MINUTES: 60,
  /**
   * The room the answer is given, in tokens (LLM_MAX_TOKENS is the default of the
   * deployment, 700).
   *
   * An answer that names 32 lives is ~700 tokens of JSON by itself, and a model
   * that thinks before it writes needs room for the thought as well: measured on
   * the live chain (2026-11-26), the question was answered by nobody —
   * openrouter and synthetic both ended "truncated before answering". The room is
   * a property of the question, not of the world, so it is asked per call.
   */
  CURATE_MAX_TOKENS: 1_500,
  /*
   * The personal step (S5, per-body checkpoint). The network is still one and
   * shared — one architecture, one set of weights every body proposes from — and
   * what belongs to the individual is the delta its own measured outcomes added
   * on top of it: a body decides with `shared + own`, and its step is written
   * back only into its own delta. So a body's bad step is paid by nobody else,
   * a rollback restores that body's last known-good weights and nothing else,
   * and every body's policy can be hashed, exported and imported on its own.
   */
  /**
   * The most of its own experiences a body's personal step reads. Small on
   * purpose: the individual sees its own life, the world's step sees the band.
   */
  PERSONAL_BATCH: 8,
  /** Fewer of its own experiences than this in the pool and the personal step waits. */
  PERSONAL_MIN_SAMPLES: 4,
  /** How often one body takes a personal step (simulated minutes, 60 = an hour). */
  PERSONAL_TRAIN_EVERY_MINUTES: 60,
} as const;

/**
 * Who may do what. A viewer observes; every account with access to a world is a
 * player in it, because the world is a sandbox and not a ladder.
 */
export const PLAYER_ROLES = ['user', 'admin'] as const;

/**
 * The fastest rung of the speed ladder one tick can actually live, at a given
 * tick cadence (default: the server's own `WORLD.TICK_INTERVAL_MS`).
 *
 * A tick may advance the calendar by at most `WORLD.BAND_MINUTES_PER_TICK` —
 * what the band can be stepped through without skipping a minute of its life —
 * and at 1× one tick advances `(interval / 1000) × SIM_MINUTES_PER_REAL_SECOND`
 * minutes. With the ten-minute day at 250 ms that is 0.6 min a tick, so the
 * ceiling is 26.67× and the fastest preset is **16×** (9.6 min a tick); 32×
 * would ask for 19.2 and be refused. Both the server (when it stores a speed)
 * and the interface (when it builds the dropdown) read this one function, so the
 * header never offers a rung the world would silently snap back down.
 */
export function maxLiveSpeedFor(tickIntervalMs: number = WORLD.TICK_INTERVAL_MS): number {
  const perTick = (tickIntervalMs / 1000) * WORLD.SIM_MINUTES_PER_REAL_SECOND;
  if (!(perTick > 0)) return WORLD.MAX_SPEED;
  const ceiling = WORLD.BAND_MINUTES_PER_TICK / perTick;
  let best: number = WORLD.SPEED_PRESETS[0];
  for (const speed of WORLD.SPEED_PRESETS) if (speed <= ceiling + 1e-9) best = speed;
  return best;
}
