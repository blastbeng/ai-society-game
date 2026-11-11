# A Society — a persistent world simulator

A 2D isometric planet in the browser. The world is generated from a seed
(elevation, climate, hydrology, weather, biomes, flora), simulated on the server
with a deterministic tick, and drawn by a WebGL2 sprite pipeline. **Nothing
cultural is written by hand**: at t=0 there is a planet, a biosphere and no
humans. Everything else has to be born inside the world.

Read [`project_vision.md`](./project_vision.md) before changing anything: it
holds the constitution's binding decisions and the dated decision log. Read
[`docs/art/style-bible.md`](./docs/art/style-bible.md) before changing anything
visual: it is the referee for palette, scale and forbidden shortcuts.

- Status: **S0 — the naked planet** (see the milestone table below)
- Live: <http://192.0.2.11:18090> (systemd unit `docker-compose@ai-society-game`)

---

## 1. Milestones

| Milestone | State | Notes |
| --- | --- | --- |
| **S0 — naked planet** | **closed 2026-11-10** | monorepo, auth, deterministic engine, infinite 2D isometric terrain, hydrology, weather, snapshot/reload, minimal UI. The gate is closed by the audits in §6 (session 4), with the art debts of §8 declared. No humans, no cultural records. |
| **S1 — naked human** | **next** | bodies, needs, perception, reflexes, a 72 px person at 1× that can be followed |
| S2 — will and open ontology | not started | LLM deliberation outside the tick |
| S3 — learning and transmission | not started | memory, teaching, rediscovery |
| S4 — the collective | not started | institutions as open records |
| S5 — individuals that learn | not started | `packages/policy` |
| S6 — widening world | not started | migration, settlements, conflict |
| S7 — deep time | not started | 1 000-year runs |
| S8 — observability and beauty | not started | Codex/Atlas, follow camera, art gates |
| S9 — persistence, scale, MCP | not started | snapshots, cohorts, validated feeds |
| S10 — the player in the world | not started | WorldAction, god-game means |

The sandbox rule is already enforced in CI: see the audits in §6.

## 2. Run it

```bash
npm install --include=dev --no-audit --no-fund
npm run dev            # web (Vite, port 5173) with a live-reloading map
npm run dev:server     # API + tick on 8080
```

`http://127.0.0.1:5173/?preview=1` opens the map without authentication (dev
builds only): useful for screenshots and for looking at the world without
touching the database.

### Build, test, deploy

```bash
./scripts/build.sh     # install, typecheck, tests, bundles, docker images
./scripts/deploy.sh    # the above, then: sudo systemctl restart docker-compose@ai-society-game
```

Deployment is **only** through the systemd unit; `docker compose up -d` is not
the supported path. The unit runs `docker compose up --abort-on-container-exit`,
so there is never a second copy of the world.

| Command | What it proves |
| --- | --- |
| `npm run typecheck` | all three workspaces typecheck |
| `npm test` | 92 tests, ~30 s on the RPi5, ~10 s on the x86 host |
| `npx vitest run packages/world/test/determinism.test.ts` | same seed ⇒ same world |
| `node scripts/capture.mjs --url 'http://127.0.0.1:5173/?preview=1' --out docs/verification/x.png` | screenshot of the real renderer |

## 3. Environment

Copy `.env.example` to `.env` (never commit it).

| Variable | Default | Meaning |
| --- | --- | --- |
| `WEB_PORT` | `18090` | host port published by `game-web` |
| `WORLD_SEED` | `society` | seed name of the initial world |
| `COOKIE_SECURE` | `0` | set to `1` behind the external HTTPS proxy |
| `APP_SECRET` | *(generated)* | JWT/TOTP key; if empty the server keeps `data/app.secret` |
| `LOG_LEVEL` | `info` | `debug`/`info`/`warn`/`error` |
| `DATA_DIR` | `./data` | SQLite database, WAL, app secret |
| `DB_FILE` | `$DATA_DIR/world.db` | explicit database path |
| `USERS_SEED_FILE` | *(none)* | `scrypt$…` hashes for the two seed accounts, **outside the repo** |
| `PORT` / `HOST` | `8080` / `0.0.0.0` | server bind |
| `LITELLM_BASE_URL`, `LITELLM_API_KEY`, `LLM_TIMEOUT_MS`, `LLM_BUDGET_PER_MINUTE` | *(unused in S0)* | reserved for S2; no LLM call exists in the tick |

`data/` is owned by uid 1000 because the server container runs as `node`.

## 4. Scale parameters (single source of truth)

World (`packages/world/src/params.ts`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `TILE_METRES` | `4` | metres per tile edge |
| `PLANET_LAT_PERIOD_TILES` | `36 000` | world-y period of the latitude function (north = −y) |
| `SEA_LEVEL_M` | `0` | sea surface |
| `SEA_FLOOR_MIN_M` | `−240` | deepest drawn seabed |
| `LEVEL_PX` | `20` | screen height of one elevation terrace at 1× |
| `LEVEL_STEPS` | 12/18/45/200/400 m | terrace spacing by altitude band |
| `CHUNK_TILES` | `32` | streaming unit (never a world border) |
| `HYDRO_CELL_TILES` | `8` | one flow cell |
| `HYDRO_BLOCK_TILES` | `512` | hydrology computation window |
| `HYDRO_WINDOW_TILES` | `1536` | window incl. margin, so upstream area is not cut |
| `LAKE_MIN_DEPTH_M` | `0.35` | below this a depression is not a lake |
| `RIVER_ACCUM_CELLS` | `22` | catchment at which a stream is drawn as a river |
| `RIVER_MIN/MAX_WIDTH_TILES` | `1.7` / `4.2` | river ribbon width |
| `RIVER_BED_CARVE_M` | `1.6` | bed cut below the water surface |
| `SPAWN_*` | see file | deterministic spawn search: radius 4800, step 96 tiles, water ≤ 100, mountains ≤ 420 tiles, 9–23 °C, 2–110 m, slope ≤ 1.6 m/tile, ≥ 20/25 dry tiles, < 30 % steep ground |
| `REAL_SECONDS_PER_DAY` | `7200` | one simulated day at 1× lasts two real hours |
| `SIM_MINUTES_PER_REAL_SECOND` | `0.2` | pace of the clock at 1× (`1440 / 7200`), the tick derives its fraction from it |
| `MINUTES_PER_DAY` / `DAYS_PER_YEAR` | `1440` / `365` | open calendar, 64-bit-safe |
| `SYNODIC_MONTH_DAYS` | `29.530 588` | moon phase |
| `WEATHER_FIELD_SCALE` | `0.0011` | spatial scale of the humidity field |
| `WIND_MAX_MPS` | `26` | gale ceiling |
| `PRECIP_MAX_MM_H` | `28` | storm ceiling |
| `FOG_HUMIDITY` | `0.74` | fog onset (raised with temperature) |
| `SOIL_MOISTURE_TAU_HOURS` | `18` | memory of the soil water used by the drought detector |

Rendering (`apps/web/src/render/iso.ts`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `TILE_W` × `TILE_H` | `64 × 32` | 2:1 isometric tile |
| `LEVEL_PX` | `20` | one terrace in pixels at 1× |
| `HUMAN_HEIGHT_PX` | `72` | adult at 1× (floor: ≥ 36 px at default zoom, ≥ 28 px at minimum) |
| `ZOOM_LEVELS` | `0.1, 0.25, 0.5, 0.75, 1, 1.5, 2` | discrete steps; **10 % is the widest the camera goes** |
| `PLAY_ZOOM_MIN` | `0.5` | below it the view is the *overview band* (painted map, see below) |
| `MAX_ZOOM_OUT` | `0.1` | `ZOOM_LEVELS[0]`, bound by the product requirement (10 %) |
| `DEFAULT_ZOOM` | `1` | `0.75` on mobile 390×844 |
| `MAP_TEXEL_PX` | `8` / `4` | world px per overview texel: `8` at 10 %, `4` at 25 % (`mapTexelFor`) |
| `MAP_SMOOTH` | `1` / `0.35` | blend of the tile colours in the overview: full at 10 % (no 45° coastline), light at 25 % (edges stay sharp) |
| `BUILD_BUDGET_MS` | `6` | frame time allowed for turning generated chunks into sprites |
| `MAX_INFLIGHT` | `6` | chunk generation requests in flight across the worker pool |
| `MIN_CHUNK_CACHE` | `120` | generated chunks kept; grows to twice the current view (the 10 % view needs ~250) |
| `MAX_ARRIVED` | `64` | generated chunks queued for the frame thread (dropped ones are re-requested) |
| `CHUNK_WORKERS` | `min(4, cores − 1)` | generation is pure, so the pool cannot change the world |
| `DEPTH_PER_TILE` | `100` | painter's-algorithm stride |
| `DEPTH_LAYERS` | ground 0 … tree 50 | layer offsets inside one tile |
| `SHADOW_MAX_LENGTH` | `4.2` footprints | shadow clamp so a sunset shadow stays in the chunk |

Waterfall (`apps/web/src/render/textures.ts`): baked faces `1,2,3,4,6,8,12,16,24`
terraces × 5 frames × 2 orientations; the sheet is stretched to the exact drop
(`dropLevels × LEVEL_PX + 16`), so a 5-terrace fall is not drawn with a 6-terrace
texture; the crest overhangs the riser by 3 px; the whitewash band is 40 px wide
(one tile + 4 px per end) and 12 px deep, with faded ends so neighbouring bands
overlap; 4 foam frames, cycled with the 5 fall frames every 130 ms.

Streaming (`apps/web/src/render/stream.ts` — a chunk is decided on the screen box
it covers, never on a coarse grid):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `PREFETCH_PX` | `220` | a chunk is generated when its box comes this close to the viewport |
| `KEEP_PX` | `340` | a built chunk is unloaded past this distance; outside the screen it is not drawn |
| `SCAN_LIFT_TILES` | `48` | candidate scan widened by this many tiles, because elevation lifts southern chunks up-screen |
| `BOX_LEVEL_PAD` | `6` | elevation-level slack on a box measured from the height field |
| `CANOPY_PX` | `150` | vertical slack for tree canopies and boulders above their tile |
| `CHUNK_BOX_CACHE` | `4096` | memoised screen boxes (a render cache, evictable) |
| `TAP_SLOP_PX` | `8` | a press that travels further is a drag, not a tap (double tap needs a tap) |
| `DOUBLE_TAP_MS` | `320` | the two taps of a double tap must be this close in time |
| `DOUBLE_TAP_RADIUS_PX` | `24` | ...and this close in space |
| `BOULDER_W` / `BOULDER_H` | `46` / `34` | the stone's footprint in the frame (boulder), pebble drawn at `PEBBLE_SCALE` 0.22 |
| `BOULDER_BASE_PAD` | `1` | transparent margin under a stone; more is a rock in the air |
| `BOULDER_FOOT_RADIUS` | `23` | radius the stone's shadow grows from |
| `ROCK_SHADOW_STRETCH` | `0.55` | shadow growth per unit of shadow length |
| `ROCK_SHADOW_FLATTEN` | `0.9` | extra flattening of the baked footprint |

Spawn/streaming budgets (never caps on the state): 40 hydrology blocks,
160 000 cached hydro cells, 80 cached chunks, **6 chunks in flight on the
generator worker and one arrived chunk built per frame** (8 in the arrival
queue), particles 420 rain / 240 snow, 7 cloud sprites.

**Pace of the world.** One simulated day at 1× is 7 200 s of real time, i.e.
0.2 simulated minutes per real second. The tick is 250 ms and advances
`0.05 × speed` minutes, so the pace survives any change of interval and
1×/2×/4×/8× mean the same thing. The chronicle samples the weather field every
4 simulated minutes (1 440 samples per simulated day) — on simulated time, not on
a count of real ticks.

### 2026-11-10, session 5 — the camera goes out to 10 %, and W means north

Two product fixes asked for in the session brief, plus the renderer work they
needed.

**1. The zoom ladder runs from 10 % to 200 %.** `ZOOM_LEVELS` is now
`0.1, 0.25, 0.5, 0.75, 1, 1.5, 2`; the wheel and `+`/`-` step one level at a time
(the old `clampZoom(zoom ± 0.25)` tied with itself once 0.1/0.25 existed, so
zoom-in from 1× did nothing — fixed with an index step). A body is never drawn
below `MIN_HUMAN_PX`: `bodyScreenPx()` clamps the overview band and the
diagnostics panel now reports that clamped height, not the raw projection.

**2. WASD/arrows move the camera, not the map.** `panBy` moves the *layer*, so
pressing W used to scroll the view south. The four keys now map to "look north /
south / west / east" and the probe confirms the direction of every one of them.

**3. Two render bands, because a tile is not 6 px wide.** A 1× screen shows ~5
chunks (~10 000 display objects). At 10 % the same screen covers ~250 chunks:
~300 000 sprites, which nothing renders at a usable rate, and the screen spent
tens of seconds half empty while chunks trickled in. Below `PLAY_ZOOM_MIN = 0.5`
each chunk is therefore painted **once, in the chunk worker**, into a small image
of its own tiles — biome, canopy, rock, water, the sun's hillshade, the tonal
field — and drawn as **one sprite**. ~250 sprites instead of 300 000, `0.5–0.8 ms`
of render time on the reference host, and it is the same world: same tiles, same
palette, same ephemeris, same seed. Nothing of the simulated state is dropped and
no entity is removed; entering the play band rebuilds the per-tile renderer from
the cached chunks (no regeneration).

Measured on the RPi5 dev box (Chromium + SwiftShader, 1200×800, spawn at
12:51 winter): 10 % → 252 map sprites, **0.5–0.8 ms** render; 25 % → 55 sprites,
1.4–1.9 ms; 50 % (tiles) → 11 chunks / 20 700 sprites, **~51 ms** — i.e. the
overview band is now *the cheapest* view, not the dearest.

**4. Streaming that survives a 250-chunk view.** Build work is capped by *time*
(`BUILD_BUDGET_MS`) instead of one chunk per frame; the prefetch/keep rings are
given in screen px and converted at the current zoom (220 world px was 22 screen
px at 10 % — no lead at all); the cache grows to twice the view; the arrival queue
is 64 deep instead of 8; generation runs on a pool of `min(4, cores−1)` workers.
A map chunk is one sprite, so it is put on screen the moment the worker returns it
instead of waiting for a frame.

Bug found and fixed on the way: the four transparent corners of four map sprites
met in a **black speck at every chunk junction** — the image covered the tiles'
centres, not their footprints. The rectangle now spans the full 64-tile diamond
and membership is decided on the exact tile coordinate, never on a rounded index.
`farmap.test.ts` pins the border and the four-chunk corner.

### 2026-11-11, session 6 — the map listens to the mouse again, and a stone stands on its tile

Two bugs reported against the deployed build (mouse, then touch, then the
rocks), each traced to a cause, fixed with a regression test.

**1. The canvas was deaf for every logged-in player.** The world hint
(`/api/public/world`) resolves before `/api/auth/me`, so `MapCanvas` is created
while the visitor is still anonymous — and `ambient` (the login screen's living
picture) was applied **once, in the mount effect**, as `pointer-events: none`.
When the session arrived the same canvas stayed deaf: no wheel, no drag, no
touch. WASD kept working because the key handler is on `window`, which is exactly
the asymmetry the report described. `ambient` is now applied by its own effect
keyed on the prop, and again when a canvas is created. The probe replays the real
ordering — `/api/auth/me` stubbed with a 2 s delay — and measures the canvas
through the transition: `none` at mount → `auto` when the session lands, then
wheel `1 → 1.5` and a drag that moves the camera 90 px. On a phone (390×844,
`hasTouch`) the same probe shows a touch drag panning the view.

**2. Double tap now exists on touch.** `dblclick` is a mouse event: a finger
never produces one, so "double tap = centre" was dead on mobile. The gesture is
detected on the pointer path instead (`TAP_SLOP_PX` 8, `DOUBLE_TAP_MS` 320,
`DOUBLE_TAP_RADIUS_PX` 24), for mouse and finger alike; a drag is not a tap, so
panning never re-centres by accident. Verified on both probes (camera tile moves
on double click/tap).

**3. Rocks floated, and their shadow was a blob in mid-air.** Two faults in the
same stone:
- the boulder was baked into a 52×44 frame with **~11 px of transparent margin
  under it**, while the sprite is anchored at its foot (0.5, 1) on the tile
  centre — so every rock hung 8–16 px above the ground, i.e. nearly half a tile;
- the shadow was a fixed blurred ellipse drawn 2 px above the tile centre and
  then *pushed along the ground* with the sun, so it never touched the stone.

`apps/web/src/render/boulder.ts` now owns the stone's geometry: one outline
drives both the art and the shadow, the art is shifted so the lowest pixel is the
frame's floor (`boulderBaseShift`), and the shadow is the stone's own
**footprint** — the outline flattened into the isometric plane, baked per variant
— centred on the contact point and *growing from it* (`rockShadowPose`): the
centre moves by half the growth, so the near edge never leaves the feet while the
far edge reaches out as the sun drops. `boulder.test.ts` (12 tests) pins the
flush base for boulder and pebble, that nothing spills out of the frame, that the
footprint covers the contact point, and that the shadow keeps contact at every
shadow length from `SHADOW_MIN_LENGTH` to `SHADOW_MAX_LENGTH`.

**4. `freezeTime` could freeze only once.** The verification hook went through
`setTime`, which is latched while the clock is frozen — so the second call was
silently ignored and every "another hour" screenshot showed the first frozen
moment (which is how the rock shots first came out identical). It now sets the
clock directly and re-runs the shadow pass, so an hour can be chosen per
screenshot. The shadow table it made possible: alpha 0 with the source below the
horizon, a tight footprint (stretch 1.29) around the local noon, 3.92 with the
sun near the horizon, and the direction reversing across the day.

## 5. What changed

### 2026-11-10, session 4 — the water that falls over a terrace

Unit of work: **the waterfall**, the last named art defect of S0. The world had
waterfalls before; they were wrong in three measurable ways, and fixing them
closed S0's art gate.

- **They hung beside the cliff, not on it.** The sheet was baked unmirrored and
  placed with `scale.x = -1`, which mirrors *shape and detail together* at draw
  time but leaves the painter's own silhouette pointing the other way — so the
  se face of the step was painted as its mirror image and landed half a tile off,
  in the air next to the riser. Both faces are now **baked** (a canvas
  `translate`/`scale` inside the painter mirrors shape and detail at once) and
  drawn without a transform. The geometry is asserted in `iso.test.ts`: the sheet
  height `dropLevels × LEVEL_PX + 16` is exactly `isoY(to) − isoY(from)`, so it
  cannot float above the pool or sink into it.
- **They read as a picket fence.** Five thin white filaments were painted over a
  nearly transparent sheet: the vertical gaps showed the terrace riser and every
  tile of a fall line started its own foam. The painter now works in **face
  coordinates** (like `drawWall`), paints a full-bleed body in a mid teal with
  falling streams that widen and pulse downward, a white crest one row inside the
  face, and, at the base, the sheet's own aeration. The streak pattern is periodic
  in the face height and scrolls one period per five frames, so the 5-frame cycle
  reads as flow instead of shivering.
- **No base, and a foam blob that was not there.** The fall now carries `to` (the
  tile it lands on) and the chunk carries a **cascade** record per receiving tile
  with the two edges (`nw`, `ne`) a sheet can pour over. The whitewash is a band
  painted along that edge on the water sheet, 40 px wide with faded ends so two
  neighbouring bands overlap instead of drawing a row of pale ponds — which is
  what a round foam sprite per tile did in the first attempt, at 64 px a tile.

Two smaller things measured on the way, both kept:

- the `sw` face of a river tile used to be skipped whenever its `se` neighbour
  was dry (a `continue` inside the first branch hid the second face), so half the
  cascades did not exist;
- a one-terrace step was shaded down to `-0.44` of the ground tone, which painted
  every meadow terrace as a dark ribbon. The bank gradient now falls to `-0.24`
  with a lit lip and a contact shadow. **This did not remove the hedge-maze
  reading** — see §8, it is the terracing itself, not the palette.

Atlas: 773 frames after the change (console-measured: 90 fall frames, 8 foam
frames, and the walls/water unchanged). Tests: **105 green** (was 99; +5 sim
assertions on the falls and +1 projection assertion), typecheck clean on three
workspaces, 35.9 s on the RPi5.

### 2026-11-10, session 3 — two hours per day, and a map that holds 60 fps

Two reported problems, both measured before and after.

**The map was laggy.** The camera streamed 49 chunks — 97 146 display objects —
for the ~1 500 tiles actually on screen: the visibility test took the tile-space
bounding box of the four viewport corners (a rotated square, so ~2× the area) and
then added two chunks of margin on every side. PixiJS sorted, transformed and
batched all of them each frame. A chunk is now accepted on the **screen box it
really covers** (exact in x, bounded in y by the height field, memoised), with a
220 px prefetch margin and a 340 px keep margin: **15 chunks kept, 9 drawn,
29 338 objects** at 1600×1000 — and the ~10 chunks kept for hysteresis are not
drawn at all (`renderable = false`). Lighting and detail LOD became per chunk: a
chunk arriving used to re-tint every sprite in the world.

Three further stalls were found by instrumenting the pan and are fixed:

- **Terrain generation on the frame thread.** 7 ms per chunk on a fast desktop,
  100–250 ms on the first chunk of a hydrology block (the block's flow network
  has to be solved). Generation now runs in `chunkWorker.ts`; only sprite
  building stays on the frame thread, one arrived chunk per frame. Generation is
  pure in `(seed, cx, cy)`, so the thread cannot change a tile; with no worker
  available it falls back to the frame thread and produces the same world.
- **Chunk unload was quadratic.** `Container.removeChild` is `indexOf` + `splice`
  per sprite: unloading ~2 000 sprites from a 25 000-child layer was 50 M
  operations, measured as a **346 ms frozen frame**. The children array is now
  rebuilt in one pass.
- **GPU path made explicit.** `antialias: false` (MSAA on a full-screen tile world
  costs fill rate the RPi5 does not have and blurs pixel art), `forceCanvas:
  false`, `powerPreference: 'high-performance'`, and the engine names the backend
  it actually got in **Admin → Diagnostics** (`WebGL2 · <device>`, with
  `(software)` when the browser handed back a rasteriser — the console warns
  too). "GPU acceleration is on" is now observable instead of assumed.

Measured on `192.0.2.12` (Chrome + ANGLE/Vulkan on the **AMD Radeon RX 7800 XT**,
1600×1000): frame p50 **16.7 ms**, p90 17.4, p99 18.8, max 26.8 (**60 fps
locked**); `render` 3.2 ms; the world tick handler 0.05 ms; a 200-tile pan p50
16.6 / p90 19.2 / **max 26 ms** (it was 346 ms). On the RPi5 the same page runs in
headless Chromium, which has no GPU there — SwiftShader — so the Pi's *renderer*
numbers are not a reference and the render process dies under load; the Pi is
verified by build, tests and the deployed instance, and its real-browser frame
rate is declared debt (§8).

**One day now lasts two hours.** `WORLD.REAL_SECONDS_PER_DAY = 7200` and
`SIM_MINUTES_PER_REAL_SECOND = 0.2`; the tick advances a fraction of a minute, and
the chronicle samples weather on simulated time. Sun and moon read a continuous
hour (`totalMinutes % MINUTES_PER_DAY / 60`) instead of an integer minute, so
shadows no longer step at a slow pace. Verified live on the deployed instance:
`tick` advanced 6.00 simulated minutes in 30.0 s of wall clock — 0.200 min/s, so
the 1 440 minutes of a day take 7 200 s: two hours. A test asserts the arithmetic
from the constants rather than from the deployment.


### 2026-11-10, session 2 — the coast, the terraces and the meadow

The unit of work was the **art gate**: the map was correct but it did not look
like the art direction. Three visible defects, all fixed in the renderer and in
the terrain data:

- **Stair-stepped coastline** (explicitly forbidden by §"World map"). Ground and
  water sprites are now painted on a canvas 8 px larger than the tile
  (`SPRITE_W/H`, `TILE_PAD`) and cut by `organicDiamondMask`, which keeps the
  diamond exactly and a coherent noise fringe outside it. The front tile spills
  that lip over the tile behind it, so coast and biome edges interlock instead of
  sharing a ruled diamond edge. The shoreline itself now follows the **elevation
  field**: `shoreRetreat()` reads the bed height and the local gradient, computes
  how far the waterline sits inside the tile and retires the water by that much.
- **Dark wedges on every terrace.** The cliff painter painted a *vertical*
  gradient in texture space; each tile samples a different phase of it, so every
  terrace joint ended in a black triangle. `drawWall` is rewritten in **face
  coordinates** (depth below the top edge), the faces are painted 2 px past the
  mask (that band used to come out black), and each biome gets two baked variants
  (mirrored *detail*, never a flipped transform — that tore the terrace).
  A 40-tile cliff no longer repeats the same six stones forty times.
- **Monochrome meadow and banded water.** The ground gained a slow tonal field
  (`tile.tone`, one period of a few hundred tiles, asserted smooth in
  `terrain.test.ts`), two of the ten variants are sun-dried (straw mixed into the
  grass), and water depth became a **ramp of 8 buckets** with a heavy curve plus
  a shore band, so the contour between two depths no longer draws a diamond step
  across a lake.

Also fixed: the 390 px header glued "Day 1" and "Winter" together once the
separators were hidden, and `window.__ais.freezeTime()` (verification hook) now
latches the clock so a screenshot can be taken at a chosen hour.

Screenshots (Playwright driving the local Chromium with SwiftShader, dev server
`?preview=1`, `--time 600`): `docs/verification/day-1x.png`,
`day-2x.png`, `night-1x.png`, `mobile-390.png`, `coast-detail.png`.

### 2026-11-10, session 1 — green baseline restored

**The suite was red on arrival (7 files).** Real defects
found and fixed, as opposed to wrong assertions (all listed in
`project_vision.md` §"Decision log, 2026-11-10"):

- the wind field could never reach gale force (max ≈ 16 m/s against a 26 m/s
  ceiling), so a windstorm could never enter the chronicle;
- fog never formed anywhere on the planet (the threshold ignored temperature);
- the subtropical arid belt was missing, so hot deserts were almost absent;
- the spawn search could land on a one-tile spit inside a lake;
- a river's drawn surface was interpolated along a coarse flow segment, so two
  neighbouring tiles of two branches could disagree by metres and water could
  sit above its bank;
- the API suite could not even load (`node:sqlite` was resolved as an npm
  package); registration answered 401 instead of its explicit 403.

**Visual defects (the reported ones).** Two bugs made the map look nothing like
the art direction:

- every tile was outlined by a black hairline: the hard diamond mask kept the
  one-pixel overlap band opaque *without paint under it* (clipped canvas), so the
  whole world showed a dark grid. The ground, water and cliff painters now paint
  full-bleed and let the mask cut the diamond.
- terraces were 1-px dark lines: the cliff face was sorted with its own tile, so
  the ground of the tile in front painted over it. Faces are now sorted with the
  front tile and read as banks with a lit lip, a mid body and a contact shadow.

**New in the world**: the ground is lit by the same ephemeris as the shadows
(slope × sun direction), the soil has memory and a drought becomes a chronicle
event, spawn search validates solid ground around the feet, and the deployment
(Dockerfiles, nginx, compose, build/deploy scripts) is back in the repository.

## 6. Audits of this session

Session 4 re-ran all five audits on the changed tree; the results are the tables
below, with the session-4 additions marked. **Session 5** re-ran all five on the
zoom/overview change — the deltas are listed here, the tables below still hold.

| Audit (session 5) | Result |
| --- | --- |
| Sandbox | re-run over `apps/web/src`, `apps/server/src`, `packages/world/src`: the same hits as session 4 (`spawn.ts`/`types.ts`/`App.tsx` *place* score, `tutorialTitle`, the substring `request`), nothing new. The overview band adds `map`, `texel`, `smooth`, `colours` — geometry and colour, no narration, no goal, no end state |
| Cap | new bounds are `BUILD_BUDGET_MS`, `MAX_INFLIGHT`, `MIN_CHUNK_CACHE`, `MAX_ARRIVED`, `CHUNK_WORKERS`: all *draw/generation budgets* (frame time, threads, cache), none of them touches the simulated state, which is still generated chunk by chunk for as far as the camera goes |
| 2D isometric | the overview is still the same 2D projection: the painted image sits in `worldLayer`, uses the same `isoX`/`isoY` origin, is depth-sorted with the tiles and is scaled by `texel`; `grep -riE "three\.js|babylon|orbit|PerspectiveCamera"` → none |
| Scale | `iso.test.ts` asserts the ladder 0.1…2, that a body is ≥ 28 px at every level (`bodyScreenPx`), that the play band satisfies the floor by projection alone, and that the overview band is excluded from the pixel-art crispness claim (it is filtered on purpose) |
| Art | four new screenshots (below); the seams, the black specks at the junction of four chunks, the coastline staircase and the two map resolutions were all fixed in this session and are pinned by `farmap.test.ts` |

**Session 6** (input + stone contact) re-ran them on the smaller diff:

| Audit (session 6) | Result |
| --- | --- |
| Sandbox | no new string anywhere in `apps/web/src`, `apps/server/src`, `packages/world/src`; the change touches `MapCanvas.tsx`, `world.ts` input, `textures.ts`/`boulder.ts` art — geometry, gesture timing and pointer plumbing, no narration, no goal, no end state. No state machine ends the world; the idle world is untouched by this session |
| Cap | one new bound, `MAX_ARRIVED`-style but for *gesture* (`TAP_SLOP_PX`, `DOUBLE_TAP_MS`, `DOUBLE_TAP_RADIUS_PX`): they distinguish a tap from a drag, nothing to do with the simulated state |
| 2D isometric | still sprite batching over WebGL2; the shadow is still a baked 2D sprite in `worldLayer` with a computed depth (`depth + 9`), drawn under its stone; no 3D, no camera rotation — `grep -riE "three\.js|babylon|PerspectiveCamera|orbit"` → none |
| Scale | untouched: `iso.test.ts` still pins 72 px at 1× and the ≥ 28 px floor at every level |
| Art | four rock close-ups (below) at 1× and 2×, high and low sun: the stone stands on its tile, the shadow starts under its feet and stretches away from the light |

**Sandbox audit** (session 4 re-run) — `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"`
over `apps/web/src`, `apps/server/src`, `packages/world/src`: **three files, the
same hits as session 3** (`spawn.ts` ×10, `types.ts`, `App.tsx` — the *place*
score of the spawn search), nothing new. The waterfall code adds no content: it
adds `to`, `cascades`, `nw`, `ne` — geometry, not narration.

| Hit | Verdict |
| --- | --- |
| `packages/world/src/spawn.ts`, `apps/web/src/types.ts`, `apps/web/src/App.tsx` (`score`) | legitimate: the *place* score of the deterministic spawn search; no player is graded |
| `apps/web/src/i18n.ts:216` (`tutorialTitle`) | legitimate: the tutorial's title says the world is not a task list |
| `apps/web/src/render/chunkWorker.ts` (`Request`), `world.ts` (`requestChunk`, `requestSeq`) | legitimate: substring of "request", a message to the generator worker |
| `packages/sim` | does not exist yet (the simulation package of the milestones is `packages/world` until S1) |
| everything else | none |

No state machine ends the world (`grep "gameOver|endGame|worldEnd|victory\.|defeat\."` →
none); no UI element asks the player for a goal or grades them. **Idle run**:
`simulateDays(7, 0, 365)` still produces 2 383 events with no player action, and
the deployed world kept producing them with the browser closed (its tick advanced
unattended through the deploy).

**Cap audit** (session 4 re-run) — `grep -rnE "\bcap\b|MAX_|MAX\b|slice\(|\.limit\("`
over `world.ts`, `textures.ts`, `stream.ts`, `packages/world/src/chunk.ts`: the
only hits are `device.slice(0, 32)` / `device.slice(0, 33)` — the GPU name shown in
Admin → Diagnostics. No cap was added by this session; the new `cascades` array is
**one entry per receiving tile**, i.e. it grows with the world, not with a budget.

**2D isometric audit** (session 4) — the falls are painted into the same single
atlas and drawn by the same PixiJS sprite batch; the two faces of a terrace are
**baked**, so a fall is never a flipped sprite transform. The sheet's height is
derived from the elevation field (`isoY(to) − isoY(from) = dropLevels × LEVEL_PX +
16`, asserted), the depth sort puts it above the riser (`+4` vs `+3`) and below the
receiving water (`+26`), and the whitewash sits above the water (`+28`). No 3D
anything: `grep -riE "three\.js|babylon|orbit|PerspectiveCamera"` over
`apps/web/src` → none.

**Scale audit** (session 4) — untouched and re-asserted by `iso.test.ts`:
`HUMAN_HEIGHT_PX = 72` at 1×, 54 at 0.75×, 36 at the 0.5× floor, 144 at follow
zoom. Nothing in this session changes a sprite's scale; the waterfall is drawn at
the world scale of a terrace (20 px per level at 1×).

**Art gate** (session 4) — three new screenshots from the dev server
(`?preview=1`, Playwright + Chromium/SwiftShader on the Pi), reviewed against
`docs/art/style-bible.md`:

| File | Shows | Verdict |
| --- | --- | --- |
| `docs/verification/waterfall-1x-1600.png` | the torrent at 1×: four 1-terrace cascades across a 20 m river, each with a crest and a whitewash | kept — the step is legible and no longer a picket fence |
| `docs/verification/waterfall-2x-1200.png` | a 4-terrace fall where a river plunges into the sea, 96 px of sheet, follow zoom | kept — see §8 for the one artefact left (the pale crest against dark water) |
| `docs/verification/waterfall-mobile-390.png` | 390×844 at 0.75× with the same torrent | kept — the cascade is still recognisable at the mobile default zoom |
| `docs/verification/prod-18090-session4.png` | the deployed build on 18090, after the restart | kept — this is the same code that is serving now |

**Cap audit** — new occurrences in the files of session 3:

| Occurrence | Verdict |
| --- | --- |
| `world.ts` `boxes` (4 096), `chunkCache` (80), `arrived` (8), `inflight` (6) | render caches and streaming budgets of *drawing*; the world exists whether or not a chunk is cached |
| `world.ts` one arrived chunk built per frame | streaming pace, not a cap on the world |
| `sim.ts` `.slice(0, 16)` | hex digest length |
| nothing else | `grep -E "\bcap\b|MAX_|MAX\b|slice\(|limit"` over the touched files: no cap on simulated state |

**2D isometric audit** — unchanged architecture, re-verified: the runtime renderer
is PixiJS 7 (WebGL2 sprite batching), the new worker only *generates* tiles (it
draws nothing and holds no renderer), elevation is state (`Tile.level`, used by the
sprite offset, the walls, the shore retreat and the chunk box), y-sorting is by
footprint depth (`zIndex = (x + y) × 100 + layer`), north is up, the camera pans,
zooms and freezes but never rotates or tilts. The new streaming code changes
*which* chunks exist on screen, not how they are projected: the box test is derived
from `isoX`/`isoY` and is asserted against every tile of a chunk in
`apps/web/test/stream.test.ts`.

**Scale audit** — unchanged and re-asserted by `iso.test.ts`: `HUMAN_HEIGHT_PX =
72` → 72 px at 1× (floor 36), 54 px at 0.75×, 36 px at the 0.5× minimum (floor 28),
144 px at follow zoom. Sprites are drawn at one scale; the draw-object budget
changes how many chunks are *kept*, never the size of a body.

**Art gate** — new screenshots, same code as the deployed build (dev server
`?preview=1`, Playwright/Chromium + SwiftShader; the production bundle exposes no
verification hook):

| File | Shows | Verdict |
| --- | --- | --- |
| `docs/verification/spawn-1600.png` | spawn, 1×, 09:34: lake, sand shore, terraces, forest | kept |
| `docs/verification/follow-2x-1600.png` | 2× follow zoom, 8 chunks / 15 747 objects | kept |
| `docs/verification/chunk-edges-1600.png` | the camera **walked** 400 × 320 tiles away: no hole, no seam, no floating tile at any chunk border | kept — this is the streaming regression test in pictures |
| `docs/verification/mobile-390.png` | 390×844: bottom rail, compact header, 9 chunks, no broken layout | kept |
| `docs/verification/overview-10pct-1600.png` | **10 %**, the widest view: 252 map sprites, continuous terrain, rivers, lakes, forest canopy, hillshade — no hole, no seam, no black speck | added |
| `docs/verification/overview-25pct-1200.png` | **25 %**: the second map resolution (texel 4, light smoothing) | added |
| `docs/verification/overview-play-50pct-1200.png` | **50 %**, the first play-band level: tiles, terraces, falling water — the boundary where the map hands back to the isometric renderer | added |
| `docs/verification/overview-10pct-mobile-390.png` | 390×844 at 10 %: the map fills the frame, controls and rail intact, no horizontal scroll (`scrollWidth = innerWidth = 390`) | added |
| `docs/verification/rock-noon-100.png` | 1×, local noon: the boulder's lowest pixel is the tile it stands on, the footprint shadow sits under it | added |
| `docs/verification/rock-evening-100.png` | 1×, sun near the horizon: the shadow stretches away from the light and still starts at the feet | added |
| `docs/verification/rock-noon-200.png` | 2×: no gap between stone and ground | added |
| `docs/verification/rock-evening-200.png` | 2×: the long shadow is attached at the contact point, not a blob in mid-air | added |

Perf numbers of the session are in §5; the 20-tile tiling test and the palette
checks are unchanged (no art asset was modified in this session).

## 7. Hosts

| Host | Role | State (2026-11-10) |
| --- | --- | --- |
| `192.0.2.11` (armhost, RPi5) | deploy, this repository — this session ran **here** | online — typecheck and the 99 tests green locally (29 s), images rebuilt arm64, `docker-compose@ai-society-game` restarted, `/api/health` `{"ok":true}`, `/api/status` tick advancing at 0.200 min/s. Headless Chromium on the Pi has no GPU (SwiftShader) and its render process dies under this load, so **no frame-rate claim is made for the Pi** |
| `192.0.2.12` (blastlinuxpc, 16 cores, RTX 3060 + AMD RX 7800 XT) | build/test and **GPU** reference | online — clone of `main` from the bare repo `/home/ops/ais-verify.git`: typecheck green, 99 tests in 5.16 s, and the frame-rate numbers of §5 measured there with real GPU (ANGLE/Vulkan on the RX 7800 XT). The old `/home/ops/ai-society-game` holds a different project history and was left untouched |

Chrome on a GPU host needs `--use-angle=vulkan --enable-features=Vulkan
--ignore-gpu-blocklist` to get the real card in headless; the default (`--use-gl=angle
--use-angle=gl`) yields no WebGL2 context at all, and no flags at all yields
SwiftShader. `scripts/capture.mjs` keeps the SwiftShader flags because its host is
the Pi; `CHROMIUM_PATH` selects the binary.

## 8. Known limits and declared debt

- **A stone's shadow is drawn under the ground of the tile in front of it.** The
  shadow is depth-sorted with the tiles (`depth + 9`), so when the sun is very low
  and the shadow reaches across the neighbour's diamond, that diamond paints over
  its far end. The fix is a shadow pass drawn after all ground tiles and before
  the objects of a chunk — a whole-layer change, scheduled with the S1 body
  shadows rather than bolted on for one sprite kind.
- **A tap is a press that does not travel** (`TAP_SLOP_PX` 8). On a very jittery
  touchscreen a slow tap may be read as a 9 px drag and then not count as a tap;
  the double tap needs 320 ms and 24 px between the two taps.
- **S0 only.** There are no bodies, minds, settlements, concepts or institutions.
- **The overview band is a painted map, not the tile renderer.** At 10 % and 25 %
  a chunk is one image of its own tiles: terrain, water, canopy, rock, hillshade
  (see §5, session 5). Ground detail, per-object shadows and water animation are
  omitted there — they project below a pixel — and come back at 50 %. A body,
  when S1 adds one, is drawn on top of the map at its clamped height, never
  dropped. The frontier of the loaded region is a staircase until the pool
  finishes the view (~250 chunks at 10 % on the Pi, tens of seconds; on the GPU
  host it is one burst).
- At 25 % the map is painted at one texel per screen pixel with light smoothing:
  a tile is 16 px, so the coast is crisp but the ground is flat colour. The
  alternative (per-tile sprites at 25 %) is ~55 chunks / ~80 000 display objects,
  which is what this band exists to avoid.
- The terrain is generated on the client for the visible area and on the server
  for the watched place; the simulated region outside the camera is not yet
  stepped (no entities exist to step).
- The chronicle watches the spawn point. A world-wide chronicle needs the
  cohort/region layer of S7.
- Art debt as listed in §6. In particular **waterfalls** are drawn but not yet
  beautiful, and the login/minimap still carry a "planet" look that the world
  itself does not have.
- **No frame rate has been measured on the RPi5 itself.** The Pi is the quality
  floor of the design, but its headless Chromium runs on SwiftShader and the
  render process dies under a 1 600 × 1 000 tile scene; measuring it needs a real
  browser session on the Pi's display (or a kiosk build with a GPU-backed
  Chromium), which is not available to this session. What *is* measured: the
  AMD GPU host is at 60 fps locked with the same scene, and the Pi passes build,
  typecheck, 99 tests and the deploy.
- A chunk that leaves the `KEEP_PX` ring is destroyed and rebuilt if the camera
  returns; generation is cached (80 chunks) so the cost is sprite creation only.
  A chunk cache of *built* views would remove that, at the price of memory.
- The water ramp still shows faint diamond-shaped tone steps in a large lake:
  the eight buckets sit within a few RGB units and the shore band hides most of
  it, but a per-tile colour is a per-tile colour. A per-tile gradient that
  matches its neighbours at the shared edge is the next step.
- Tree crowns are still five hand-painted variants: fine at 1×, repetitive in a
  forest at 2×.
- **The meadow still reads as a hedge maze at 1× and 0.75×.** Measured in session
  4: a one-terrace riser is a 20 px vertical face, and in the spawn's meadow the
  terraces come every 4–8 tiles, so the bank ribbons cross the whole view. The
  palette was already the smaller half of the problem — the gradient of a 1-level
  bank was moved from `-0.44` to `-0.24` of the ground tone (sampled: the body
  went from ≈`#4e6f33` to ≈`#577e3b`) and the reading did not change. The defect
  is the terracing of an apparently flat meadow, i.e. a terrain decision
  (`LEVEL_STEPS`, and whether a 1-level step should become a 2×1 dither), not a
  painter. Recorded as the next art unit.
- **A tall fall's crest is a bright staircase against dark water.** At 2× (see
  `waterfall-2x-1200.png`) the 1:2 stepped silhouette of the face is visible as
  notches where the near-white crest meets the deep sea. The crest was moved one
  row inside the face to reduce the contrast; the rest is the projection.
- The open-sea depth ramp still shows large flat facets at 2× (§8 above, known
  since session 2; the 8 buckets are within a few RGB units in shallow water but
  not in the abyss).
- No LLM, MCP or Redis code is used yet; the compose file already attaches the
  networks for S2/S9.
- The `chunkCache`/`BLOCK_CACHE` are per process; a restart rebuilds them from the
  seed without loss.
