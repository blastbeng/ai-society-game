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
| **S0 — naked planet** | **in progress** | monorepo, auth, deterministic engine, infinite 2D isometric terrain, hydrology, weather, snapshot/reload, minimal UI. No humans, no cultural records. |
| S1 — naked human | not started | bodies, needs, perception, reflexes |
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
| `ZOOM_LEVELS` | `0.5, 0.75, 1, 1.5, 2` | discrete, integer-friendly |
| `DEFAULT_ZOOM` | `1` | `0.75` on mobile 390×844 |
| `DEPTH_PER_TILE` | `100` | painter's-algorithm stride |
| `DEPTH_LAYERS` | ground 0 … tree 50 | layer offsets inside one tile |
| `SHADOW_MAX_LENGTH` | `4.2` footprints | shadow clamp so a sunset shadow stays in the chunk |

Spawn/streaming budgets (never caps on the state): 40 hydrology blocks,
160 000 cached hydro cells, 80 cached chunks, one new chunk per frame, particles
420 rain / 240 snow, 7 cloud sprites.

## 5. What changed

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

**Sandbox audit** — `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending)\b" apps/web/src apps/server/src packages/world/src`:

| Hit | Verdict |
| --- | --- |
| `packages/world/src/spawn.ts` (`score`) | legitimate: scores *places* in the deterministic spawn search; no player is graded |
| `apps/web/src/App.tsx`, `types.ts`, `i18n.ts` | pass the spawn score to the World drawer / tutorial copy saying the world is not a task list |
| everything else | none |

No state machine ends the world (`gameOver|endGame|worldEnd|victory.|defeat.` → none);
no UI asks the player for a goal. **Idle run**: `simulateDays(7, 0, 365)` produces
2 383 events with no player action (rain 1192, clear 1189, storm 2), and three
different worlds together produce 5 kinds of physical events. The world runs with
the browser closed: the deployed server reached tick 700 in ~3 minutes unattended.

**Cap audit** — every cap is a rendering/streaming/memory budget:

| Occurrence | Verdict |
| --- | --- |
| `hydrology.ts` `BLOCK_CACHE_MAX = 40`, `CELL_CACHE_MAX = 160 000` | evictable caches; the field is recomputed, never truncated |
| `params.ts` `RIVER_MAX_WIDTH_TILES`, `WIND_MAX_MPS`, `PRECIP_MAX_MM_H`, `SPAWN_*_MAX_*` | physical bounds of a phenomenon, not of the world's extent |
| `world.ts` `wanted.slice(0, 1)` | one chunk built per frame (streaming), the world keeps existing |
| `spawn.ts` `candidates.slice(0, 30 / 400)` | deterministic search shortlist; a final spiral search is unbounded |
| `db.ts` `LIMIT ?` | chronicle page size for the browser; rows stay in SQLite |
| `sim.ts`/`app.ts` `.slice(0, 16)` | hex digest length |

**2D isometric audit** — the runtime renderer is PixiJS 7 (WebGL2 sprite batch).
`grep -rniE "\b(three|babylon|@react-three|orbitcontrols|perspectivecamera)\b"
apps/web/src` → only the words "three" in comments and "Three overlapping crowns"
in the atlas painter (now excluded by the comment-aware purity test); no 3D
dependency in `apps/web/package.json`. Elevation is state (`Tile.level`, used by
movement/line-of-sight/hydrology and by the sprite offset), y-sorting is by
footprint depth, north is up, the camera pans/zooms but never rotates or tilts.

**Scale audit** — `HUMAN_HEIGHT_PX = 72`, so 72 px at 1× (floor 36), 54 px at
0.75×, 36 px at the 0.5× minimum (floor 28), 144 px at follow zoom 2×. No
population exists yet in S0; the sprite scale is a constant of the renderer, not a
function of how many bodies are drawn.

**Art gate** — screenshots in `docs/verification/` (all produced by
`scripts/capture.mjs`: Playwright driving the local Chromium with SwiftShader; the
deployed build has no `__ais` hook, so the map shots come from the dev server
running the same code). Checked against `docs/art/style-bible.md`:

| File | Shows |
| --- | --- |
| `day-1x.png` | spawn, 1×, 12:54: rolling banks, lake, sand shore, meadow tone |
| `day-2x.png` | follow zoom: the coast interlocks, no stair-step, water ramp |
| `coast-detail.png` | 2× crop of the shore: retreat, foam line, no pale diamonds |
| `night-1x.png` | 21:30: colour grade, landform still readable |
| `mobile-390.png` | 390×844: bottom rail, compact header, no broken layout |
| `prod-login-1600.png` | the deployed build: login over the running world |
| `prod-login-390.png` | mobile 390×844 of the deployed build |

Session-2 verdicts on the earlier art debt: black tile grid — **fixed** (the mask
keeps painted pixels); 1-px terrace hairlines — **fixed** (faces sort with the
front tile); stair-stepped coast — **rewritten** (organic fringe + elevation
shoreline); repeated cliff texture — **rewritten** (face-space painter, two baked
variants); flat meadow — **rewritten** (tonal field + sun-dried variants);
waterfalls — **kept, still declared debt** (drawn, not yet convincing); login and
minimap "planet" look — **kept, declared debt**.

## 7. Hosts

| Host | Role | State (2026-11-10) |
| --- | --- | --- |
| `192.0.2.11` (armhost, RPi5) | deploy, this repository | online — build, tests and deploy ran here |
| `192.0.2.12` (blastlinuxpc, 16 cores) | build/test reference | **online** — `npm ci`, typecheck of all three workspaces and the 93 tests ran there in 5.6 s, from a clone of `main` pushed to the bare repo `/home/ops/ais-verify.git`. The old `/home/ops/ai-society-game` holds a different project history and was left untouched |

## 8. Known limits and declared debt

- **S0 only.** There are no bodies, minds, settlements, concepts or institutions.
- The terrain is generated on the client for the visible area and on the server
  for the watched place; the simulated region outside the camera is not yet
  stepped (no entities exist to step).
- The chronicle watches the spawn point. A world-wide chronicle needs the
  cohort/region layer of S7.
- Art debt as listed in §6. In particular **waterfalls** are drawn but not yet
  beautiful, and the login/minimap still carry a "planet" look that the world
  itself does not have.
- The water ramp still shows faint diamond-shaped tone steps in a large lake:
  the eight buckets sit within a few RGB units and the shore band hides most of
  it, but a per-tile colour is a per-tile colour. A per-tile gradient that
  matches its neighbours at the shared edge is the next step.
- Tree crowns are still five hand-painted variants: fine at 1×, repetitive in a
  forest at 2×.
- No LLM, MCP or Redis code is used yet; the compose file already attaches the
  networks for S2/S9.
- The `chunkCache`/`BLOCK_CACHE` are per process; a restart rebuilds them from the
  seed without loss.
