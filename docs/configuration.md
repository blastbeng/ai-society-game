# Configuration

Every knob of the world and of a deployment, with its default and its meaning.
Nothing here is a magic constant: a threshold that is not in this file is a bug.

Everything is read from the environment — copy [`.env.example`](../.env.example)
to `.env` and never commit it: these are the defaults the code falls back to when
a key is absent. **No real address, account or credential belongs in
this repository**: placeholders only, as everywhere else.

---

## Environment variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `WEB_PORT` | `18090` | host port published by `game-web` |
| `WORLD_SEED` | `society` | seed name of the initial world |
| `COOKIE_SECURE` | `0` | set to `1` behind the external HTTPS proxy |
| `APP_SECRET` | *(generated)* | JWT/TOTP key; if empty the server keeps `data/app.secret` |
| `LOG_LEVEL` | `info` | `debug`/`info`/`warn`/`error` |
| `DATA_DIR` | `./data` | the directory a deployed world lives in: its database, its bodies' memories, its app secret |
| `DB_FILE` | `$DATA_DIR/world.db` | explicit database path. The other two files follow **it**, not `DATA_DIR`: `memory.db` and `app.secret` are written beside the database named, which is what keeps a test run that names a temporary `dbFile` out of the shipped world |
| `MEMORY_FILE` | `memory.db` beside `DB_FILE` | the bodies' episodic memory (FTS5). Its own file on purpose — the snapshot is the world and is rewritten every `WORLD.SAVE_SECONDS`, while a store of memories grows with every hour every body lives and has no cap |
| `DATA_PATH` | `./data` | the **host** path compose mounts at `/data`. On the hybrid host it is the tmpfs mount `/storage/docker/ram/ai-society-game` (1.5 GB, `storage-docker-ram-ai\x2dsociety\x2dgame.mount`), so the live database is in RAM and only the snapshots leave |
| `TMPDIR` | `/data` | where SQLite would put a temporary b-tree that spills, and where everything else in the process would put a temp file. The image's `/tmp` is the overlay on the card, so the default would have been the one path by which database bytes could still reach the disk. **Measured 2026-11-27**: `node:sqlite` keeps its temp database **in memory** (`PRAGMA database_list` reports `temp` with an empty file, and no `etilqs*` file is open while a 500 000-row temp table is alive), so this is belt-and-braces, not a fix — it costs nothing and survives a future driver that spills |
| `SECRETS_DIR` | `./secrets` | the host directory compose mounts at `/secrets:ro`, holding `ai-society-game.users.seed.json` (mode 600, never in the repo) |
| `RCLONE_CONFIG_DIR` | `./rclone` | the host directory compose mounts at `/etc/rclone`, holding `rclone.conf` and our OAuth client json; read only when `BACKUP_REMOTE` is set |
| `SERVER_MEM_LIMIT` | `1280m` | the world plus one snapshot image. `memswap_limit` equals it, which is the documented "this container never swaps": a tmpfs world must not be paged out to the disk it was moved off. Raised from `1024m` in session 99 because the server heap now needs the room below |
| `SERVER_NODE_OPTIONS` | `--max-old-space-size=1024` | the server's V8 heap, kept under `SERVER_MEM_LIMIT`. A lived world is a JSON document that expands several times its bytes when parsed; the Node default (512 MB) died on `JSON.parse` at boot (2026-12-02). The cgroup still owns the ceiling — this is not an unbounded heap |
| `BACKUP_REMOTE` | *(empty)* | the durable copy of the world: `gdrive:ai-society-game` on the hybrid host. Empty = the host's own disk **is** the durable copy and the mechanism is off — not degraded, off |
| `BACKUP_FALLBACK_HOST_DIR` / `BACKUP_FALLBACK_DIR` | `./backup` / `/fallback` | where a snapshot waits when the cloud is unreachable: a real disk (the SSD), never the tmpfs. Compose cannot see the host's paths from inside the container, so the two names differ by design. Since session 118 it is also where `VACUUM INTO` writes its **image** before the gzip: a second full copy of the world in the tmpfs doubled the resident cost of a snapshot, while on the disk it costs the heap nothing. Unset ⇒ the image goes beside the world, as before |
| `RCLONE_CONFIG` | `/etc/rclone/rclone.conf` | the config path **inside** the container |
| `BACKUP_SNAPSHOT_SECONDS` | `900` | `VACUUM INTO` + gzip + upload, in real seconds. This is the loss window of the machine. 96 snapshots a day of a 64 MB world are ~790 MB gzipped 8.2:1 **sent**; what is *kept* is `BACKUP_KEEP_HISTORY` of them (~75 MB) |
| `BACKUP_KEEP_LOCAL` | `3` | snapshots kept beside the live database, in RAM (they are what a corrupt download falls back to) |
| `BACKUP_KEEP_HISTORY` | `3` | snapshots kept in the cloud's `history/`. What makes a poisoned `latest` recoverable. **Clamped to `WORLD.SNAPSHOT_HISTORY_MAX` (3) in code**, not in the environment: a configured `24` is refused, and the ceiling is the owner's instruction of 2026-12-02 after twenty-four generations filled the Drive |
| `BACKUP_RETRY_SECONDS` / `BACKUP_RETRY_MAX_SECONDS` | `60` / `900` | a snapshot the cloud refused is offered **again** after this wait, the wait doubling on every refusal up to the ceiling and reset on the first success — the same frozen image, no second `VACUUM INTO`. `403 rateLimitExceeded` clears in a minute, and a quarter of an hour of the world should not sit unbacked meanwhile |
| `BACKUP_BWLIMIT` | *(empty)* | an upload ceiling (e.g. `2M`) so the snapshots do not eat a household uplink |
| `USERS_SEED_FILE` | *(none)* | `scrypt$…` hashes for the two seed accounts, **outside the repo** |
| `PORT` / `HOST` | `8080` / `0.0.0.0` | server bind |
| `LITELLM_BASE_URL` | `http://192.0.2.11:4000/v1` | the single exit point to the models: the deploy host's **published** port, which resolves both from the game network and from the host. Never a container alias (`litellm:4000`) and never a name that does not resolve (`gateway.internal:4000`) |
| `LLM_BLACKLIST_BASE_MS` | `30000` | the first sentence of a sick model; every further offence doubles it |
| `LLM_BLACKLIST_MAX_MS` | `43200000` (12 h) | the ceiling of a chronic offender; `synthetic/*` keeps its own 60 s pause |
| `LLM_BLACKLIST_FORGIVE_MS` | `3600000` (1 h) | how long a model must answer without one failure before it earns a strike back |
| `LLM_ATTEMPTS_PER_ASK` | `8` | attempts of a single question — a *ceiling* on how many ids one question may spend. Since session 68 the walk is **one group at a time, in the written order** (a group is a provider: `openrouter/free`, `ollama-cloud/*`, `groq/*`, `gemini/*`, `synthetic/…`), so every model a provider has behind its `*` is asked before the next provider is turned to. Two guards keep the end of the chain reachable: the ceiling bounds the surface, and **the last group is always asked once**, even when the ceiling was spent before the walk got there |
| `LLM_ASK_DEADLINE_MS` | `90000` | how long one question may spend on the network before it reports a `deadline`. **Divided between the group being walked and the groups behind it**: an attempt is cut at its share of the clock still ahead, so no single id can spend the deadline alone and the last group is handed what is left. A one-to-one line asks 45 s itself (`PLAYER.SPEAK_ANSWER_DEADLINE_MS`) |
| `LLM_GROW_STEPS` | `2` | how many times a **truncated** answer is re-asked with more room. A truncation is the request being too small, never a sick model: it costs no health and no blacklist. One step was not always enough (a reasoning model needed 2 000 tokens to say one sentence) |
| `LLM_GROW_CEILING_TOKENS` | `4096` | the most room that re-ask may ask for — the same ceiling the save schema puts on the configured budget. The room a grown answer actually needed is **remembered** (`grownFloor`), so the next question of the same shape starts there instead of paying for the same discovery |
| `LLM_GROW_MIN_MS` | `8000` | the least time left for a *grow* — re-asking a truncated model with more room — to be worth sending. Below it the truncation is simply that model's answer to that question: the walk moves on, and no fault is written against a model that was never sick (session 63) |
| `LLM_UNFIT_BASE_MS` | `600000` (10 min) | how long an id that answered a chat completion with `400`/`404`/`413`/`422` is left alone. It is a **capability** verdict, not a blacklist: every further refusal doubles it, the ceiling is `LLM_UNFIT_MAX_MS`, and one good answer wipes it. Measured: four of the eleven ids behind `groq/*` cannot serve a chat completion at all (session 60) |
| `LLM_UNFIT_MAX_MS` | `86400000` (24 h) | the ceiling of that rest |
| `LLM_REASONING_FLOOR_TOKENS` | `600` | the room a model is given on the second try when it was cut off in the middle of its thinking (`finish_reason: length`): a truncation is a small request, not a sick model |
| `LLM_FAST_RESERVE_PER_MINUTE` | *(computed)* | questions of the window the fast chain keeps for itself, so the band's will cannot empty the minute a person is waiting in; computed as 40 % of `LLM_BUDGET_PER_MINUTE` and **zero below 6/min**, where a tiny window is already all room |
| `LITELLM_API_KEY` | *(empty)* | **empty = the engine asks nobody**: the reflex layer is the whole mind and the game is identical. The panel stores an edited key encrypted with `APP_SECRET`, never returns it, and the environment stays the fallback |
| `LLM_TIMEOUT_MS` | `30000` | per attempt, before the model is counted as a failure; a single attempt is also cut at its share of the question's clock (and never below `ATTEMPT_FLOOR_MS`, 1.5 s). 12 s was under the latency this deployment actually has: 1–3 s a healthy fast provider, **5.6–15.9 s** `synthetic/syn:small:text` (measured across the day), 10–20 s a merely slow provider (sessions 60 and 63) |
| `LLM_BUDGET_PER_MINUTE` | `12` | questions per real minute; a budget of the engine, never of the world |
| `LLM_MAX_TOKENS` | `700` | ceiling of one answer: the floor that leaves a reasoning model something to say |
| `LLM_CHAIN` | `openrouter/free,ollama-cloud/*,groq/*,gemini/*,synthetic/syn:small:text\|synthetic/syn:small:vision` | the primary chain, from the constitution: **one provider per group, groups `,` tried in that order**, models inside a group `\|` ordered by their measured record (most answers first) with the shuffle breaking ties. `provider/*` is a **surface** — every chat-capable model the gateway catalogue serves behind that provider, all of them tried before the next provider is opened; a failing model is benched alone, never its provider (session 68; a stored chain of an older shape is migrated once at boot, `RETIRED_CHAINS` / `RETIRED_FAST_CHAINS`) |
| `LLM_CHAIN_FAST` | `openrouter/free,ollama-cloud/*,groq/*,gemini/*,synthetic/syn:small:text` | the one-to-one chat chain: the same providers in the same order, ending at the small text model, because a person is waiting for the line |
| `LLM_CHAIN_VISION` | `openrouter/free,ollama-cloud/*,groq/*,gemini/*,synthetic/syn:small:vision` | the chain of a question that carries an **isometric crop of the map**: a surface contributes only the ids the gateway declares vision-capable, and `syn:small:vision` is the guaranteed fallback. If it fails too there is no answer and the caller's deterministic rule speaks |
| `LLM_HEADERS` | *(none)* | extra request headers as JSON. `Cache-Control: cache` is **always** sent, added after these, and cannot be removed |
| `LLM_MODEL_CONFIG` | *(none)* | JSON `{"model":{"baseUrl":…,"apiKey":…}}` for a model that does not live behind the same gateway. A key is address-bound: the gateway's `LITELLM_API_KEY` is **only** sent to `LITELLM_BASE_URL`; another endpoint carries its own key or none. A provider key saved in the panel belongs to the endpoint, so every model behind it is addressed with it. An empty key (`""`) means *send no `Authorization` header* (session 38) |
| `MASTER_ADMIN_EMAIL` | `owner@example.com` | the one account that owns the game's own configuration. Everything else is a world's administration |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_NAME` | *(empty)* | the first of the two accounts a **fresh** world is bootstrapped with: the admin who owns the initial world. Empty = the documented placeholder `owner@example.com` / `owner`. They are configuration, not code — one repository, many deployments — and bootstrap is idempotent: naming them never renames, re-roles or reprovisions an account that already exists. The placeholders are a **first boot** default: a database that already holds users and no `SEED_*` named gains no placeholder account |
| `SEED_MEMBER_EMAIL` / `SEED_MEMBER_NAME` | *(empty)* | the second seed account: the member who is granted access to the initial world. Empty = `member@example.com` / `member` |
| `SEED_MEMBER_LEGACY_EMAIL` | *(empty)* | an address the member account was once created under. If a row still carries it, bootstrap **adopts** it — renames it in place, same id, same password hash, same role, same membership — instead of creating a second account. Empty = nothing to adopt |
| `MCP_ENABLED` | `0` | the optional MCP gateway (`packages/mcp`). `0` = no client is constructed, no call is made and the game is **identical** (the documented "gateway off"). With `0` the backup's warnings stay in the process log |
| `MCP_GATEWAY_URL` | `http://127.0.0.1:8813/mcp` | the streamable-HTTP endpoint, **path included**. The deployed gateway is reached by its published address, like LiteLLM. `/api/status` shows it with credentials and query stripped (`safeUrl`), never the token |
| `MCP_GATEWAY_TOKEN` | *(empty)* | sent as `Authorization: Bearer …`. Never written to a snapshot, a log line or `/api/status` |
| `MCP_ALLOWLIST` | *(empty)* | the tool set is a deployment decision: a name not here is refused **before** a request is made. `.env.example` ships `send_message`, which is what this deployment's gateway calls its notification tool |
| `MCP_TIMEOUT_MS` | `5000` | one request, before it is aborted. The client schedules nothing: this bounds a call, it does not drive the world |
| `MCP_RETRY` | `1` | extra attempts for a **read** (`tools/list`, the handshake). An **act** (`tools/call`) is sent once whatever this says: a dropped connection may already have delivered it and a duplicate is invisible to the world |
| `MCP_BREAKER_FAILS` / `MCP_BREAKER_BASE_MS` / `MCP_BREAKER_MAX_MS` | `2` / `30000` / `300000` | consecutive transport failures that open the breaker, the first sentence and its ceiling (doubling per re-opening, with jitter). Half-open re-entry needs **two** answers to close it; a refusal by the gateway is counted, a refusal by the tool is not |
| `MCP_CACHE_MS` | `60000` | how long a **fact** (`tools/list`) stays cached. An act is never cached |
| `MCP_NOTIFY_TOOL` | `send_message` | the tool an admin alert goes through. An operator discovery path is `listTools()`; the allowlist still has the last word |
| `MCP_ALERT_COOLDOWN_MS` | `21600000` (6 h) | the same warning stays quiet this long after it was sent once: a backup that retries for an hour is one line, not ninety |
| `WORLD_STALL_SECONDS` | `60` | real seconds an **unpaused** world may hold the same tick before it counts as stalled, clamped to `[5, 86400]` (`apps/server/src/stall.ts`). A save, a `VACUUM INTO` and a garbage collection all fit inside the default with room to spare, while a wedged ticker is named in a minute. A **paused** world never alarms: the pause is legitimate state and the admin may hold it for hours. It is real-time bookkeeping of the process — not state of the world, never in the snapshot, the digest or a replay |
| `WORLD_SPEECH_LANG` | `it` | the language the people of the world are **heard** in, when they are heard at all: it is the language of the words a model writes for an exchange between two inhabitants and of the bodies' silent descriptions. `en` is the only other value. A conversation is stored **once** — it is a fact of the world, not a property of the viewer — so this is a deployment setting like the seed, not a UI preference. The world's own invented words are never translated |

`data/` is owned by uid 1000 because the server container runs as `node`.

---

## The progress of the world (two endpoints, one clock)

A process that answers is not a world that moves. `/api/health` says the process
and its database reply; `/api/status` says what the world is doing. Since session
154 both also say **whether the tick is advancing**, from one watch per world
(`apps/server/src/stall.ts`) fed by the tick itself:

| Field | Where | Meaning |
| --- | --- | --- |
| `stalled` | `/api/health`, `/api/status → stall` | the world is **unpaused** and has held the same tick for `WORLD_STALL_SECONDS` |
| `cadenceMs` | `/api/status → stall` | the tick cadence the age is read against (`tickIntervalMs()`, 250 ms by default) |
| `thresholdSeconds` | `/api/status → stall` | the threshold in force, i.e. `WORLD_STALL_SECONDS` |
| `unmovedSeconds` | `/api/status → stall` | real seconds since the tick last moved; **0 while the world is paused** |
| `stall` | `/api/status` | the four fields above, or `null` when the process holds no live world |

The watch is real-time bookkeeping of the process, and deliberately **not**
simulation state: it never enters the snapshot, the digest or anything the
simulation reads, because the world's clock is simulated time and a wall clock in
the world would break a replay. On its own timer — never inside the loop whose
silence it watches — the server writes **one line per episode**: a warning when a
running world holds its tick past the threshold, an info line when it moves again,
and nothing at all while a world is paused. The host probe
(`scripts/host/world-watch.sh`, `docs/ops/game-host.md` §4) reads the same fields
and turns "it answers" into three states: **down**, **stalled**, **up**.

---

## Scale parameters (single source of truth)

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
| `ECOTONE.RADIUS_TILES` | `1` | the window a biome boundary is *drawn* over (`packages/world/src/ecotone.ts`): the 3 × 3 the chunk's halo carries, so a tile on a chunk edge is mixed over the same nine world positions its neighbour sees. Widening it costs a wider halo on every chunk; it bounds a smoothing window, never the state (session 107) |
| `JOURNAL_TAIL_ENTRIES` | `128` | the tail of the decision journal a runtime keeps **in memory** (`WORLD`). The table is the record and is never truncated; a boot reads the last 128 entries and folds the rest into the digest in pages of 64 rows, so a boot's memory is a function of this number and never of the age of the world (session 108: 12 967 entries and 276 MB read whole put the container past its 1.28 GB cgroup). It bounds the process, never the state |
| `JOURNAL_RECLAIM_ROWS` | `512` | rows of the decision journal one save may **rewrite** from the plaintext form a world written before session 134 has to the gzip session 134 writes (`WORLD`). A storage budget, never a limit on the record: SQLite never shrinks a page by itself, so the history gets lighter only if it is rewritten, and only the backup's `VACUUM INTO` turns the freed pages into a smaller file. Behind a cursor that is a row of `settings` (`journal.reclaim.cursor.<world>`), so a boot resumes instead of rescanning the record, and a row a gzip cannot shrink is passed over once (session 136) |
| `JOURNAL_RECLAIM_MS` | `120` | the wall-clock ceiling of one such pass (`WORLD`): the pass runs inside a save, on the thread that also steps the world, and commits what it did when the clock runs out, the cursor moving to the last row examined (session 136) |
| `CHRONICLE_PAGE_ROWS` | `100` | rows of the chronicle one response carries (`apps/server/src/app.ts`, clamped at the store's own 500). A **budget of a payload**, like a chunk or an atlas, never a limit on the record: the reader walks the rest with the cursor (`?before=`, the oldest row shown, exclusive), and `total`/`hasMore` are answered by the store, so a page that is the size asked is not mistaken for the end of the world's history (session 109) |
| `WILL_PAGE_ROWS` | `25` (max `100`) | decisions one `/api/admin/will` page carries (`apps/server/src/app.ts`), the same budget class as the chronicle page: the record is `decision_journal` and is never cut, the cursor is `?before=` (the oldest `seq` shown, exclusive), `page.total` is the table's length and `page.inMemory` the tail the runtime holds. The live head (entries since the last save) is merged into the first page so the panel is never stale between saves (session 110) |
| `CLIMATE_PAGE_ROWS` / `CLIMATE_SCAN_PAGE` | `200` (max `500`) / `500` | climate events one `/api/world/climate` page carries and rows one internal read of the summary folds at a time (`apps/server/src/climate-history.ts`, session 184). The summary always covers every climate event the chronicle holds; the events list walks the record with the chronicle's cursor (`?before=` the oldest id shown, exclusive), `?kind=` narrows the page to one climate kind (`rain`, `snow`, `storm`, `fog`, `clear`, `frost`, `heat`, `wind`, `flood`, `drought`, `climate`), and `page.total`/`page.hasMore` are answered by the store. Both are payload budgets, never limits on the record; the summary's memory is the scan page, not the age of the world |
| `ERA_SCAN_PAGE` | `500` | rows of the chronicle one internal read of the era history folds at a time (`apps/server/src/era-history.ts`, session 185). The chronicle is never cut: `eraHistoryOfStore` walks it with the store's cursor and keeps only the compact marks needed to rebuild lineage depth and the holders of each idea, so a page is a read budget and the eras are not capped. `GET /api/world/eras` serves the fixed `ais-era-history/1` document (provenance, one record per generation-born era, totals) and `?download=1` names the export file; the era label counts only the world's own recorded lives, ideas, losses, returns, foundings and partings |
| `/api/world/peoples` (no tunable) | — | the groups of living people and what each holds, read off the state — the fixed `ais-peoples/1` document (`apps/server/src/peoples.ts`, session 186, S7 issue #13): provenance `world` / `seed` / `source: 'state'` / `tick`, one profile per open `People` with living holders (the winning word per signature, `distinctWords`, the idea signatures, practices, open settlements and raised structure kinds) and one pair record per unordered pair (`namedAlike`, `namedDifferently`, `wordsOnlyA/B`, `lexiconDiffers`, the idea / practice / raised-kind differences, `doingDiffers`, `differs = lexiconDiffers && doingDiffers`), with `distinguishable` counting the open peoples that differ from every other open people in both coordinates. `?download=1` names `ais-peoples-<seed>-<tick>.json`. It has no threshold, no cap and no state field: the reader walks the state per request and writes nothing |
| `HYDRO_CELL_TILES` | `8` | one flow cell |
| `HYDRO_BLOCK_TILES` | `512` | hydrology computation window |
| `HYDRO_WINDOW_TILES` | `1536` | window incl. margin, so upstream area is not cut |
| `LAKE_MIN_DEPTH_M` | `0.35` | below this a depression is not a lake |
| `LAKE_SHORE_REFINE_M` | `2.5` | the deepest a lake's rim may reach into a cell the coarse flood calls dry — a shore, never the foot of the cliff behind the lake (session 92) |
| `LAKE_BASIN_EPS_M` | `0.01` | two cells whose flood table agrees to within this are one basin: a water surface is flat, so a lake may only stand water in a cell of its own basin |
| `RIVER_ACCUM_CELLS` | `22` | catchment at which a stream is drawn as a river |
| `RIVER_MIN/MAX_WIDTH_TILES` | `1.7` / `4.2` | river ribbon width |
| `RIVER_BED_CARVE_M` | `1.6` | bed cut below the water surface |
| `SEA_BED_LIFT_M` | `22` | how much the sea's own deposit lifts its floor in deep water (session 82) |
| `SEA_BED_RUN_M` | `30` | the depth over which that deposit runs out; the spine near the shore is `1 − lift/run` of the relief's own |
| `SEA_BED_SHEET_MIN_M` | `0.25` | the thinnest sheet of sea water the world holds above its floor |
| `SPAWN_*` | see file | deterministic spawn search: radius 4800, step 96 tiles, water ≤ 100 tiles and reachable, mountains ≤ 420 tiles, 18–30 °C, 2–110 m, slope ≤ 1.6 m/tile, **every tile within `SPAWN_DRY_RADIUS_TILES` (9) dry** so no member of the band wakes in the water (session 92), < 30 % steep ground |
| `REAL_SECONDS_PER_DAY` | `600` | one simulated day at 1× lasts **ten real minutes** — 25 real seconds per simulated hour (session 174, D89: one real second is 144 simulated ones) |
| `TICK_INTERVAL_MS` | `250` | server tick cadence, shared so server and UI derive the same live-speed ceiling (`maxLiveSpeedFor`) |
| `SPEED_PRESETS` / `MAX_SPEED` | `1, 2, 4, 8 … 524288` / `524288` | the observation ladder (20 rungs, doubling); the API schema accepts `0.25 … MAX_SPEED` and the UI dropdown offers the rungs this host can live. A rung is a *request*: the world answers it with the fastest one it can live (`maxLiveSpeed`, session 83) |
| `BAND_SLICES_MAX` | `8` | physiology slices the band may live in one tick — the pace a tick can pay for a body's life |
| `BAND_MINUTES_PER_TICK` | `16` | the most simulated time one tick may advance the calendar (`BAND_SLICES_MAX × BODY.MAX_STEP_MINUTES`): the one clock never runs ahead of the people. At the 250 ms tick and the ten-minute day this makes **16×** (9.6 min a tick) the fastest rung a host lives — 26.67× is the ceiling — and 524288× is stored as 16× |
| `BAND_` outcomes | — | `world.band` publishes `atMinutes`, `lagMinutes` and `skippedMinutes`; all three are 0 since session 83 — a non-zero `skippedMinutes` now means a misconfigured tick interval, not a fast-forward |
| `SIM_MINUTES_PER_REAL_SECOND` | `2.4` | pace of the clock at 1× (`1440 / 600`), the tick derives its fraction from it (0.6 simulated minutes per 250 ms tick at 1×) |
| `MINUTES_PER_DAY` / `DAYS_PER_YEAR` | `1440` / `365` | open calendar, 64-bit-safe |
| `SYNODIC_MONTH_DAYS` | `29.530 588` | moon phase |
| `WEATHER_FIELD_SCALE` | `0.0011` | spatial scale of the humidity field |
| `WIND_MAX_MPS` | `26` | gale ceiling |
| `PRECIP_MAX_MM_H` | `28` | storm ceiling |
| `FOG_HUMIDITY` | `0.74` | fog onset (raised with temperature) |
| `SOIL_MOISTURE_TAU_HOURS` | `18` | memory of the soil water used by the drought detector |

Bodies (`packages/world/src/params.ts` → `BODY`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `BAND_SIZE` | `18` | the band the world starts with — a starting population, not a cap |
| `AGE_MIN/MAX_YEARS` | `2.5` / `56` | the ages drawn for that band (children included: they are bodies too) |
| `ADULT_AGE_YEARS` | `16` | below it a body grows: a child has a bigger head and shorter limbs |
| `HEIGHT_AT_BIRTH_M` / `ADULT_HEIGHT_M` | `0.5` / `1.64 ♀ · 1.77 ♂` | growth curve, ± `ADULT_HEIGHT_SPREAD_M` 0.06 per individual |
| `ADULT_MASS_KG` | `62 ♀` / `76 ♂` ±`8` | mass follows height; area scales as (mass/70)^(2/3) |
| `LIFESPAN_YEARS` | `62–88` | drawn per individual; a range, never a constant |
| `BMR_KCAL_PER_KG_DAY` | `24` | basal rate; `ACTIVITY` idle 1.25, walk 2.4, work 2.9, sleep 1.02 |
| `GLYCOGEN_KCAL_PER_KG` / `FAT_KCAL_PER_KG` | `30` / `950` | the two stores; fasting eats glycogen, then fat |
| `WATER_CAPACITY_L_PER_KG` | `0.052` | body water; `WATER_LOSS_L_PER_KG_DAY` 0.036 before sweat |
| `DRINK_L` / `SWEAT_J_PER_L` | `0.45` / `2.4 MJ` | one drink, and the energy a litre of sweat costs |
| `TARGET_CORE_C` | `37` | core temperature is state: shivering, sweating, vasoconstriction |
| `COLD_SEEK_BELOW_C` / `HOT_SEEK_ABOVE_C` | `36.2` / `38.1` | the thresholds that make a body look for shelter or shade |
| `DRY_LOSS_W_PER_K` / `WIND_COUPLING` / `SHELTER_WIND_CUT` / `SHELTER_MIN` | `6.5` / `0.11` / `0.85` / `0.28` | the one dry-loss formula: watts per kelvin of skin-to-air difference, the factor the wind multiplies it by (`w = 1 + coupling × wind^1.15`), the fraction of the wind a lee of full `shelter` breaks, and the `ground.shelter` a body needs before it is out of the wind |
| `WIND_MEASURE_MINUTES` | `720` | the time constant of `Body.windKcal` — the heat the moving air takes from a body, kcal per simulated day, held as a race over half a day (a shivering night and a moving afternoon). It is the burden a lee is proposed from (`windPaysForALee`, against `heapLabourKcal` over `STRUCTURE.LEE_TRIAL_DAYS`), so the question and the trial that judges it share one yardstick |
| `CORE_DEATH_LOW_C` / `CORE_DEATH_HIGH_C` | `30` / `42.5` | the core temperature a body does not come back from |
| `THIRST_BELOW` / `HUNGER_BELOW` | `0.7` / `0.45` | needs as fractions of capacity |
| `DRINK_FILL_BELOW` | `0.98` | a body on its feet at a bank drinks its fill (`decide`, reflex 1b): it stays at the water until its store is this full, a draught of `DRINK_L` every `DRINK_MINUTES`. Just below 1 because the two minutes between draughts take a sip of the store. Under the ten-minute day one draught is about a dozen tiles of walking, so a body that left the bank the moment it was no longer below `THIRST_BELOW` turned back from anything farther (session 174) |
| `HYPOTHERMIA` / `HYPERTHERMIA` / `DEHYDRATION` / `STARVATION_DECLINE_PER_H` | `0.02` / `0.03` / `0.02` / `0.006` | health lost per hour in each failure mode |
| `WALK_MPS_REAL` | `1.35` | a person's pace in **real** metres per second at 1×; `WADE_SPEED` 0.5 through `WADE_DEPTH_M` 1.1 |
| `WALK_MPS` | `1.35 × 600/86400` = `0.009 375` | the same pace in the world's own time (a day is ten real minutes): still 1.35 m per real second on screen, and ~810 m (202 tiles) per simulated day (D89) |
| `CLIFF_STEP_M` | `6` | a step higher than this is a cliff, not a slope (6 m over a 4 m tile = 56°) |
| `SLOPE_SLOWDOWN` / `SLOPE_MIN_SPEED` | `0.55` / `0.25` | snowballing cost of a climb |
| `STUMBLE_SLOPE` / `STUMBLE_CHANCE_PER_METRE` / `STUMBLE_INJURY` | `1.15` / `1.975e-5` / `0.22` | a steep walk can hurt: chance per **metre walked** on broken ground (`0.0016 / (1.35 × 60)`, one fall every 50.6 km), independent of the length of the day (D90) |
| `FORAGE_KCAL_PER_PRODUCTIVITY` / `FORAGE_WATER_L` | `1400` / `0.08` | what an hour of gathering yields on this ground |
| `SCAN_KCAL_PER_TILE` | `1750` | how much expected meal buys one tile of extra walking when the reflex chooses where to work: the single currency in which plants (`productivity × FORAGE_KCAL_PER_PRODUCTIVITY`) and game (`world's game × CATCH_CHANCE`) are weighed. One currency, one number for what a step of walking costs — the replacement for a game-only bonus measured wrong in session 123 (it reached 1.5 where all plant productivity bought 0.8, so a hare outranked a meadow five to one; re-measured after the rewrite, the conception date did not move, so the rank was a defect of its own and not the cause of the day-110 one) |
| `MASS_AT_BIRTH_KG` / `MASS_HEIGHT_EXPONENT` | `3.3` / `2.2` | mass at birth, and the allometric curve that carries it to the adult mass |
| `FERTILE_FROM_YEARS` / `FERTILE_TO_YEARS` | `13` / `45` | the fertile span of a body's own clock (a range, drawn per body) |
| `CYCLE_DAYS` / `OVULATION_DAY` / `OVULUM_VIABLE_DAYS` | `29.53` / `14.5` / `1.5` | the cycle is counted from the body's own `bornAt`, never from a global calendar |
| `MATING_DISTANCE_TILES` / `CONCEPTION_HAZARD_PER_H` | `2.2` / `0.006` | company: per-hour hazard while a fertile man is within reach (deterministic `hash4`) |
| `CONCEPTION_MIN_RESERVE` / `CONCEPTION_MIN_HEALTH` | `0.22` / `0.6` | a body too thin or too hurt does not conceive |
| `GESTATION_DAYS` / `WEAN_DAYS` | `280` / `730` | pregnancy, and the age up to which a child nurses. `WEAN_DAYS` is also the **ceiling** of the mother's amenorrhoea, not its length (session 129) |
| `PREGNANCY_KCAL_PER_DAY` / `BIRTH_KCAL` / `BIRTH_WATER_L` | `300` / `1200` / `0.5` | what carrying and delivering cost the mother |
| `LACTATION_KCAL_PER_DAY` / `LACTATION_WATER_L_PER_DAY` / `NURSING_RANGE_TILES` | `520` / `0.8` / `3` | what **one** nursing child draws in a day at most, paid out of the mother's own stores (a body nursing two eats for two, it does not make milk from nothing) |
| `LACTATION_PREGNANCY_FLOOR` | `0.2` | the fraction of a day's milk a mother still gives her **older** child near term once she has conceived again: `milkYield` runs linearly from 1 at conception to `0.2` at `GESTATION_DAYS` (520 → 312 → 104 kcal/day), so the pregnancy/lactation overlap is priced by the body, never by a fertility constant (session 130) |
| `AMENORRHOEA_MIN_DAYS` / `AMENORRHOEA_RESERVE` | `365` / `0.55` | when a nursing body's cycle returns: after this many days of nursing **and** once her own fat reserve is back above this fraction of its capacity. The body, not a calendar, ends the amenorrhoea — a thin mother waits for the weaning (`WEAN_DAYS`), a well-fed one can conceive again before the first child is weaned (session 129; measured in MEASURE.md, `cycleBack` / `amenorrhoea`) |
| `CARRY_UNTIL_DAYS` / `CARRY_OFFSET_TILES` / `CARRIED_EXPOSURE` | `365` / `0.35` / `0.2` | a body that cannot walk is in its mother's arms: where she stands, out of wind and sun, losing heat through 20 % of its skin |
| `INHERIT_REGRESSION` / `INHERIT_HEIGHT_SPREAD_M` / `INHERIT_MASS_SPREAD_KG` / `INHERIT_TRAIT_SPREAD` | `0.45` / `0.045` / `5` / `0.16` | heredity pulls toward the mean and draws the rest |
| `HUDDLE_W` / `HUDDLE_MAX` / `HUDDLE_DRIVE_K` | `110` / `330` / `6` | warmth from neighbours, area-scaled, flowing only while the body's skin is colder than theirs |
| `HUDDLE_COVER` | `0.35` | the share of its skin a body in a full huddle does not lose heat through: the skin that touches another body is not exposed to the air. This, not the conduction above, is what keeps a naked band alive through a cold night (session 29) |
| `FAT_FROM_SURPLUS` | `0.85` | the share of a meal that does not fit in the glycogen store and is laid down as fat — the only way a fat reserve ever grows |
| `SHARE_REACH_TILES` / `SHARE_RECEIVER_BELOW` | `2.6` / `0.3` | a meal is divided at the patch it was picked on when another body stands this close and its own store is under this fraction: the first exchange of matter between two adults (session 100). The receiver's need is read from the body layer's own store, never a label |
| `SHARE_CREDITOR_BELOW` | `0.45` | the store fraction under which a body this one **owes** takes a share: a debt is an account, so the creditor is a mouth at the body layer's own hunger instead of waiting to be failing (session 102). Above `SHARE_RECEIVER_BELOW` it is handed **at most what is owed**, never a gift, only by a picker that is not itself failing, and it never overtakes a hungrier body |
| `SHARE_FRACTION` / `SHARE_MAX_KCAL` / `SHARE_MIN_KCAL` | `0.5` / `400` / `40` | the part of a picked handful that goes to the other body (half), the most one meal hands on (400 kcal) and the least worth the act. They bound **one transfer**, never how many shares, bodies or meals exist |
| `SHARE_TRUST_REFERENCE_KCAL` / `SHARE_EVENT_GAP_MINUTES` | `600` / `240` | the size of share that counts as one reference outcome on the bond, and how often the same pair may put a meal in the chronicle (one line per four hours) |
| `HAND_KCAL_MAX` / `HAND_KEEP_FRACTION` / `HAND_SEEK_TILES` | `800` / `0.5` / `24` | the food a body may carry in its **hands** for a debt it owes (`Body.handKcal`, in the snapshot and the digest), the part of a picked handful kept there, and how far a carrier will **walk** to bring it to the one it owes (session 113, session 116): at most the debt still standing, at most half the handful, at most 800 kcal; the creditor is sought only within 24 tiles, so a bandmate gone far is never a reason to abandon the ground a body lives on (0 disables the seeking, which is how the mechanism is measured against itself). A store, a share bound and a walk radius, never a cap on how many carriers or debts exist; what is carried is eaten by the carrier when it is failing or owes nobody living, and a corpse carries nothing |
| `APPETITE_RESERVE_FULL` / `APPETITE_MAX_BELOW` | `0.75` / `0.97` | appetite follows the reserve: at or above `APPETITE_RESERVE_FULL` a body eats under `FORAGE_PLAN_BELOW` only, and a body with no reserve eats while its store is still under `APPETITE_MAX_BELOW` |
| `STORE.MAX_KCAL` / `STORE.MEAL_KCAL` | `6000` / `600` | what a body keeps **beside itself** (`packages/world/src/params.ts` → `STORE`; `Body.storeKcal`, in the snapshot and in the digest) and the most it eats out of it in one step. A meal larger than the stomach and larger than the room left in the fat reserve is no longer destroyed: after the reserve has taken its share at `FAT_FROM_SURPLUS`, the rest is kept, up to 6000 kcal — a bundle two to three days of an adult's food, carried by the body, never a cap on the world (a hundred bodies keep a hundred bundles). A body under its own appetite (`appetiteBelow`) eats one meal out of the bundle before the step's metabolism is paid, so the food a good week left stands between it and a bad one (session 156) |
| `STORE.SPOIL_PER_DAY` / `STORE.SPOIL_REF_C` / `STORE.SPOIL_Q10` | `0.25` / `18` / `10` | what keeping costs: the share of a bundle the air takes in a day at 18 °C, doubling every 10 °C. The loss is charged on the same air the body already feels (`BodyEnvironment.airC`) and compounded over the step (`packages/world/src/store.ts` → `spoilKcal`), so a store through a frost lasts and a store through a heat wave does not — one law for the step, the sheet and the metric. What it cost is recorded on the body (`Body.storeSpoiledKcal`) and printed in the sheet (`Kept` / `Conservato`), because a cost that cannot be measured is a cost nobody paid (session 156) |
| `STORE.MIN_KCAL` / `STORE.GIVE_ABOVE` | `40` / `0.5` | the least a bundle is worth moving (a store of crumbs is not a store) and the share of `MAX_KCAL` a body keeps before it gives anything away: above half of what it can carry — 3000 kcal — and while it is not failing itself, it hands one meal to the emptiest failing body within `SHARE_REACH_TILES`, through `exchange`, and the `share` event carries `surplus: 1`. It is the first exchange the world has that a **surplus** caused, and it could not exist before session 156 because the surplus was thrown away. `MAX_KCAL: 0` is the control arm of the measurement (`--no-store`), not a mode of the game |
| `SKILL.GAIN_PER_ACT` / `SKILL.FORGET_HALF_DAYS` | `0.01` / `30` | the law of practice (`packages/world/src/skill.ts`; `Body.skills`, in the snapshot and in the digest): one completed act closes `GAIN_PER_ACT` of the remaining gap to full practice (`level += 0.01 × (1 − level)`, kept in [0,1]), and a level a body does not use halves every 30 days. Forgetting is read at the minute the skill is used, from the stored `{task, level, lastAt}` — nothing has to tick to take it back |
| `SKILL.YIELD_GAIN` / `SKILL.PLAN_THRESHOLD_GAIN` | `0.6` / `0.2` | what practice is worth: a practised gatherer's plant yield is multiplied by `skillFactor(level) = 1 + 0.6 × level` in `completeAction` and in the meal ranking of `scan` (at most **+60 %** at full level), and `decide` lets a practised body go gathering while still holding more reserve (`appetiteBelow + 0.2 × level`, capped at `APPETITE_MAX_BELOW`). A skill is keyed by the primitive act itself (`'forage'`) — no task catalogue, no name (session 157). Control arm: `--no-skill` in `scripts/measure-demography.ts` sets `SKILL.YIELD_GAIN = 0` (the pre-unit behaviour), dispatched with `measure-demography.yml` input `skill=keep|control`; `scripts/measure-skill.ts` measures paired yield in kcal/h with a 95 % CI |
| `INJURY_FAILS_ABOVE` | `0.45` | above this injury health drains; below it the body carries the bruise and heals |
| `DECISION_MINUTES` / `WANDER_MINUTES` / `SHELTER_MINUTES` / `FORAGE_MINUTES` / `DRINK_MINUTES` | `2` / `9` / `30` / `20` / `2` | the reflex clock, in simulated minutes |
| `SHELTER_MIN` | `0.28` | the shelter (0..1) a place must give for a body to count it as out of the wind: one threshold shared by the reflex (stop seeking) and by the proposed windbreak-rule (a heap below it is not worth a day of hands) |
| `MAX_STEP_MINUTES` | `2` | ceiling on one physiology step; the band is normally stepped by exactly the tick's advance (0.6 min at 1×, 9.6 min at 16×) |
| `STUCK_MINUTES` / `TRAVEL_LIMIT_MINUTES` / `ROUTE_RETRY_MINUTES` | `12` / `960` / `6` | a body that cannot get there gives the goal up. `TRAVEL_LIMIT_MINUTES` is derived from the ground, not fixed: `TRAVEL_LIMIT_TILES` 135 (what forty simulated minutes covered under the four-real-hour day) ÷ (`WALK_MPS` × 60 / `TILE_METRES`) = 960 minutes at the ten-minute day (session 174, D89) — at 40 minutes the reach would shrink to 5.6 tiles and a builder back from the bank would drop the heap it was raising |
| `ROUTE_NODES` | `2000` | bounded breadth-first search (a computation budget, not a limit on the world) |
| `SCAN_RADII` / `SCAN_BEARINGS` | `2…72` tiles / `12` | how far a body looks for water, food and shelter |
| `ARRIVE_TILES` | `0.35` | the radius at which a body **stands on** a place instead of near it: below half a tile, so the walk puts it into the tile it named. The walk and the arrival test read the same number — with `REACH_TILES` (1.3) they disagreed and a thirsty body stopped a tile short of the bank, drank from the aim point or from nothing, and died there (session 30) |
| `WATER_COVER_RADIUS_TILES` | `48` | one flood of the ground serves the whole band; `WATER_PATH_STEPS` 600 |
| `WATER_COVER_DISCS` | `8` | discs of walkable ground the water flood keeps (`WaterReach.discs`, oldest evicted first; `reach.floods` counts the floods actually computed). A cache of a pure function (seed, ground, centre, radius), never state and never a cap: one disc was enough while the band stood on one place, but the ten-minute day holds two places far apart and a body standing past the rim of the disc held re-flooded 9 409 tiles on every 2-minute decision — measured on seed 1234, session 174: 3 465 floods in 20 days, 83 s of the 91 s the band ran |
| `WATER_COVER_GROW_TILES` | `96` | how far the water disc grows when it comes up empty before a body is told it stands in a desert. A budget of the flood, not a property of the ground: 37 of 41 measured stranded places needed 49–96 steps (session 32). The cost is paid only where the small disc failed (0.66 s against 0.15 s at 48), and the wider field is kept for every body standing in it |
| `SENSE_CELL_TILES` | `8` | the weather the body feels is the weather field, sampled per cell |
| `TILE_CACHE` / `WEATHER_CACHE` / `LOCAL_CACHE` / `WATER_WITHIN_CACHE` | `24 000` / `4 096` / `8 192` / `8 192` | render/sampling caches: evictable, never state. `WATER_WITHIN_CACHE` holds the bounded answers of `BodyWorld.waterWithin` (a pure function of seed, ground and place; cleared when the ground shifts; session 174) |
| `PICK_SWEEP_MINUTES` | `60` | how often the eaten-ground list is swept of the marks that have grown back — a compaction, not a cap (session 50) |
| `EDIBLE_FOOD` | `0.16` | the standing productivity at or above which ground is worth stopping for: one number, read by the reflex that looks for food, by the policy's own `forage` verb and by `atWorkHere`, which ends a walk. Before session 51 it was the literal `0.16` written in three places |

**Flora** (`packages/world/src/params.ts` → `FLORA`, session 50). What grows on the ground, and what taking it costs the ground:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `TAKE_SHARE` | `0.35` | the share of what stands on a tile that one gathering act takes; applied to the part still there, so three passes leave a patch bare |
| `REGROWTH_DAYS` | `6` | days for picked ground to come back to what its biome can hold. Tuned on measured runs (`scripts/measure-ground.ts`, table in `params.ts`): 6 keeps the first month survivable on every seed tried while the ground under the band still thins to 0.53 of capacity; 12 and 20 buy more walking and start to cost lives of exposure, which is the knob a later session turns when a body can pay for its exposure |

**Fauna** (`packages/world/src/params.ts` → `FAUNA`, session 123). The consumers of the biosphere: no herd is stored, so these are the numbers of a *derived* population and of what it does to a body:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `TERRITORY_TILES` | `24` | tiles across one territory cell — the ground one herd lives on (≈ 96 m a side). The species and the herd size are read from the climate and productivity at the cell's **own centre**, filtered by the species' envelope, so two neighbouring cells can hold different animals and an ecotone shows in the fauna too |
| `CIRCUIT_TILES` / `CIRCUIT_HOURS` | `7` / `9` | the herd walks a slow Lissajous circuit of this radius around its cell centre, one full turn in this many hours: the animals stand where the minute puts them, deterministically, and nothing about a position is stored |
| `REFRESH_MINUTES` | `20` | how long the senses and the map keep the herd index they built before asking again — a cache of a pure function, refreshed at the pace a herd moves |
| `SENSE_GRID_TILES` / `BLOCK_CACHE` | `16` / `2048` | the block of ground one cached herd query answers for, and how many such blocks are kept (a cache: eviction costs a computation, never an animal) |
| `GRAZE_SHARE` / `GRAZE_TILES` / `GRAZE_FULL` / `GRAZE_MAX` | `0.42` / `1.7` / `8` / `0.6` | what a grazing herd takes from the ground cover at its feet (a herd of `GRAZE_FULL` takes `GRAZE_SHARE`), the radius it is felt within, and the most one herd can remove. Read by the body's forage, by the map that draws the plants down and by the fire that finds less fuel — one formula (`grazeLoss`), and it is the **present**: a meadow a herd has left is the meadow it is |
| `TAKE_SHARE` / `TAKE_MAX` | `0.12` / `0.6` | the share of a herd one take removes, and the most a take can remove from a herd with an animal to spare (a herd of one is taken whole: animals are counted whole and the record must match them) |
| `HERD_REGROWTH_DAYS` | `90` | days a taken herd takes to grow back, in a straight line — the same shape as a `PickMark`, and the mark is swept once it has grown |
| `CATCH_CHANCE` | `0.004` | chance per gathering act that a body with empty hands takes small game within reach. A hare is ~3 000 kcal and an act is 20 minutes, so ≈ 12 kcal per act: a real second source beside the plants, never a replacement for them (sized against the demography of session 122) |
| `MEAT_SHARE` / `KCAL_PER_KG_MEAT` | `0.6` / `1500` | what of an animal's mass is meat a body can use, and its energy: a take arrives in the hand to the calorie, never conjured |
| `WORTH_HUNT_KCAL` | `1000` | the standing game at which ground with no plants on it is still worth working: a body with empty hands will forage where a hare stands within a stride (a hare is ~3 150 kcal, so the floor is a little under a third of one animal). It is a **floor of the same sense** as `EDIBLE_FOOD`, not a bonus: without it the band stood beside a hare on picked ground and foraged nothing at all |
| `DANGER_RADIUS_TILES` / `CHARGE_PER_MIN` / `CHARGE_INJURY` | `1.8` / `0.00002` / `0.18` | within how far a disturbed grazer may charge, the hazard per body-minute per unit of its danger and per animal, and the injury a charge lays (an `injury` event, `cause: 'animal'`) |
| `THREAT_TILES` / `BITE_TILES` / `BITE_MINUTES` / `BITE_INJURY` / `FEAR_PER_MIN` | `14` / `1.3` / `240` / `0.22` / `0.015` | how far a predator is felt as fear, how close its bite lands, the minutes between two bites of the same herd on the same body, the injury of a bite (`bite: true` in the event) and the fear a body inside the radius carries per minute. Reflex only until a fauna policy exists — declared, not hidden |
| `DRAWN_MAX` | `6` | animals of one herd drawn at most. The **population** is the count every sense and every take reads and is never truncated; only the drawing is budgeted |

**Perception** (`packages/world/src/perception.ts` → `BODY`, session 11). The eye and the ear, never a social rule:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `SIGHT_TILES` | `24` | a person is a *readable* figure out to here (96 m): posture, a wound, a belly. Beyond it is a dot, and a dot is not evidence |
| `SIGHT_NIGHT_TILES` / `SIGHT_DUSK_DAYLIGHT` | `16` / `0.35` | the eyes reach this far at night (before any moonlight), and recover to `SIGHT_TILES` by this daylight |
| `SIGHT_MOON_GAIN` | `0.5` | what a full moon grants of the dark-to-day adaptation: sight is `16 + 8 × light`, where `light = max(sun, moon × 0.5)`, so a moon at the top of its arc reads a figure at 20 tiles and a new moon leaves 16 (session 34) |
| `SIGHT_EYE_FRACTION` / `LOS_CLEARANCE_M` | `0.93` / `0.6` | the eyes above the ground; a rise this far above the sight line is a crest |
| `LOS_CACHE` | `20 000` | sight lines already walked (a memo of a pure function: evictable, never state) |
| `CRY_HEAR_TILES` / `CRY_AUDIBLE` | `90` / `0.15` | sound goes over a crest: a distressed infant is heard 360 m away; below this loudness it is noise |
| `CRY_UNTIL_DAYS` | `730` | a body younger than this cries — it cannot yet say what is wrong |
| `CRY_HUNGER_SPAN` / `CRY_THIRST_SPAN` / `CRY_PAIN_SPAN` | `0.5` / `0.4` / `0.3` | the deficit at which the cry reads as hunger, thirst, pain |
| `ATTENTION_MAX` | `6` | how many bodies a mind holds at once (a capacity of the perceiver, never a limit on the world) |
| `SALIENCE_CRY_TILES` / `SALIENCE_KIN_TILES` / `SALIENCE_DISTRESS_TILES` | `60` / `25` / `12` | what outranks distance when attention is full |
| `PERSONAL_SPACE_TILES` | `0.16` | two bodies are inside each other closer than this (0.64 m, half a metre of shoulders); they push apart, and the push obeys the terrain |
| `NURSE_MINUTES` | `20` | how long a mother stays with the child whose cry she answered |
| `PERCEPTION_CELL_TILES` / `GRID_CELL_TILES` | `24` / `4` | cell of the grid the senses query (a valley) and of the one spacing queries (a metre) |
| `PREGNANCY_VISIBLE_DAYS` | `150` | after this the belly shows under a garment; before it, a pregnancy is invisible |

**Relations and affect** (`packages/world/src/relation.ts` → `BODY`, session 13).
The state that makes a perceived body a person, moved only by measured outcomes:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `BOND_WARMTH_REFERENCE_KCAL` | `63` | heat from about forty minutes of a full huddle (110 W for 2 400 s); one reference share of the gap per quantity |
| `BOND_TRUST_GAIN` / `BOND_AFFECTION_GAIN` | `0.25` / `0.35` | the share of the remaining gap one reference huddle closes in trust and in attachment |
| `BOND_RESENTMENT_EASE` | `0.5` | how fast warmth with a body wears down a grudge against it |
| `BOND_BLOCK_FEAR` / `BOND_BLOCK_RESENTMENT` | `0.06` / `0.12` | what one blocked way costs: wariness and a grudge (weighted by how squarely the body was pushed off its heading) |
| `BOND_BLOCK_MIN_TILES` | `0.01` | a push shorter than this is two bodies breathing, not a way blocked (40 mm) |
| `BOND_GRIEF_DISTRESS` | `0.45` | the distress of finding a body it knew dead, once (scaled by attachment) |
| `BOND_TAU_DAYS` / `BOND_DEAD_TAU_MULT` | `30` / `4` | forgetting: what nothing renews fades with this time constant; the dead fade four times more slowly |
| `BOND_FORGET_BELOW` / `BOND_FORGET_DEBT_KCAL` | `0.02` / `60` | below these a bond is forgotten and dropped — a mechanism of memory, never a cap on the world |
| `BOND_VIEW_MAX` | `6` | bonds the sheet lists; `BodyView.knows` reports how many there are |
| `BOND_CONTACT_GAP_MINUTES` | `30` | two outcomes closer than this are one occasion: a night is one night, not nine hundred steps |
| `BOND_PREFERENCE_WEIGHT` | `0.3` | how far a bond can move the choice of whom to huddle with, as a fraction of the search radius |
| `BOND_AVOID_ABOVE` / `BOND_FEAR_SPACE` | `0.35` / `2` | a body whose preference is below −this is passed over while another is in reach; a feared body is given up to three times a body's width in room |
| `BOND_DISTRESS_CONTACT_C` | `0.45` | a body in distress seeks contact this much earlier (K of core temperature) |
| `BOND_TALK_REFERENCE_MINUTES` | `10` | the minutes of company that count as one reference exchange for the bond: one whole conversation |
| `BOND_TALK_GAIN` / `BOND_TALK_AFFECTION` / `BOND_TALK_EASE` | `0.06` / `1.25` / `2` | the share of the remaining gap one reference conversation closes in **trust** (6 %), the multiplier of that share for **affection** (1.25 ⇒ ≈7.5 %), and how much faster it wears a **grudge** down. Less than a cold night in a huddle (25 % of trust) and far less than a life spent together: words are cheap, minutes are not — and the bond moves by the minutes, never by what was said |
| `BOND_SHARE_TRUST` / `BOND_SHARE_AFFECTION` | `0.1` / `0.06` | what a received meal buys, saturating, on the *eater's* bond, and measured on the whole meal whether it was a gift or a payment. Since session 102 the giver's bond moves too — its **debt** falls by the kcal the meal cancels (`exchange`), which is what paying a debt is |
| `TALK.RANGE_TILES` | `2.4` | how close two bodies must stand to hold a conversation (about ten metres: arm's reach and a half) |
| `TALK.MINUTES` | `10` | how long a conversation holds them: ten simulated minutes, after which they simply stop being in one |
| `TALK.CADENCE_MINUTES` | `10` | how often the world considers whether *anybody* is talking — **one** conversation at a time per world, so a band of twenty is not a chorus. It is the cost knob of the feature: one model call per cadence |
| `TALK.COOLDOWN_MINUTES` | `90` | after a conversation a body waits this long before it is drawn into another: people spend most of a day apart |
| `TALK.MIN_AGE_YEARS` | `3` | below this a body has no words to exchange yet: it is talked **to**, not with |
| `TALK.WATER_MIN` / `TALK.ENERGY_MIN` / `TALK.DISTRESS_MAX` | `0.45` / `0.35` / `0.45` | who is *comfortable enough* to talk: no conversation is opened with a body that is thirsty, out of fuel or in distress — and the hold is spent below every need in `decide`, so a body needed elsewhere walks away without a rule about leaving |
| `TALK.LEAVE_TILES` | `6` | how far the other one may drift before the conversation is simply over for this body (a hold is not a leash) |
| `TALK.TOPIC_SALIENCE` | `0.1` | the deficit or the gap between the two that is worth speaking about; below it the exchange is about knowledge, kinship, or the fact that they are standing there |
| `TALK.LINES_MAX` / `TALK.LINE_CHARS` | `3` / `240` | the shape of one exchange as the interface and the chronicle receive it: at most three lines, at most 240 characters each. A **budget of a payload**, never a limit on what people may say over a life |
| `TALK.READ_TILES` | `14` | how close the camera must be to **hear** a conversation: inside it the words are drawn as bubbles over the two heads, beyond it the map shows only the badge over each head. The difference between a rumour and a fact |
| `TALK.ANSWER_TOKENS` / `TALK.ANSWER_DEADLINE_MS` | `700` / `45 000` | room and clock for the one question a conversation asks. Past the clock the two stay silent and the exchange continues as what the body layer can see of it |
| `TALK.SEVERITY_FIRST` | `0.12` | the weight in the chronicle of the **first** exchange between two people — and the only exchange that is told: see session 69 |
| `MOURN.MINUTES` | `120` | how long a body stands by one of its own dead: two simulated hours, twenty real minutes at 1×. Every need ranks above it, so it never starves anybody |
| `MOURN.STAND_TILES` | `1.6` | how close the mourner stands (6.4 m — a body's length and a half), approached from its own side so several mourners spread around the body instead of piling onto it. The standing test is `STAND_TILES + ARRIVE_TILES` (1.95): the walk stops within `ARRIVE_TILES` of the standing point, so without the arrival radius the mourner stopped short and never turned to the dead (session 174) |
| `MOURN.DISTRESS` | `0.35` | the grief kept felt while it stands there. Under `TALK.DISTRESS_MAX` (0.45), so a mourner can still be spoken to |
| `HUDDLE_SHARERS` | `3` | whose skin the huddle heat is credited to: the nearest three, as the huddle term saturates at three |
| `DISTRESS_TAU_HOURS` / `FEAR_TAU_HOURS` | `3` / `6` | how long the hour a body has had stays in its mood |
| `DISTRESS_COLD_SPAN_K` / `DISTRESS_HUNGER_BELOW` / `DISTRESS_INJURY_SPAN` / `DISTRESS_SICK_SPAN` | `2.5` / `0.35` / `0.4` / `0.5` | the deficit of core temperature, glycogen, injury and health that is a whole distress |

**Places** (`packages/world/src/camp.ts` → `CAMP`, session 89). The place a band
holds is a record of the simulation, not a label: ground, minute taken, minute
left. Nothing else about it is stored (no name, no kind, no leader) — who is on
it is read off the bodies, and what it is called is the world's to invent.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `GROUND_RADIUS_TILES` | `20` | the ground a place is: the same radius as `BODY.HOME_RADIUS_TILES`, so "the place" and "the leash" are the same 20 tiles and cannot disagree |
| `SAMPLE_STEP_TILES` | `8` | sampling step over that disc (17 points): how much of the ground is read, never how much exists |
| `SEARCH_RINGS_TILES` | `26, 34, 44, 58, 76, 100` | how far a band looks for another ground, nearest ring first — a band walks only as far as it has to |
| `SEARCH_BEARINGS` | `16` | candidates per ring (22.5° apart), started at a bearing that is a hash of the place's id so not every camp in a world walks the same way |
| `SPENT_PICKED` | `0.55` | a ground is **spent** when this share of its standing forage has been eaten out. A measure of the eating, not of the biome: a thin untouched savanna is hard, not spent |
| `FRESH_PICKED` | `0.25` | a ground is **fresh** when at most this share is eaten: what a band is looking for when it sets out |
| `WATER_REACH_TILES` | `12` | a place must have water a body can **walk** to within this many tiles — asked of `BodyWorld.waterPath`, the same flood the bodies use |
| `HUNGRY_RESERVE` / `HUNGRY_SHARE` | `0.45` / `0.25` | `HUNGRY_RESERVE` is `BODY.HUNGER_BELOW`, the body layer's own hunger line, so a hungry body and a hungry band are one fact; a quarter of the holders hungry strains the place today (session 161: it was a literal `0.3`, a second lower line) |
| `PATIENCE_MINUTES` / `SPENT_PATIENCE_MINUTES` | `720` / `4 320` | how long a place may fail before the band sends somebody to look: half a day of hunger, three days of a ground eaten down — a hunger is an emergency, a spent ground is a season turning |
| `THIN_PATIENCE_MINUTES` | `4 320` | how long a ground **worn** (picked past `FRESH_PICKED`, still feeding everybody, not yet spent) must stay worn before the grown bodies with no small child in their care set out for a fresh ground: the same people holds both grounds, and the ones carrying a small child keep the worn one. The clock clears when the ground is fresh again or the place fails (session 172) |
| `EASE_MINUTES` | `1 440` | how long a strained place must feed its band again before the strain is over (one day, `Camp.calmSince`). Hunger comes and goes with the night's reserve: clearing the strain on the first calm hourly look made the patience unreachable (measured 400 days, gateway off, seeds 1234 and 7: longest failing spells 5.93 h and 8.93 h against 12 h of patience, while the spells bridged over a day apart ran 22–29 h). A strain now ends only after a whole day of calm; hunger that returns before it is the same shortage and the clock keeps running (session 161) |
| `REGARD_MINUTES` | `60` | how often the ground is read (kept as `Camp.regardedAt` in the state, because the band's clock advances in fractions of a minute and `tick % 60` is never even) |
| `RECONSIDER_MINUTES` | `360` | after a search that found nothing, the next look is six hours later — a dry horizon is not looked at twice an hour |
| `FOUNDING_LIMIT_MINUTES` | `4 320` | a body walking to another ground gives up after three days: an errand is not a wandering |
| `ARRIVE_TILES` | `1.5` | how close the walker must stand for the place to be taken |
| `BETTER_MARGIN` | `0.05` | the new ground must feed better than the old one by this share: a band does not cross a valley for a rounding error |
| `SPLIT_MIN_HOLDERS` | `4` | how many people it takes to make a new place. A place whose ground is failing only *some* mouths sends those (the hungry holders, the body that walked the errand, and the children of those who go) and keeps the old ground open for the fed — the world then holds more than one place at once. Fewer than this many goers, and the place moves whole as it always did: a floor on a founding, never on the state (session 119) |

**Settlement** (`packages/world/src/settle.ts` → `SETTLE`, session 160, S6 issue
#10). What a held place took of the country when it was founded: the measured
site the founders read before they walked there and the footprint of dry walkable
ground the place occupies, tile by tile with the terrain's own elevation level.
The numbers are geometry (how wide a survey and a footprint are), never a
judgement of what a good place is.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `SETTLE.SITE_RADIUS_TILES` | `12` | radius of the disc a site is surveyed on: the ground a band can know without walking further than it walks in a day |
| `SETTLE.SITE_STEP_TILES` | `4` | tiles between two survey samples; finer than the camp's step because the survey is what the founding records |
| `SETTLE.FOOTPRINT_RADIUS_TILES` | `6` | radius of the ground the settlement occupies: its footprint is the dry walkable tiles within it, each carrying the level the terrain gives it |

**Claims and grievances** (`packages/world/src/claim.ts`, `packages/world/src/conflict.ts` →
`CLAIM`, `PRESS`, session 162, S6 issue #12; session 163; session 164). The ground a held
place answers for, and how a take on ground both places claim becomes a relation between
two places: an occasion with a measured cause (the take, its calories on the pick mark)
and a loss, resolved by the ground itself (`exhausted`), by time (`quiet`) or by a place
leaving (`yielded`). A take on ground only another place claims opens nothing. The
overlap is measured on every integer tile the two discs share, dry and walkable only: no
sampling step, so a thin lens reads as the ground it is. A pair whose last grievance ended
`exhausted` rests for as long as its flora takes to grow back (`PRESS.REST_MINUTES`): a
take on the shared ground still wrongs the bodies close enough to see it, but no new
grievance opens between the same two places until the rest has passed (session 164). No
word for war, treaty or enemy exists in the engine, and no body is moved or hurt by the
mechanism — only given the gathering errand its own camp would give for food.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `CLAIM.RADIUS_TILES` | `20` (`CAMP.GROUND_RADIUS_TILES`) | radius of the disc a held place answers for, in tiles; the same leash the camp gives its own gatherers |
| `PRESS.REGARD_MINUTES` | `60` | how often a place in a grievance looks at the overlap it is over |
| `PRESS.SEND_EVERY_MINUTES` | `120` | how often each side is sent to work the overlap while the grievance lasts |
| `PRESS.ERRAND_MINUTES` | `180` | how long the errand to work the overlap lasts |
| `PRESS.QUIET_MINUTES` | `10 080` (7 days) | how long an overlap may go without a take before the grievance ends quietly |
| `PRESS.PEOPLE_QUIET_MINUTES` | `525 600` (1 year = `WORLD.DAYS_PER_YEAR × WORLD.MINUTES_PER_DAY`) | how long a record of wrongs between two peoples may go without a take either way before it closes `quiet`; a year, because the record must outlive the single overlap that opened it (session 166) |
| `PRESS.SPENT_PICKED` | `0.55` (`CAMP.SPENT_PICKED`) | share of the overlap picked out at which the grievance ends `exhausted` |
| `PRESS.REST_MINUTES` | `8 640` (6 days = `FLORA.REGROWTH_DAYS × WORLD.MINUTES_PER_DAY`) | how long after a grievance ends `exhausted` no new grievance opens between the same two places, while the spent ground grows back |
| `PRESS.MIN_ENERGY` | `0.45` (`CAMP.HUNGRY_RESERVE`) | least glycogen fraction a body must have before it is sent to work the overlap |
| `PRESS.WITNESS_TILES` | `8` | tiles from a take within which the wronged bodies of the other place feel it on their bond |
| `PRESS.WRONG_RESENTMENT` | `BODY.BOND_BLOCK_RESENTMENT × 0.5` | resentment raised in a wronged body by a full wrong, 0..1 |
| `PRESS.WRONG_TRUST` | `0.05` | share of trust a wronged body withdraws at a full wrong |

**Accords between two peoples** (`packages/world/src/accord.ts` → `ACCORD`, session 168,
S6 issue #27). A record between two peoples that laid their wrongs down: asked outside the
tick over the measured wrongs (the model or, with the gateway off, the reflex reading only
the minutes and kcal each side lost). While an accord stands the place-level grievance
between the two peoples sends nobody to work the overlap; the next take on the other's
ground breaks it, a fortnight without one keeps it, and a people gone ends it. No word for
a nation, a war or a treaty exists in the engine — the record holds only what the world
measured.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `ACCORD.CADENCE_MINUTES` | `720` (12 h) | simulated minutes between two looks at the wrongs between peoples for an accord to make |
| `ACCORD.MIN_MINUTES` | `2 880` (2 days = `2 × WORLD.MINUTES_PER_DAY`) | how long the wrongs between two peoples must have stood before the reflex lays them down |
| `ACCORD.MIN_LOSS_KCAL` | `20 000` | the least kcal each side must have lost to the other before the reflex lays the wrongs down |
| `ACCORD.LIFE_MINUTES` | `20 160` (14 days = `14 × WORLD.MINUTES_PER_DAY`) | how long an accord stands before it closes `kept` |
| `ACCORD.RETRY_MINUTES` | `10 080` (7 days = `7 × WORLD.MINUTES_PER_DAY`) | how long after an accord is broken the same two peoples may be asked again (`kept` and `ended` wait for a new take instead); the wait doubles with each further accord over the same wrongs laid down and broken, and a `kept` accord clears the count (session 179) |
| `ACCORD.MAX_RETRY_MINUTES` | `525 600` (365 days = `365 × WORLD.MINUTES_PER_DAY`) | the longest wait between two questions over the same wrongs that keep being laid down and broken (a year, the span after which a record of wrongs itself falls quiet) |
| `ACCORD.ANSWER_TOKENS` | `160` | room the answer to the accord question is given, in tokens |
| `COHORT.WATCH_TILES` | `120` tiles | how far a held place must lie from the world's current place (the open place with the most living holders, `currentCamp`) before its people are a cohort, lived at the cohort clock (S7, issue #13). Past the last ring a place is searched on (`CAMP.SEARCH_RINGS_TILES` ends at 100), so a fresh split ground is the band's own neighbourhood and stays at full frequency; only a people that drifted past it is a distant cohort. No body is removed, merged or truncated, and a body back within the radius is lived at full frequency again from the next slice |
| `COHORT.SLICE_MINUTES` | `0` simulated minutes | the slice a cohort's bodies are stepped by, against `BODY.MAX_STEP_MINUTES` (2) for the bodies around the current place; `0` leaves every body at full frequency. What coarsens is when the shared passes of a step and each body's slow record run (once per slice) — inside the slice every body is lived in windows of at most `BODY.MAX_STEP_MINUTES`, physiology (`liveBody`) then action (`actBody`), the air read once per tile the body stands on in the slice with the sun refreshed every window (`airFor`), a free body deciding once per slice (`D105`), `COHORT.ACTS_MAX` bounding the windows. **Still off by default, and it does not pay yet:** the latest `scripts/measure-cohorts.ts` (run `51866973263` on `d4acd00`, gateway off, step 4 min, 160 simulated days per seed + 20-day arms with the band placed on grounds 240 to 780 tiles apart; the control arm is the new full-frequency world, whose digest the session-190 wake rule changed) found seed 1234 at 18 of 18 alive on every arm (0 deaths; band ms/day 5 581 off, 6 598 at 10, 5 715 at 20, 5 295 at 40) and seed 7 at 18 alive on 10 (17 910 ms/day), **17 alive on 20 (1 dehydration, 14 993 ms/day)** and **17 alive on 40 (1 starvation, 13 712 ms/day)** against 18 alive and 14 960 ms/day off, core temperature inside the control's range on every arm. **The cost is the per-window work:** a cohort body still lives every two-minute window (physiology, action, a perception grid per window), so on seed 7 at 20 minutes the cohort bodies cost 11 598 ms/day against 14 705 ms/day for the whole band at full frequency and the slice saves only the per-slice shared passes. With `0` the distant places are still recorded and served as cohorts; every body is lived at full frequency and the tick is untouched |
| `COHORT.ACTS_MAX` | `64` windows | loop guard on one cohort slice: the most body-layer windows (at most `BODY.MAX_STEP_MINUTES` = 2 each) the slice is lived in — a 40-minute slice is 20 windows. A guard against a malformed state (a slice far beyond any documented clock) spinning the tick, never a cap on the world or on the simulated state |

Bodies on screen (`apps/web/src/render/bodysprite.ts`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `BODY_REFERENCE_M` | `1.78` | the adult height `HUMAN_HEIGHT_PX` is defined on |
| `BODY_PX_PER_M` | `HUMAN_HEIGHT_PX / 1.78` ≈ `40.4` | metres → texture pixels at 1× |
| texel density | `zoom`, quantised in ¼, clamped `0.75…2.5` | a body is painted at the size it is drawn, never blown up |
| `bodyFrame` | `0.62 × px` wide, `px + 6 %` tall | the sprite's frame; the anchor is the feet (`0.5, 1`) |
| `bodyFrame` (lying) | `1.0 × px` wide, `0.32 × px + 10` tall | the standing figure laid down: `LYING.halfLength` 0.5, `lift` 0.15, `halfDepth` 0.17, `squash` 0.7 |
| gait | 2 frames, one footfall per `GAIT_SECONDS` 0.55 s of real time (`GAIT_SIM_SECONDS` 79.2 simulated seconds: 0.55 × 144) | stride in profile, bob from the front |
| body shadow | own silhouette, rotated to `g.angle + π/2`, flattened `0.36 × stretch` | one ephemeris, one formula, per object |

Rendering (`apps/web/src/render/iso.ts`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `TILE_W` × `TILE_H` | `64 × 32` | 2:1 isometric tile |
| `LEVEL_PX` | `20` | one terrace in pixels at 1× |
| `HUMAN_HEIGHT_PX` | `64` | adult at 1× (floor: ≥ 36 px at default zoom, ≥ 28 px at minimum); 72 was taller than the meadow's pines |
| `ZOOM_LEVELS` | `0.1, 0.25, 0.5, 0.75, 1, 1.5, 2` | discrete steps; **10 % is the widest the camera goes** |
| `PLAY_ZOOM_MIN` | `0.5` | below it the view is the *overview band* (painted map, see below) |
| `MAX_ZOOM_OUT` | `0.1` | `ZOOM_LEVELS[0]`, bound by the product requirement (10 %) |
| `DEFAULT_ZOOM` | `1` | the desktop's first frame (`defaultZoomFor(> 620 px)`) |
| `MOBILE_DEFAULT_ZOOM` | `0.75` | the phone's first frame and its Home: a person is 48 px, the view is 8.5 tiles wide |
| `MOBILE_BREAKPOINT_PX` | `620` | the width at which the compact interface and the phone's camera default begin (one constant, read by the engine, `App.tsx`, `NpcChat`, the world menu and the ground editor — no other `620` compares a width in `apps/web/src`) |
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
| `HILLSHADE_RANGE` | `0.09` | how much of its own tone the ground may lose where it faces away from the light (`apps/web/src/render/hillshade.ts`); flat ground sits at the middle of the range |
| `HILLSHADE_SOFTNESS` | `1.4` m/tile | rise at which the soft saturation is ~76 % of the way; the response is a `tanh`, never a clamp |
| `HILLSHADE_MOON_SHARE` | `0.35` | the moon's light against the sun's, for the same ground |
| relief baseline | 3 × 3 tiles | the block the drawn light averages `Tile.gradX/Y` over (`Tile.reliefX/Y`, computed in the chunk halo); the simulation keeps reading the tile's own gradient |
| `GROUND_SLOPE_SHADE` | `0.1` | how much of its own tone the ground gives up on the steepest slope *before* the sun is applied (the base tint, `slopeShade` in `hillshade.ts`) — read from the low-passed relief, never from `Tile.slope` |
| `GROUND_SLOPE_SOFTNESS` | `8.33` m/tile | rise at which `slopeShade` is ~76 % of the way to its value: the old `min(0.1, slope · 0.012)` saturation, made soft so its edge is not a contour line |
| `Tile.dry` | `0..1` | how sun-dried the ground is, from the same low-frequency noise as `Tile.paint` but continuous; `groundTint(value, wet, kept, dry)` adds 6 % red where it takes 12 % blue (`apps/web/src/render/scar.ts`) |
| `FPS_CHOICES` (Settings → Frame rate) | `30, 60, 90, 120, 144, unlimited` | the rungs the player may ask for (`apps/web/src/render/framerate.ts`) |
| `FPS_DEFAULT` | `30` | what the game draws at until the player says otherwise: PixiJS `Ticker.maxFPS` for the map, and the interval of the DOM loops that follow it (badges, bubbles). Pixi spells "no limit" as `0` |
| `ais.fps` | `30` | the key the rung is remembered under; a stored value that is not one of the rungs is discarded and the default wins |

The frame rate is the player's, and the default is 30 (2026-11-22, session 87). It
is the only performance knob the client ships, and it is spent on **drawing** and
nowhere else: the clock, the follow camera and every animation read elapsed time
(`ticker.deltaMS`, `performance.now()`, the time-based `followStep`), so the world
advances identically at 30 and at 144 — a cap never removes a body, a chunk or a
frame of content, it only draws fewer times. `Admin → Diagnostics` reads
`measured / allowed`: `12 / 30` is a machine that cannot keep up, `30 / 30` is a
choice.

The sky at warp (`apps/web/src/render/sky.ts` — one ephemeris, read as a sample or
as a long exposure; the thresholds are in the real seconds a world day lasts,
because that is what the eye measures):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `SKY_WARP.clearDaySeconds` | `90` | a day lasting at least this long (≤ 4× at the ten-minute day: 150–600 s) is drawn as one exact instant; 8× (75 s) and 16× (37.5 s) fade toward the day's mean |
| `SKY_WARP.steadyDaySeconds` | `20` | a day shorter than this (≥ 32× at the ten-minute day: 18.75 s) is drawn as the mean of the whole day |
| `SKY_WARP.samples` | `48` | half-hourly samples of the day being averaged (finer keeps a short winter day from stepping) |
| `SKY_WARP.minShadowRun` | `0.08` | below this day-long shade run the sun crossed overhead: no directional shadow, rather than one that flips |
| `SKY_WARP.fullShadowRun` | `0.45` | the run at which the day's shade is drawn at full strength |
| `SHADOW_ZENITH_FADE_DEG` | `18` | a light within this many degrees of the zenith draws no *side* shadow (it has no direction to draw) |
| `EXPOSURE_MEMO_MAX` | `512` | days' lights remembered by `dayExposure` — a memo of a pure function, not a cap on the world |

Weather layer (`apps/web/src/render/clouds.ts` — a field, painted once into the
soft atlas; sampled LINEAR at every zoom):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `CLOUD.W` × `CLOUD.H` | `320 × 160` | frame of a cloud and of its shadow, texels |
| `CLOUD.MARGIN_X` / `MARGIN_Y` | `0.13` / `0.16` | envelope: the silhouette is **exactly zero** on the frame's border, so a sprite can never end on a line |
| `CLOUD.BLOBS` | `16` | lobes per variant: what makes a cumulus a mass rather than a scatter |
| `CLOUD.MIN/MAX_RADIUS` | `0.14` / `0.34` | lobe radius, of the frame's width |
| `CLOUD.CENTRE_SPREAD` | `0.46` | how far a lobe's centre strays from the frame's centre (triangular distribution) |
| `CLOUD.FLATTEN` | `0.6` | a lobe is wider than it is tall, on a 2:1 frame |
| `CLOUD.MIN/MAX_WEIGHT` | `0.6` / `1` | a lobe's mass |
| `CLOUD.GAIN` / `SHADOW_GAIN` | `1.9` / `1.15` | saturation of the mass into a silhouette; the shadow saturates more slowly, so it fades further |
| `CLOUD.SHADOW_SPREAD` | `1.5` | the shadow of a cloud deck is wider than the cloud |
| `CLOUD.PEAK_ALPHA` | `232/255` | opacity of the painted cloud at full coverage (the sprite then multiplies it by `smooth.cloud × 0.34`) |
| `CLOUD.FOG_ALPHA` | `78/255` | peak of the fog brush (the sprite multiplies it by `smooth.fog × 0.35`) |
| `MIN_ALPHA` | `2/255` | an alpha below this is not a cloud: the tail of a smoothstep must never draw a line |
| `CLOUD.SEED` | `32416190071` | base of the five deterministic lobe layouts |

The deck (`CLOUD_LAYER`, same module) — **where** the clouds are, as opposed to
what one cloud looks like; it is a screen budget and a drawing scale, never a
property of the simulated state:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `CLOUD_LAYER.COUNT` | `11` | sprite frames in the deck (the layout is a deterministic jittered lattice, so the same seed gives the same sky) |
| `CLOUD_LAYER.DECK_PX` | `120` | height of the deck over the ground it shades, in screen px at 1×: the number the shade is thrown by (`DECK_PX / tan(altitude)`) |
| `CLOUD_LAYER.TORUS_W` / `TORUS_H` | `2800` / `1600` | the ground the deck is spread over before it repeats; always raised at runtime to ≥ 2.5 screens so a wrap never happens inside the view |
| `CLOUD_LAYER.PX_PER_MPS_S` | `16` | the drawing's horizontal scale at 1× (a 4 m tile is `TILE_W` across), used to turn the wind into a drift |
| `CLOUD_LAYER.BASE_DRIFT_MPS` / `WIND_GAIN` | `1.1` / `1.6` | the air over the ground is never still; the deck feels the wind more strongly than a body in the grass |
| `CLOUD_LAYER.ALPHA` / `SHADOW_ALPHA` | `0.42` / `0.26` | opacity of a cloud and of the shade it lays, at full cloud cover (both multiplied by `smooth.cloud` and, for the shade, by the light's strength) |
| `CLOUD_LAYER.SEED` | `2246822519` | base of the deterministic deck layout |
| `DECK_SHADOW_MAX_RUN` | `12` deck heights | the longest the shade is thrown: below ~5° the light is too weak to leave one, and an unbounded run is a number no screen can hold |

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

Follow camera (`apps/web/src/render/follow.ts` and `setViewInset` in
`apps/web/src/render/world.ts`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `FOLLOW_DEAD_ZONE` | `0.7` tiles | below this the camera does not move: a body shuffling in place does not twitch the frame |
| `FOLLOW_TAU_MS` | `120` | time constant of the pursuit: 63 % of the remaining distance per 120 ms, whatever the frame rate |
| `VIEW_INSET_MAX` | `65 %` of the viewport | the strip a bottom panel may reserve before the frame it describes would be swallowed |

Camera home (`apps/web/src/render/people.ts`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `PEOPLE_CLUSTER_TILES` | `24` | the grid cell that groups the living into places; neighbouring cells merge (8-way), so a camp reads as one group and two bands a day's walk apart stay two. Not a cap: it groups, it never hides a body |

**Home goes where the people are.** The spawn is a fact of the generation; the
population walks away from it, and a Home button that always returned there
showed an empty meadow the moment the first band moved. The engine groups the
living bodies of the current tick (`peopleAnchors`, pure and total) into
anchors — each anchored on the body nearest the group's centroid, so the camera
lands on a person and not on the middle of an empty ring of huts — sorted by
population. The Home button and the `Home` key go to the first anchor (falling
back to the spawn only when nobody is alive, which is the truth on a fresh
planet), and when there is more than one group a second control appears in the
camera bar and cycles them, keeping the zoom the player chose. The minimap marks
the groups, the most populated with the gold diamond the spawn used to wear.
Nothing is stored: an anchor is a way of looking at positions the tick already
carries, never a "main camp" the world would have to keep (and never a change to
the world's spawn, which is a generation parameter).

The open ontology (`ONTOLOGY` in `packages/world/src/params.ts`; the facts and
outcomes themselves are the closed lists in `packages/world/src/ontology.ts`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `RULE_CHECK_MINUTES` | `2` | how often a body weighs its rules against its state |
| `FACTOR_MIN` / `FACTOR_MAX` | `0.5` / `2` | the bounds of a modifier: outside them it is not a mechanism |
| `MODIFIER_MIN_MINUTES` / `MODIFIER_MAX_MINUTES` | `30` / `480` | the life of a modifier |
| `RULE_GAP_MINUTES` | `60` | after an effect ends, before the same rule may fire again |
| `PREDICATE_MAX_TERMS` | `4` | conditions one rule may read: a decision, not a formula |
| `COST_MAX` | `900` | the most a single firing may cost, in the outcome's own unit (kcal, L) |
| `PROPOSE_MIN_REALISATIONS` | `4` | how many times a body must have measured an outcome before it may propose a rule about it |
| `PROPOSE_CHANCE` | `0.18` | probability per cadence that a body's own history proposes a hypothesis (drawn from its id and the tick) |
| `SHELTER_RAISE_WIND_MPS` | `2` | wind (m/s) above which raising a heap for warmth is worth the day of labour it takes: below it a still air costs a body in the open little, so the idea a cold body reaches would cost more than it saves. It is the air the windbreak breaks, so it belongs to the proposal and not to the body |
| `BASELINE_TAU` | `40` | realisations the running mean of an outcome keeps |
| `TRIAL_REALISATIONS` | `6` | realisations that make a trial decidable |
| `EVIDENCE_KEEP` | `6` | realisations of its own outcome a record keeps as its trail (`Concept.evidence`). The trail is a **cache of a measurement, not a log**: adoption is decided by `adoption.realisations/wins/losses` and the sheet shows the latest realisations, so a longer trail was written to every save, snapshot and digest for no reader. Measured on the live world (session 144): 24 entries per record held **6 172 kB of an 11 506 kB state — 53.6 %**; at 6 the same world is **6 988 kB (−39.3 %)** and the sheet shows what it showed. One number, read by the settlement that appends and by the view that exposes |
| `ADOPT_WIN_FRACTION` / `REJECT_WIN_FRACTION` | `0.6` / `0.4` | win ratios at which a rule is kept or given up |
| `FORGET_DAYS` | `60` | a technique nobody has used for this long is forgotten |
| `REJECT_KEEP_DAYS` | `10` | a rejected rule is kept this long, so the Codex can show the refusal |
| `LABEL_MAX` | `32` | the most characters of a name a model may write |
| `PROPS_MAX` | `16` | properties one concept may carry: a bag past this is a table, not a record |
| `PROP_KEY_MAX` | `32` | characters of one property's key |
| `PROP_VALUE_MAX` | `48` | characters of one property's text value |
| `CLAIM_EFFECTS_MAX` / `CLAIM_COSTS_MAX` | `3` / `3` | effects and costs one claim may state (the schema gate: more is a formula, not a decision) |
| `CLAIM_PARENTS_MAX` / `CLAIM_PARENT_ID_MAX` | `4` / `80` | parents one claim may name, and the characters of a parent id |
| `TRANSMIT_CHECK_MINUTES` | `60` | how often two bodies may learn from each other (simulated minutes) |
| `TEACH_REACH_TILES` | `2.5` | how close a body must stand to show what it knows |
| `TEACH_TRUST_MIN` | `0.2` | trust toward the learner below which a body does not show a record |
| `TEACH_CHANCE` | `0.35` | chance that a willing teacher and an attentive learner make the copy |
| `IMITATE_CHANCE` | `0.12` | chance that watching somebody use a record is enough to copy it |
| `IMITATE_WINDOW_MINUTES` | `240` | how long after a use the doing is still visible |
| `TRANSMIT_MIN_REALISATIONS` | `1` | a record must have been realised this many times before it can be shown |
| `TRANSMIT_FACTOR_DRIFT` | `0.12` | largest relative distortion of a modifier's factor in one copy |
| `TRANSMIT_THRESHOLD_DRIFT` | `0.25` | chance that one threshold of the condition moves by its own resolution |
| `WORD_KEPT` | `0.9` | chance that a name said by a teacher reaches the learner at all |
| `WORD_DRIFT_CHANCE` | `0.25` | chance that a heard word comes out one sound different (drop / swap / double) |

A claim outside any of these bounds is **refused with the reason**
(`too-many-terms`, `too-many-props`, `prop-key`, `prop-key-length`,
`prop-value-length`, `prop-type`, `duplicate-prop`, `label-length`,
`cost-range`, …) and never trimmed: from session 48
the interpreter stores exactly what the mind said or nothing at all, because a
record the validator quietly shortened would be a record the world never made.

A decision taken together (`COLLECTIVE` in `packages/world/src/params.ts`, S4).
The physical quantities of people acting as a group — never an institution, a
role or a procedure:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `REACH_TILES` | `6` | bodies must stand within this many tiles of each other to be one group (24 m) |
| `MIN_MEMBERS` | `3` | fewer than this is a person, not a group |
| `CADENCE_MINUTES` | `120` | how often the world looks for a group that must decide (simulated minutes) |
| `INTENT_MINUTES` | `30` | how long the agreement binds the minds that took it |
| `CARRY_REACH_TILES` | `4` | how close a body must stand to somebody acting on the decision to fall in with it (16 m) — a decision that travels on foot from hand to hand, never a broadcast |
| `CARRY_HOPS` | `2` | how many hands an order may pass through before it is somebody's story and no longer the group's order (`0` is the group itself) |
| `QUESTION_MEMBERS` | `8` | members described in full in the question a model is asked — a request budget, never a limit on who takes part |
| `TRIGGER_DEPTH` | `1` | how far past the body layer's own threshold a need must be, in resolution steps of its own fact, before its group is worth asking |

What a band keeps of a decision after it is over (`NORM` in
`packages/world/src/params.ts`, S4, session 98). A practice is a **place** a
person remembers going to with its people — never a rule, a custom or a duty:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `REPEATS` | `3` | how many times the same agreement (need + verb + place) must be taken part in before the place is a practice. One is a coincidence, three is where the band goes |
| `REACH_TILES` | `12` | how far from a practice a person may stand and still use it (48 m). Past this the person looks for water where it stands, which is what keeps a band that has moved from being dragged back to its old life |
| `FORGET_DAYS` | `30` | how long a practice survives without being taken part in again — the same kind of clock that fades a bond (`BOND_TAU_DAYS`) and forgets a rule, never a count of practices |
| `SHARE_TILES` | `2` | how close to the place a body must stand, doing the verb, to count as *keeping* its practice right now; and how close two held places must be to be the same place (8 m) |
| `EXPECT_MINUTES` | `60` | the interval at which a shared practice is read: who keeps it together, who was expected and did not come (once an hour, never on the per-step path) |
| `TOGETHER_TRUST` | `0.02` | trust credited to a bond (saturating) when two people who know each other keep the same place for the same need in the same hour — the reward is being with your people, not a written reward |
| `MISS_TRUST` | `0.06` | trust withdrawn from a bond when a body that shares the practice is expected at the place (same failing need, within reach, not on its way) and does not come — a *felt* let-down, never a punishment |
| `MISS_RESENT` | `0.04` | resentment laid down by the same let-down |
| `LETDOWN_REFIRE_MINUTES` | `1440` | how long before the same pair can be marked let down again: one wrong a day, not one an hour |

The second form a decision takes (`LEADER` in `packages/world/src/params.ts`, S4,
session 111; made a headcount of people in session 112). A leader is a body that
**people actually followed** recently — never a rank, a title or a vote:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `MIN_FOLLOWS` | `3` | how many **distinct people** must adopt a body's placed order (walk to its action and place) before its own answer can stand for its group when no model answered. One person is a coincidence; three different people is the band's answer. Counted once per person, however often they follow, and a dead follower does not count |
| `FORGET_DAYS` | `30` | how long a follower keeps counting after it last fell in; each follower expires on its own clock, and a body nobody has followed for a month is nobody's lead |
| `FORGET_MINUTES` | `43 200` | the same window in simulated minutes, read by `lead.ts` |

An individual's own policy (`POLICY` in `packages/world/src/params.ts`, S5). The
cadence of the step, the weights of an outcome measured on a body's own stores,
and the size of the memory a mind trains on — never a behaviour, never a gain
handed to the player:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `TRAIN_EVERY_MINUTES` | `60` | how often the shared policy takes one step, in simulated minutes |
| `BATCH` | `32` | experiences one step is taken on: the batch in force if a chooser named one (and its lives are still in the pool), otherwise the world's own label — never a queue of the newest |
| `MIN_SAMPLES` | `4` | fewer than this in the pool and the step waits — a batch is not one story |
| `POOL` | `256` | experiences kept for training: the window of a mind, not the history of the world (that is the chronicle) |
| `LR` | `0.05` | how far a step of the normalised gradient moves the weights |
| `BASELINE_TAU` | `24` | time constant, in samples, of the running gain baseline — one number, never one per action |
| `EXPLORE` | `0.1` | share of a discretionary decision left to chance; it is what keeps the mean **2.5 %** on every verb and the gradient alive at saturation |
| `MIN_WINDOW_MINUTES` | `1` | an act whose outcome window is shorter than this is not an outcome |
| `W_ENERGY` / `W_WATER` / `W_WARMTH` / `W_REST` / `W_INJURY` | `1.6` / `1.4` / `1.2` / `0.5` / `1` | what a fraction of a store is worth per simulated hour — the shape of the gain |
| `DEATH_PENALTY` | `6` | the price of death in the same units: the end of the possibility of acting |
| `PROOF_WINDOW` | `12` | outcomes in the "before" — and the minimum in the "after", which is every outcome since |
| `PROOF_MARGIN` | `0.02` | how much better the "after" must be, in gain per hour |
| `PROOF_Z` | `1.96` | how many standard errors of the difference that improvement must also exceed |

How a batch is chosen (session 91) — the world's own label, and the question the
chain is asked beside it. Every number is a parameter; none of them is a
behaviour:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `CREDIT_MIN` / `CREDIT_MAX` | `0.25` / `2` | the range an emphasis may take, whoever chose it (the reflex label and a model's answer are clamped to the same bounds) |
| `NOVELTY_WEIGHT` / `NOVELTY_SCALE` | `0.5` / `0.3` | how much an unread situation is worth against a well-earned one, and the distance in feature space at which two situations stop looking alike |
| `RECENCY_MINUTES` | `4 320` | the age at which an experience's pull on the next batch has decayed by `1/e` |
| `CURATE_EVERY_MINUTES` | `720` | how often the chain is asked what the mind should learn from next (simulated minutes), never awaited and never in the tick |
| `CURATE_CANDIDATES` | `8` | how many of the newest lives the question describes in full — a request budget, never a limit on the pool (96 lives were a 54 000-character question nobody answered; 16 were 4 850 and still unanswered; 8 are ~3 800 and are answered in one attempt) |
| `CURATE_STALE_MINUTES` | `1 440` | a choice older than this is not read: the situations it described are no longer the ones the pool holds |
| `CURATE_RETRY_MINUTES` | `60` | how long a silence buys before the world asks again — a busy minute must not cost a day of curation |
| `CURATE_MAX_TOKENS` | `1 500` | the room the answer is given on the call itself: a batch-ranked answer is several hundred tokens of JSON, and the deployment default (`LLM_MAX_TOKENS`, 700) cut every model off mid-answer (measured 2026-11-26) |
| `JOURNAL_STEPS` | `24` | steps between two rows of `policy_steps` — the journal is a witness, never an input |
| `PERSONAL_BATCH` | `8` | experiences one body's own personal step reads: that body's own samples in the pool only, never another's |
| `PERSONAL_MIN_SAMPLES` | `4` | fewer of its own experiences than this in the pool and the personal step waits |
| `PERSONAL_TRAIN_EVERY_MINUTES` | `60` | how often one body takes its personal step on its own delta, in simulated minutes |

**The subject of a hypothesis is not a parameter, it is the body's state**
(2026-11-13, session 26). `proposeFromHistory` conditions a rule on the most
acute need past its physiological threshold — `FAILING_NEEDS` in
`packages/world/src/ontology.ts`, read from `BODY.HUNGER_BELOW`,
`BODY.THIRST_BELOW`, `BODY.COLD_SEEK_BELOW_C` / `BODY.HOT_SEEK_ABOVE_C`,
`BODY.SLEEP_ABOVE` and `BODY.INJURY_FAILS_ABOVE` — so it reuses the body layer's
own numbers instead of adding a second set. A body with nothing failing explores
(the subject is drawn over the whole vocabulary, as before), and the factor and
duration of the effect are still drawn from the documented grids above.

Raising matter (`STRUCTURE` in `packages/world/src/params.ts`, unit 3 of the
real-world programme, session 124). The first consumer of a `create` effect: a
body takes the earth around it and heaps it up, and the heap's mass, height and
lee are read from its own matter and from the substance of the ground it came
from — never from a name. These are the physical bounds of one act:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `MATTER_MIN_KG` / `MATTER_MAX_KG` | `400` / `9 600` | the matter one heap may hold. The ceiling is `KG_PER_MINUTE × MAX_WORK_MINUTES`: the earth one pair of hands moves in a day of labour, so a rule that asks for more is asking for more hands (an engine refusal, not a slow heap) |
| `SPAN_MIN_TILES` / `SPAN_MAX_TILES` | `1` / `3` | the ground a `create` rule may **claim** for a heap, in tiles (4 m … 12 m). It is what the idea asks for, and it is not the heap's base: the heap stands on the base its own mass and bulk give it (`heapBaseM`, session 143 — see `ANGLE_OF_REPOSE_DEG`), always inside the claim |
| `TAKE_DEPTH_M` | `0.3` | how deep a body scratches the ground for the matter it raises: the one number that turns a tile's `MaterialDef.massKgPerM3` into kilograms (`matterAvailableKg`) |
| `GATHER_REACH_TILES` | `2` | how far past its own footprint a heap gathers its earth (8 m). Taken from under itself alone a heap would be a slab no taller than `TAKE_DEPTH_M` |
| `ANGLE_OF_REPOSE_DEG` | `35` | the steepest loose earth stands. It caps the height of a broad base whatever its mass allows |
| `FULL_SHELTER_M` | `2.2` | the height at which a raised mass breaks the wind completely (a body is 1.7–1.9 m): `shelter` is `height / FULL_SHELTER_M`, so a low mound is a low lee |
| `MAX_HEIGHT_M` | `3.5` | a raised mass is never taller than this — a heap, not a building |
| `REACH_TILES` | `2` | how far past its footprint the lee reaches (tiles), falling off linearly to nothing. Also the reach a body must stand within to work |
| `KG_PER_MINUTE` | `20` | matter one pair of hands moves in a minute of work (a basket an hour) |
| `MIN_WORK_MINUTES` / `MAX_WORK_MINUTES` | `20` / `480` | the work a heap costs one body: a floor (an act is not a flicker) and a ceiling (a day of labour) |
| `MAX_SLOPE` | `0.35` | ground steeper than this cannot hold a raised mass: it is a face, not a floor |
| `SITE_RADIUS_TILES` | `8` | how far from where it stands a body looks for ground to raise matter on |
| `WORK_LOAD_TILES` | `0.5` | the load one minute of building books on the body, in tiles walked (`noteEffort`): a body that raises heaps is a body that looks like it does |

`MATERIALS[id].massKgPerM3` (`packages/world/src/material.ts`) is the bulk
density of each of the nine substances (rock 1 800, gravel 1 700, sand 1 600,
clay 1 500, silt 1 400, soil 1 300, ice 900, peat 600, snow 400 kg/m³): the same
pair of hands raises a heavier heap on rock and almost nothing on snow.

Spawn/streaming budgets (never caps on the state): 40 hydrology blocks,
160 000 cached hydro cells, 80 cached chunks, **6 chunks in flight on the
generator worker and one arrived chunk built per frame** (8 in the arrival
queue), particles **720 rain / 520 snow / 140 splashes** (the sprite budget of
`precip.ts`; what is *shown* is a prefix sized by the intensity, and the rest
cost one `visible = false`), 7 cloud sprites.

Precipitation, as the screen draws it (`apps/web/src/render/precip.ts`, session
96; the amounts are the weather's, the thresholds are the drawing's):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `RAIN_FULL_MM_H` / `SNOW_FULL_MM_H` / `HAIL_FULL_MM_H` | `2.6` / `4` / `6` | the millimetres per hour at which a fall is drawn at full strength |
| `RAIN_VISIBLE_FLOOR` / `SNOW_VISIBLE_FLOOR` / `HAIL_VISIBLE_FLOOR` | `0.36` / `0.42` / `0.45` | the share of a downpour that a precipitation the header **names** is drawn at — a drizzle is thin and sparse, never invisible |
| `DROPS_PER_MPX` / `FLAKES_PER_MPX` / `SPLASHES_PER_MPX` | `300` / `200` / `55` | particles per megapixel of screen at full strength |
| `DROPS_MAX` / `FLAKES_MAX` / `SPLASHES_MAX` | `720` / `520` / `140` | the sprites built once and shown by crop — a drawing budget, never a limit on the weather |
| `RAIN_ALPHA_MAX` / `SNOW_ALPHA_MAX` | `0.85` / `0.95` | the opacity of one particle at full strength (count scales with it, so a drizzle is sparse *and* pale) |
| `RAIN_FALL_PX_S` / `SNOW_FALL_PX_S` / `HAIL_FALL_PX_S` | `820` / `38` / `700` | screen speed of a particle, px/s at 1× |
| `RAIN_DRIFT_PX_PER_MPS` / `SNOW_DRIFT_PX_PER_MPS` | `90` / `9` | horizontal px/s per m/s of wind, along the same air vector the deck and the fog drift on |
| `RAIN_SLANT_MAX` | `0.5` | the steepest a streak may lean, radians (~29°): past it the eye has no vertical to read it against |
| `SPLASH_LIFE_MS` | `380` | how long a drop's contact ring lives |
| `WET_MAX` / `WET_DRY` | `0.2` / `0.16` | the darkest the ground's own light may go when soaked, and the `wetness` below which it is dry — `wetness` is `Weather`'s, the same number the bodies, the fire and the soil read |
| `WET_RELIGHT_STEP` (`world.ts`) | `0.04` | how far the sheen may drift before the visible ground is re-lit, so a shower soaks the meadow over seconds instead of stepping at the twelve-second shadow pass |

**Pace of the world.** One simulated day at 1× is **600 s of real time (ten
minutes)**, i.e. **2.4 simulated minutes per real second**: one simulated hour
costs 25 real seconds. The tick is 250 ms and advances `0.6 × speed` simulated
minutes, so the pace survives any change of interval and 1×/2×/4×/8× mean the
same thing. The fastest rung the band can live at that cadence is **16×**
(`maxLiveSpeedFor`, 9.6 simulated minutes a tick); the dropdown offers 1× … 16×.
The pace was 14 400 s (four real hours, ten real minutes per simulated hour)
between sessions 170 and 173; session 174 changed it to the ten-minute day (D89).
The chronicle samples the weather field every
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

**Fire** (`FIRE`, `packages/world/src/params.ts`, 2026-11-15 session 42, rewritten
2026-11-16 session 55). What a flame needs, how fast each part of a front runs
and what it leaves behind. None of it names a weather or a biome: the air and the
ground are read from the same field the rest of the world reads, **under the head
of each sector of the front** (see CHANGELOG.md, session 55), and the shape a fire takes is
what those reads allowed.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `FIRE.SPREAD_BASE_TILES_PER_MIN` | `1.4` | tiles a minute a sector runs at the reference wind, humidity and dry ground (5.6 m/min) |
| `FIRE.SECTORS` | `24` | directions the front is divided into (15° of arc): each carries its own radius and reads its own ground; coarse enough that a front costs 24 tile reads a step |
| `FIRE.LOOKAHEAD_TILES` | `0.75` | how far past the head of a sector its ground is read |
| `FIRE.GROUND_PROBES` | `24` | how many points along one step the ground is read at, at most. A sector takes its whole step inside a tick, so the ground it crosses has to be read *along the way*: reading only the far end let a front step over a lake and reach the dry bank beyond it (session 85). One read a tile for an ordinary step; at 24 sectors this is ≤ ~576 tile reads per fire per tick, a few milliseconds of a tick (~5 µs a read on the Pi), and a world without fire costs nothing |
| `FIRE.WIND_REF_MPS` / `WIND_MIN_FACTOR` | `8` / `0.25` | the wind at which the wind factor is 1, and what a dead calm still does |
| `FIRE.WIND_ALIGN_GAIN` / `WIND_ALIGN_MIN` | `1.3` / `0.12` | how much a sector running straight downwind gains over one across it, at the reference wind, and the floor for a sector running into the wind (a fire into the wind creeps, it never stops) |
| `FIRE.SLOPE_GAIN_PER_RISE` | `1.2` | the rate multiplier per metre the ground rises over one tile along the way the flames are going (`gradX`, `gradY` of the tile: the field the water drains on) |
| `FIRE.SLOPE_MIN` / `SLOPE_MAX` | `0.35` / `2.2` | the floor and the ceiling of that factor: downhill a front slows and a cliff face does not make an explosion |
| `FIRE.HUMIDITY_STOPS` / `HUMIDITY_REF` | `0.78` / `0.32` | share of saturation at which a front cannot run at all, and at which the dry factor is 1 |
| `FIRE.RAIN_STOPS_MM_H` | `0.4` | rain from this rate upwards puts a front out |
| `FIRE.WET_GROUND_STOPS` / `WET_GROUND_CUT` | `0.75` / `0.8` | standing wetness that stops a spark catching or a sector advancing, and how much it slows one that is running |
| `FIRE.MIN_FUEL` / `FUEL_REF` | `0.1` / `0.75` | the `groundFood` the ground ahead must carry to be crossed, and the fuel at which the fuel factor is 1 |
| `FIRE.FRONT_TILES` | `2` | how far behind the head the flames still burn (8 m of front) |
| `FIRE.SPARK_TILES` | `0.5` | the ground the spark takes at the moment it is lit |
| `FIRE.REGROWTH_DAYS` | `45` | days the ground takes to come back after the front has passed. It is also how long a spent `Fire` stays in the state: while the scar is visible the record is what draws it, and a record whose scar has regrown is a record of nothing (the array is therefore bounded by 45 days of ignitions, not by the age of the world) |
| `FIRE.HEAT_C_PER_MIN` / `INJURY_PER_MIN` / `FEAR_PER_MIN` | `0.5` / `0.14` / `0.5` | what standing in the front does to a body each minute. The radiant load was **4 °C of core a minute**, which killed a body in two minutes and made the flame front a blowtorch: a body does not cook in two minutes, the burns (`INJURY_PER_MIN`, about seven minutes to a full burn) are what kill it, and the core now rises in step with them (session 72) |
| `FIRE.FLY_TILES` | `14` | how far the reflex layer runs a burning body — square to the **head** of the front, on the side the body is already on, never straight away from the ignition (that is downwind, the one direction a front is faster than a walking person) |
| `FIRE.SMOKE_TILES` | `18` | how far a front's smoke is read |
| `FIRE.SEVERITY_AREA_TILES` | `400` | the burnt area at which the chronicle lists a fire at severity 1 (the unit of the *report*, never a limit: the front goes on burning) |
| `BURN_REPAINT_MS` (`apps/web/src/render/burn.ts`) | `250` | real milliseconds between two sweeps of the burnt ground caused by the clock alone (the ash regrows with the simulated minute and no message is sent when one passes). The camera is **not** in this rule since session 73: the scar is one geometry per chunk, so a pan rebuilds nothing |
| `SCAR_CHUNKS_PER_FRAME` (`apps/web/src/render/burn.ts`) | `3` | chunks of scar one frame may rebuild: a drawing budget, not a limit on the fire. The rest wait for the next frame, which is what keeps a zoom-out from stalling the map |
| `FLAME_REPAINT_MS` (`apps/web/src/render/burn.ts`) | `120` | real milliseconds between two redraws of the flames — the one part of the scar that is alive. The tongues are read from the tiles the sweep recorded, so a redraw is arithmetic and not a second look at the world |

**The player's hand** (`PLAYER`, `packages/world/src/params.ts`, 2026-11-14,
session 36). These are budgets of an **external presence**, never caps on the
world: nothing about the simulation is limited by any of them, and a world with
nobody playing is unaffected.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `PLAYER.SPEAK_MAX_CHARS` | `240` | characters of one spoken line (validated server-side, mirrored by the input's `maxLength`) |
| `PLAYER.SPEECH_MEMORY` | `6` | how many past exchanges go back to a body as its own memory of being addressed (a mind's context, not the world's) |
| `PLAYER.SPEAK_COOLDOWN_MINUTES` | `1` | simulated minutes before the same body can be addressed again |
| `PLAYER.SPEAK_ANSWER_TOKENS` | `700` | the token room one line of dialogue is asked for. Measured: `synthetic/syn:small:text` spends **383** completion tokens to say one sentence, so at 320 it stopped mid-thought and returned an **empty** line — which the chat used to read as *no model answered* (session 60) |
| `PLAYER.SPEAK_ANSWER_DEADLINE_MS` | `45000` | how long a person is kept waiting for one answer: the whole walk down the fast chain, divided between its groups (`LLM_ASK_DEADLINE_MS`, 90 s, is the deliberation's) |
| `PLAYER.SPEAK_MAX_ATTEMPTS` | `2` | models one question may be asked of when the first line cannot be used (a line the body already said, a line that leaves the world, an empty line). The second attempt goes to a *different* model |
| `PLAYER.SPEECH_REPEAT_SHARE` | `0.7` | how much of its words two lines may share before the second is the first said again: a body that answers every sentence with the same courtesy is refused, and the refusal is `repeated` in the log |
| `PLAYER.ANSWER_WORD_MIN` | `5` | letters a word needs before it counts as *what a sentence is about*, for the test that asks whether a line answers the question (`answersQuestion`). Five, because the short words of a sentence are its grammar in every language this world has heard ("come", "stai", "bene"; "what", "your", "does") while the words a question is asked about are longer ("acqua", "trovare", "coldest"). No dictionary, no list of forbidden words: it only decides which mind is asked, and a valid line that answers nothing is kept when no other model does better |
| `PLAYER.GIFT_KCAL_MAX` / `GIFT_WATER_L_MAX` | `1 200` / `1.5` | the most one hand can carry in one act |
| `PLAYER.GIFT_KCAL` / `GIFT_WATER_L` | `600` / `0.8` | the default hand: one meal, one drink |
| `PLAYER.GIFT_COOLDOWN_MINUTES` | `60` | simulated minutes before the same body can be given matter again (food or water alike) |
| `PLAYER.GIFT_BUDGET_KCAL_PER_DAY` | `6 000` | kilocalories one world may receive from outside in one simulated day, summed from `world_actions` |
| `PLAYER.FORCE_TEMP_MAX_K` | `12` | kelvin one act may add to (or take from) the air |
| `PLAYER.FORCE_HUMIDITY_MAX` | `0.45` | share of saturation one act may add or remove |
| `PLAYER.FORCE_PRECIP_MAX_MM_H` | `18` | mm/h of rain one act may add or remove |
| `PLAYER.FORCE_WIND_MAX_MPS` | `14` | m/s of wind one act may add or remove |
| `PLAYER.FORCE_RADIUS_MIN_TILES` / `FORCE_RADIUS_MAX_TILES` | `4` / `48` | how small and how large one perturbation may be (16 m – 192 m) |
| `PLAYER.FORCE_RADIUS_TILES` | `12` | the default disc (48 m) |
| `PLAYER.FORCE_MINUTES_MIN` / `FORCE_MINUTES_MAX` | `30` / `720` | the life of a perturbation (half an hour to half a simulated day) |
| `PLAYER.FORCE_MINUTES` | `180` | the default life |
| `PLAYER.FORCE_OVERLAP_TILES` | `16` | the same field cannot be pushed again inside this distance while the first push is in force — the cooldown is the perturbation's own life, in simulated time |
| `PLAYER.FORCE_ACTIVE_MAX` | `8` | perturbations one world may carry at once (a budget of the hand, never of the world) |
| `WORLD.FORCE_RAMP_MINUTES` | `20` | how long a perturbation takes to reach full strength and to leave (a quarter of its life if shorter) |
| `WORLD.FORCE_CORE_FRACTION` | `0.55` | the share of its radius at full strength; the rest is a smooth rim |
| `WORLD.STORM_BUCKET_MINUTES` | `60` | how often the world considers raising a storm: one draw per bucket of simulated minutes (`front.ts`) |
| `WORLD.STORM_CHANCE` | `0.08` | the share of buckets that carry a storm at all; with the air's own gate this is one every ~2.9 days |
| `WORLD.STORM_BIRTH_INSTABILITY` | `0.2` | the instability the air must already have for a storm to be born in it (the 95th percentile of this planet's) — the gate that replaces a table of disasters |
| `WORLD.STORM_REACH_TILES` | `520` | tiles from the place the band lives within which a storm is born |
| `WORLD.STORM_RADIUS_TILES` | `46` | the radius a storm reaches before its per-storm variation (0.75–1.25 ×) |
| `WORLD.STORM_MINUTES` | `480` | how long a storm lives, in simulated minutes (longer than a bucket: it outlives the hour it was born in) |
| `WORLD.STORM_STRENGTH_MIN` | `0.3` | the weakest storm the mechanism produces, as a share of its ceiling |
| `WORLD.STORM_WIND_MPS` / `STORM_PRECIP_MM_H` / `STORM_HUMIDITY` / `STORM_COOL_K` | `17` / `19` / `0.32` / `6.5` | what a storm at full strength adds, in each field's own unit |
| `WORLD.STORM_DRIFT_TILES_PER_MPS_H` | `3` | tiles an hour per m/s of wind: the pace of a front **across this map** (a fragment of a planet whose systems are hundreds of km wide) |
| `WORLD.STORM_DRIFT_FLOOR_TILES_H` | `9` | the flow aloft does not fall to a dead calm when the surface does: the pace a front keeps whatever the wind at the ground says |
| `WORLD.STORM_DRIFT_MAX_TILES_H` | `42` | no front outruns the ground it is crossing |
| `PLAYER.STORM_STRENGTH_MIN/MAX` | `0.1` / `1` | how strong a storm a hand may raise |
| `PLAYER.STORM_RADIUS_MIN/MAX_TILES` | `8` / `120` | how wide |
| `PLAYER.STORM_MINUTES_MIN/MAX` | `60` / `720` | how long |
| `PLAYER.STORM_REACH_TILES` | `2 400` | how far from the band a hand may put a storm it raises |
| `WORLD.FALL_RADIUS_TILES_PER_CBRT_T` | `0.5` | the tile radius of a crater per cube root of a tonne of TNT — the cube-root law of real impact craters |
| `WORLD.FALL_ENERGY_FLOOR_T` | `1` | below this an impact is dust: the energy is clamped, so no crater is smaller than a pit |
| `WORLD.FALL_DEPTH_OF_RADIUS` / `SPREAD_OF_RADIUS` / `BLAST_OF_RADIUS` / `FIRE_OF_RADIUS` | `0.3` / `2.2` / `2.4` / `1.3` | the depth, the ejecta field, the blast and the ignition ring, as shares of the crater's radius |
| `WORLD.FALL_BLAST_INJURY` / `FALL_BLAST_HEALTH` | `0.9` / `0.85` | what the blast adds to injury and takes off health at its very centre (it falls with the square of the distance) |
| `WORLD.FALL_FIRES_MAX` | `6` | fronts one impact may start — and only where the world would allow a spark |
| `WORLD.FALL_BUCKET_MINUTES` / `FALL_CHANCE` | `240` / `0.02` | how often the world considers striking its own ground, and the share of buckets that carry a fall (one every ~6.6 days with the energy law) |
| `WORLD.FALL_REACH_TILES` | `520` | tiles from the place the band lives within which the world strikes |
| `WORLD.FALL_WORLD_ENERGY_MIN_T` / `MAX_T` | `40` / `4 000` | the energy of the world's own falls. Bounded on purpose: a crater is derived across its whole bowl and the tick has 50 ms — a hand calls a big one outside the tick |
| `PLAYER.FALL_ENERGY_MIN_T` / `MAX_T` / `FALL_ENERGY_T` | `100` / `500 000` / `5 000` | the energy a hand may bring, and its default (a logarithmic slider from a pit to a scar a region remembers) |
| `PLAYER.FALL_REACH_TILES` | `2 400` | how far from the band a hand may strike the ground |
| `WORLD.FAULT_WIDTH_PER_M` / `MIN_TILES` / `MAX_TILES` | `1.2` / `2` / `14` | the belt a throw breaks open: tiles of disturbed ground per metre of slip, with a floor and a ceiling — the world's own clock never paints a belt a chunk wide |
| `WORLD.FAULT_FADE_OF_WIDTH` / `FAULT_CORE_OF_WIDTH` | `1.6` / `0.45` | how far the offset fades beyond the belt, and where the step itself happens inside it: the ground closes on itself instead of ending in a wall |
| `WORLD.FAULT_TIP_FADE_OF_HALF` | `0.25` | how much of the half-length a rupture takes to close at each tip |
| `WORLD.FAULT_MIN_RELIEF_M` | `12` | the relief under which the ground does not break at all: a plain stays quiet, a range keeps its earthquakes |
| `WORLD.FAULT_BUCKET_MINUTES` / `FAULT_CHANCE` / `FAULT_CANDIDATES` / `FAULT_REACH_TILES` | `240` / `0.008` / `10` / `520` | how often the world considers a rupture, the share of buckets that carry one, how many places it weighs against each other (it breaks the most broken) and how far from the band it looks |
| `WORLD.FAULT_WORLD_THROW_MIN_M` / `MAX_M` / `LENGTH_PER_THROW` | `0.4` / `9` / `18` | the world's own throws (heavy-tailed between the two) and the tiles of rupture per metre of slip |
| `WORLD.FAULT_INJURY` / `FAULT_HEALTH` | `0.45` / `0.2` | what the jolt adds to a body's injury and takes off its health at the very line: a rupture in open ground throws, it does not bury |
| `WORLD.FAULT_STRIKE_READ_TILES` / `FAULT_RELIEF_READ_TILES` / `FAULT_RELIEF_READ_DIRECTIONS` | `6` / `8` / `8` | how far the grain of the ground is read to find the strike, and how the local relief of a place is measured |
| `PLAYER.FAULT_THROW_MIN_M` / `MAX_M` / `THROW_M` | `0.2` / `25` / `2.5` | the slip a hand may ask for, and its default |
| `PLAYER.FAULT_LENGTH_MIN_TILES` / `MAX_TILES` / `LENGTH_TILES` | `8` / `400` / `60` | the rupture's length tip to tip, and its default |
| `PLAYER.FAULT_REACH_TILES` | `2 400` | how far from the band a hand may break the ground |
| `PLAYER.BRUSH_RADIUS_MIN_TILES` / `BRUSH_RADIUS_MAX_TILES` | `1` / `12` | the width of the brush: the ground a stroke paints is the path the hand dragged, grown by this radius on each side (4 m – 48 m) |
| `PLAYER.BRUSH_RADIUS_TILES` | `3` | the brush's default width (12 m half-width) |
| `PLAYER.BRUSH_STROKE_MAX_TILES` | `512` | how far one gesture may wander from where it began — a bound of one *act*, never of the world (a stroke across the map would be a terrain generator, not a hand) |
| `PLAYER.BRUSH_MAX_TILES` | `4 096` | tiles one painted act may take, after the brush has grown the path (a bound of the *act*: a world nobody touches has no strokes) |
| `PLAYER.BRUSH_REACH_TILES` | `96` | how far from the ground the hand asked about a stroke's samples may lie |
| `PLAYER.BRUSH_STRENGTH_MIN` / `BRUSH_STRENGTH_MAX` / `BRUSH_STRENGTH` | `0.05` / `1` / `0.5` | how hard a rake takes the edges off: the share of the gap to the four-neighbour mean one pass closes (the floor keeps a rake from being a no-op, the ceiling from being a levelling) |
| `PLAYER.BRUSH_VOLUME_SAMPLES` | `4 096` | tiles sampled to report how much earth an act moved — the **resolution of a report**, never a limit on the act: the volume is a measure of what the stroke did, not a budget it must fit in |
| `WORLD.BRUSH_EDGE_TILES` | `3` | the shoulder of a painted act: the distance over which the dug or raised ground blends back into the planet's own field, so a stroke has a rim and not a wall |
| `PLAYER.SHIFT_RADIUS_MIN_TILES` / `SHIFT_RADIUS_MAX_TILES` | `4` / `24` | how small and how wide a *circular* act of moved ground may be (16 m – 96 m) — the shape an act had before the brush; records made then are still read as the bowls they were |
| `PLAYER.SHIFT_RADIUS_TILES` | `10` | the default bowl of that older shape (40 m across the radius) |
| `PLAYER.SHIFT_DEPTH_MIN_M` / `SHIFT_DEPTH_MAX_M` | `0.5` / `20` | how far the centre of the bowl may go down, in metres |
| `PLAYER.SHIFT_DEPTH_M` | `4` | the default depth |
| `PLAYER.SHIFT_SPREAD_MIN_TILES` / `SHIFT_SPREAD_MAX_TILES` | `6` / `48` | how wide the removed matter may be laid over the ground downhill |
| `PLAYER.SHIFT_SPREAD_TILES` | `16` | the default spread |
| `PLAYER.SHIFT_BUDGET_M3_PER_DAY` | `80 000` | cubic metres one world may move in one simulated day, summed from `world_actions` (a budget of the hand: the volume itself is conserved by the act) |
| `MATERIAL.ICE_MAX_C` / `SNOW_MAX_C` | `-2` / `0.5` | the air temperature at which standing water freezes and at which ground that is not bare rock wears snow |
| `MATERIAL.BED_SAND_DEPTH_M` | `6` | a bed shallower than this is sand (worked by the waves); deeper is silt |
| `MATERIAL.ROCK_SLOPE` / `GRAVEL_SLOPE` | `2.2` / `1.1` | metres per tile at which a surface sheds everything and shows rock, and where the fan below it is gravel |
| `MATERIAL.OUTCROP` / `OUTCROP_SLOPE` | `0.78` / `0.6` | how often (and from what slope up) an outcrop breaks through gentler ground, so two meadows with the same climate can still be one on sand and one on clay |
| `MATERIAL.SAND_MAX_MOISTURE` / `SAND_MIN_C` | `0.28` / `5` | dry enough and warm enough to be sand rather than soil |
| `MATERIAL.PEAT_MIN_MOISTURE` / `PEAT_MAX_C` | `0.72` / `12` | wet and cold enough for a bog |
| `MATERIAL.CLAY_MIN_MOISTURE` / `SILT_MIN_MOISTURE` | `0.68` / `0.62` | the water balance of a clay flat and of the silt around it: this coast's wettest ground reaches `0.66`, so its hollows are silt and the clay is where the climate is wetter |
| `MATERIAL.BEARING_FLOOR` | `0.6` | the worst a surface may carry — a guard, not a substance: the slowest earth is snow at `0.8`, and a body that could not walk at all would be meeting a wall |
| `MATERIALS[*].bearing` (`material.ts`) | `1` rock, soil, ice · `0.98` gravel · `0.95` clay · `0.92` sand · `0.86` silt · `0.84` peat · `0.8` snow | the share of a step the surface gives back: one number per substance, read in `stepDistance` and nowhere else |
| `MATERIALS[*].grows` (`material.ts`) | `true` silt, clay, soil, peat | whether ground cover can root in it: bare earth brings no seed, so a causeway of sand does not sprout the meadow it was cut from |
| `FIRE.ESCAPE_SAMPLES` / `FLY_TILES` | `3` / `14` | how many times across the run the ground on the way out is read, and how far out the body means to go |
| `FIRE.ESCAPE_SLOPE_M` / `ESCAPE_SLOPE_COST` | `0.5` / `4` | the rise over a tile an escaping body takes for free, and what a metre of climb over it costs per sample |
| `FIRE.ESCAPE_GROUND_COST` / `ESCAPE_WADE_COST` | `2` / `3` | what a sample of loose earth (`1 − bearing`) and a sample of water cost |
| `FIRE.ESCAPE_FIRE_COST` | `12` | what a sample of flame costs, per unit of heat: the dominant term, and what keeps a body out of the fire it is leaving |
| `PLAYER.SHIFT_COOLDOWN_MINUTES` | `60` | the same ground cannot be moved twice inside this many simulated minutes |
| `PLAYER.SHIFT_OVERLAP_TILES` | `2` | how far from the previous act's rim "the same ground" begins |
| `PLAYER.FIRE_COOLDOWN_MINUTES` | `90` | the same ground cannot be lit again inside this many simulated minutes |
| `PLAYER.FIRE_OVERLAP_TILES` | `3` | how far from an earlier fire's ignition "the same ground" begins |
| `PLAYER.FIRE_ACTIVE_MAX` | `6` | fronts one world may carry at the same time — a limit of the hand, not of the world |
| `PLAYER.FIRE_MAX_PER_DAY` | `6` | sparks one hand may give in one simulated day, counted from `world_actions` |
| `PLAYER.ACTIONS_PER_MINUTE` | `20` | acts one account may make per real minute, across every body; in memory, never in the snapshot (a rate is a property of the process and the moment) |

**A request for work** (`ORDER`, `packages/world/src/params.ts`, 2026-12-13, session 149).
The hand may leave a request on the ground and a body that already holds that shape of idea may
answer it (D67). These are the distances and the budgets of that one act — budgets of the
player's influence, never caps on the world: a world nobody touches carries no request at all,
and a request the world cannot answer is never charged to the band's rule.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `ORDER.SEEK_TILES` | `32` | how far from the place asked for a body still hears the request (128 m): a notice is carried by the band, not by the air, so a hand cannot summon a body across the map |
| `ORDER.LIFE_DAYS` / `ORDER.LIFE_MINUTES` | `10` / `14 400` | how long a request stands before it lapses; the world says so once (`expired`) |
| `ORDER.STANDING_MAX` | `3` | requests one world may carry at the same time — a budget of the hand, never of the world |
| `ORDER.COOLDOWN_MINUTES` | `30` | simulated minutes between two requests from the same hand |
Naming (`NAMING` in `packages/world/src/params.ts`, sessions S2/S3). A name is a
thing a mind says: these are the bounds of one naming act, never a list of names.
Nothing in the engine contains a name, a syllable table of a language or a proper
name; the reflex below is the equivalent fallback of §"Determinism, LLM, replay".

| Parameter | Default | Meaning |
| --- | --- | --- |
| `NAMING.CADENCE_MINUTES` | `20` | simulated minutes between two naming questions: a newborn is named inside the hour it is born |
| `NAMING.CONCEPT_CADENCE_MINUTES` | `45` | simulated minutes between two questions for a word for an idea |
| `NAMING.SETTLEMENT_CADENCE_MINUTES` | `90` | simulated minutes between two questions for a word for a settlement nobody has named yet: slower than an idea, because a place keeps its name as long as it is held |
| `NAMING.PEOPLE_CADENCE_MINUTES` | `90` | simulated minutes between two questions for a word for a people nobody in it has named yet: the same cadence as a settlement, because a people outlives the ground it holds |
| `NAMING.QUESTION_PEOPLE` | `12` | people described in one question (a context budget: the rest are named by the next cadence) |
| `NAMING.ANSWER_TOKENS` | `1200` | room the **answer** to a naming question is given. A naming answer is a batch (an id and one to three sounds per person, in JSON); at the engine's default 700 a reasoning model spent everything it had thinking and answered nothing, and the band came back named by the reflex while a model was answering |
| `NAMING.PARTS_MIN` / `PARTS_MAX` | `1` / `3` | words one name may hold — one is a name, three are a longer name; the world does not decide which of them is a "given" or a "family" name, because that distinction is a custom |
| `NAMING.PART_MIN` / `PART_MAX` | `2` / `20` | characters of one part of a name (letters of any script, an inner hyphen or apostrophe) |
| `NAMING.NAME_MAX` | `64` | characters of the whole name as it is written down |
| `NAMING.HABIT_EXAMPLES` | `12` | names of the band shown in a naming question, so a new name sounds like the ones in use |
| `NAMING.WORD_MIN` / `WORD_MAX` | `2` / `24` | characters of a word for an idea (`ONTOLOGY.LABEL_MAX` is the ceiling) |
| `NAMING.WORD_PARTS_MAX` | `3` | words one word for an idea may hold ("red water", "cold sleep") |
| `NAMING.SPREAD_TILES` | `14` | how far from the mind that named an idea the other holders hear the word (56 m) |
| `NAMING.BAND_TILES` | `60` | the reach of a band's speech: two groups further apart keep two vocabularies |
| `WORLD.HEIGHT_CACHE_CELLS` | `16 384` | entries of the ground's lattice memo (`terrain.ts`), rounded down to a power of two and evicted by collision. It answers a height the generation pass has already computed for the same lattice point — a tile reads its own height and four gradient neighbours, and the field behind each read is twenty-two octaves of noise. It is a cache of a *pure function*: it bounds memory, never the world, it is not in the snapshot nor in the digest, and a cold process computes exactly the fields a warm one computes (four tests in `packages/world/test/determinism.test.ts`) |

Grade of the screen (`apps/web/src/render/grade.ts`, rewritten in session 74).
The hour and the weather are painted **inside the 2D pipeline** — two `multiply`
veils and one additive haze in the world layer, under the flames and the lamps —
and never as a CSS layer above the canvas: a veil over the canvas multiplies the
lamps, the fires and the HUD too, which is how a night became a grey film. The
stylesheet holds no copy of these numbers.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `NIGHT_VEIL_RGB` | `[30, 46, 92]` | the night's one colour: a real multiply, so blue survives and red does not, and a night is cold instead of grey |
| `NIGHT_VEIL_MAX` | `0.70` | the most opaque the night veil may be, at zero light. It is a cap, not a target: the survival floor below decides when it has gone too far |
| `NIGHT_HAZE_RGB` | `[10, 16, 34]` | the additive lift under the veil, so a shadow at night is blue and not black — the air's own light, not a second veil |
| `STORM_VEIL_RGB` | `[30, 44, 70]` | the storm's one slate |
| `STORM_VEIL_MAX` | `0.24` | the most opaque the storm veil may be (was `0.70` with no cap) |
| `STORM_FULL_MM_H` | `8` | precipitation at which precipitation alone asks for the storm's full weight (the veil mixes 0.2 cloud and 0.5 precipitation, normalised by 0.7) |
| `MIN_BRIGHTNESS` | `0.30` | **the floor of legibility**: the fraction of the darkest channel that must survive *both* veils at their worst (`darkestSurvivor()`, tested). It returns **0.3014**; the night alone returns **0.3824** (`nightSurvivor()`) |
| night light | `max(daylight, moonlight × 0.55)` | the one light the grade reads, from the same ephemeris as the header, the shadows and the compass. A full moon buys a **0.315** veil against a new moon's `0.70` |

Renderer constants that go with it (`apps/web/src/render/world.ts`,
`face.ts`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `WEATHER_REFRESH_MS` | `900` | how often the drawn weather re-reads the sky of its own place, in renderer milliseconds. The simulated weather moves on the scale of minutes, so this is finer than the state it follows |
| `WEATHER_SNAP_TILES` | `8` | a camera that *arrives* further than this from where it was re-reads the weather at once (`snapWeather()`) instead of easing toward it — otherwise a jump across a valley carries the old sky with it for nine frames |
| `CLIFF_FACE_TONE` | `0.86` | how much of the ground's own tone a cliff face (two or more levels) keeps: a face sees the sky edge-on and must sit *under* the grass above it |
| `CLIFF_FACE_DICE` | `6` | how far the per-tile tonal dice may move a cliff face, in 0..255 units, so a forty-tile cliff is not one flat wall |
| terrace lip | `2–3 px` | the lit lip of a cliff sprite (`textures.ts`), drawn in the cliff's **own** tone instead of the lit grass palette: a 4–7 px grass-coloured lip was the pale "chalk" line along every contour |
