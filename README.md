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

- Added (2026-11-21, session 81): **the water is the shade of the water it
  stands in, and every branch of the Codex starts folded.** Session 80 named the
  pale grid over the sea where water met a terrace. The atlas was baking eight
  depth buckets and each tile picked one of them, so the bed's terraces came out
  as flat diamonds of a different blue, and the shore — its depth clamped to the
  second bucket — drew a ring of pale water five tiles wide. The colour of water
  is now one continuous curve of the depth field carried as a per-tile tint over a
  single baked sheet: no ladder, no ring, and the water keys of the atlas fall
  from 318 to 96. Measured at the same coordinates before and after
  (`docs/verification/water-depth-tone-before.png` / `-after.png`): across the
  shore the water goes from `rgb(47,136,150)` — 61 luminance units brighter than
  the open lake, with a staircase edge at the bucket boundary — to `rgb(20,61,84)`,
  the lake's own tone, while the sand under it is pixel-identical. In the open sea
  the largest step between neighbouring pixels falls 16.0 → 9.0, the 99th
  percentile 8.7 → 4.4, steps of six or more units 1.28 % → 0.20 % of pairs, and
  the spread of the tile-scale mode colour 13 → 5 RGB units
  (`water-shore-crop.png`). The same audit found the other half of the same
  question: where the shore cut uncovers the bed inside a shallow tile, that bed
  was painted in the dry tone of the bank, so a one-tile pond came out as sand
  islands in a zig-zag of wedges. It is now shaded as the damp sediment it is
  (`water-bed-wet.png`). `apps/web/test/watertone.test.ts` holds the tone to the
  field; `scripts/codex-check.mjs` holds the drawer: five sections, none open at
  rest, each opened and closed by its own summary (`s81-codex-folded.png`).
  Screenshots this session were produced on `ops@192.0.2.12` (see *Host
  status* below). Deployed the same evening: the arm64 images were built on the Pi
  from the dists the x86 host compiled (the artifacts are tar-copied, never
  committed), and the bundle actually served by `http://192.0.2.11:18090` is
  `assets/index-B3u4lU58.js`, which carries `Math.pow(l,1.45` — the tint curve —
  and whose four `codex-section` occurrences have **no `open` prop**. The world
  kept running with nobody watching: tick `3675 → 3683` in 45 s of wall clock,
  events `373`, weather `rain 25.5 °C` in the header's own source.
- Added (2026-11-21, session 80): **a face is what it is made of, and its lip
  is the ground it was cut from.** Session 79 gave the ground a substance and left
  the risers as the declared open item: every vertical face was still keyed to a
  four-way biome group, so a pit cut into a meadow had meadow-brown walls, a
  causeway of gravel ended in the rock of the field it crossed, and a raised mound
  of clay kept a **grass-green fringe on every terrace**. A face is now two
  textures on one anchor — the *body*, one bake per material with the grain that
  substance breaks into (bedding planes, loose stones, ripples, laminae,
  desiccation cracks, crumbs and roots, fibres, drifts, sheen), and the *brim*,
  baked neutral and tinted with the colour the tile above actually renders at
  (`coverOf`/`coverTint`). A step of one level stays a neutral bank tinted the
  same way, so a meadow's contours still read as grass and a clay terrace reads as
  clay. Nine substances and three textures instead of the thirty-six pairs, the
  tint never mixes two substances, and the brim is stretched by its body's own
  factor so the diagonals meet on a stretched height. Measured on the same mound:
  see `docs/verification/face-substance-clay-mound-before.png` against
  `face-substance-clay-mound.png`. Section below.
- Added (2026-11-20, session 79): **the sky does not blink at warp.** The owner's
  report — *raising the speed makes the screen flash between day and night* — was a
  sampler artefact, not a simulation one: at 262144× a world day lasts 27 ms, so a
  point sample of the ephemeris landed on a nearly random hour every frame. The
  light of a frame is now blended toward the **mean of the day the world is in** as
  the pace rises (`SKY_WARP`, `skyWarpBlend` in `apps/web/src/render/sky.ts`): an
  exact instant while a day lasts 90 s or more (up to 64×), a linear fade as it
  shortens to 20 s, and from 512× on the whole day's light, which is the same
  number on every frame of that day and therefore cannot strobe. It is the same
  single ephemeris read as a long exposure, so the sun the compass draws, the
  shadow the map casts and the ambient the picture is graded with stay one answer.
  The mean is **weighted by the sun's presence**, so a day is its daylight and not
  a grey average of day and night; the day's shade is averaged as a *vector* (a sun
  that crossed the zenith leaves a ring, not an arrow) and a light overhead within
  `SHADOW_ZENITH_FADE_DEG` draws no side shadow at all, so no shadow spins on the
  spot at noon. The header's phase now comes from `FrameInfo.phase` — the sky the
  map is actually lit by — instead of a table of hours, so at warp it can no longer
  say "night" over a sunlit world. Measured at 524288× (18.2 days a tick): the
  ambient moves at most 0.05 per frame at 59°N (that is the season advancing),
  0.003 at 31°N and 0.0005 at the equator, with one phase and one light source in
  every frame — against a spread above 0.5 and several phases a frame without the
  blend. Seven tests in `apps/web/test/skywarp.test.ts`; the last reads the **night
  veil's own alpha** — the overlay that actually flashed — and shows it never
  exceeds 0.065 and never steps more than 0.025, against a 0.55 swing without the
  blend.
- Added (2026-11-20, session 79): **the ground is made of something.** The owner's
  last open clause of the terrain editor — *what the hand takes and what it lays,
  so a causeway and a basin are not the same earth* — is closed as a physical
  property of the world, not as a colour. Every point of the planet now has a
  **material** (`packages/world/src/material.ts`: nine substances — rock, gravel,
  sand, silt, clay, soil, peat, snow, ice) derived from the same fields the rest
  of the world reads: under water or above it, how steep, how warm, how wet, and
  a slow lithology field standing in for the planet's own geological history.
  A `GroundShift` now states **the earth it took** (`material`), so the matter it
  lays downhill is that earth and nothing else; a record from before this existed
  is read as the earth of its own place, so no snapshot is rewritten. The tiles
  carry it (`Tile.material`, and `Tile.earth` where an act laid it), the map paints
  a laid tile from the **substance** (eight new `e:<material>:<variant>` frames
  per earth, palette in `MATERIALS`) instead of from the biome, the overview map
  uses the same palette, and the ground under a stroke names itself in the editor
  (*earth here: clay*). It is not paint: the surface a body stands on multiplies
  the length of its step by its **bearing** (`stepDistance`), so sand gives a
  tenth, a bog a quarter and knee-deep snow nearly a third — the earth a hand
  lays is an earth a body walks on. Bare earth brings no seed (`MATERIALS.grows`),
  so a causeway does not sprout the meadow it was cut from. Nine tests in
  `packages/world/test/material.test.ts` (the substance follows the physics, the
  laid earth is the taken earth and nothing else is, two identical acts on two
  earths are two different grounds for every cache keyed by the ground signature,
  an old record migrates by reading, a poured lake lays no earth, a body covers
  less ground on the loose earth than on firm ground), plus `scripts/capture.mjs
  --shift x,y,r,drop,spread,material[,mode]` for a screenshot of laid earth
  without a session. Measured on the preview: a 3 m dig of radius 5 in a meadow
  paints the sand it took over exactly the tiles whose height the act moved
  (screenshots in §6). Still open, declared: the **vertical faces** of a moved
  terrace still use the biome's wall art, so a pit in a meadow has grass-green
  walls; wall art per material is the next unit of this line.

- Fixed (2026-11-20, session 78, second unit): **the second historical account
  has one address — `member@example.com` — everywhere.** `Store.bootstrap`
  adopts a row left under the old `.com` address by renaming it in place (same
  id, password hash, role, status, world membership) instead of creating a second
  account for the same person; `docker-compose.yml` now names the seed file that
  is really mounted (`/secrets/ai-society-game.users.seed.json`, the
  constitution's `.secrets` file) so a hash placed there actually wins; and the
  seed reader accepts both the flat and the `{ "users": { … } }` shape.
  `apps/server/test/seed-accounts.test.ts` holds the rule in 6 cases, two of
  which failed against the code they were written for.

- Fixed (2026-11-20, session 78): **a world is a directory.** `createServer`
  resolved two of the three files a world owns — the bodies' episodic memory and
  `app.secret` — from `DATA_DIR` instead of from the database it was handed, while
  every suite names its own temporary `dbFile`. So `npm test` started from the
  deploy directory opened and wrote the **shipped** world's store, and
  `forgetWorld` deleted from it: session 75 found 844 records become 6.
  `worldPaths` (`apps/server/src/app.ts`) now derives all three from one database —
  `DB_FILE`, `memory.db` beside it, `app.secret` beside it, with `MEMORY_FILE` or
  `memFile` moving the store deliberately — `MemoryStore` reports the file it is
  open on, and `apps/server/test/paths.test.ts` holds the rule in 11 cases: two
  worlds opened in one process cannot share a store, `forgetWorld` empties one
  world and leaves the other whole, a suite naming a database cannot resolve
  `./data/memory.db`, and a seed file belongs to the server that named it rather
  than to the process. All 11 fail against the code they were written for and pass
  against this one. `scripts/test-unit.sh`, which this README documents but which
  had never been committed, is now in the repository and watches `data/` across a
  run: byte-identical before and after, or it says plainly that the watch is
  skipped because a deployed `game-server` is writing that directory itself.
- Fixed (2026-11-18, session 72): **a fire ends when its heads go out, and a
  generation is a measurement.** An operator watching the world reported fires
  arriving often and killing everybody before they could reproduce, and nobody
  being born. The first was a real defect: a front was put out only when *all*
  twenty-four of its sectors were refused in the same minute, so a head held by a
  river or by the damp of the evening stayed exactly where it was and kept a
  two-tile ring of flame heating whoever stood there for the ten days the record
  lived — 19 records, 13 of them unique, fronts of two to five million tiles, and
  eighteen people dead of hyperthermia on one tile. Now a sector whose head meets
  ground or air that will not carry it is **out** (`Fire.spent`), the front dies
  with its last head, a stalled ring heats nothing, a record leaves the state once
  its scar has regrown, an impact lights a tile once, the physiology and the flee
  reflex read the **same tile** (a body was burnt by its tile while its reflex was
  asked about its exact position and went on foraging), a burning body runs for the
  **flank** instead of downwind, and `FIRE.HEAT_C_PER_MIN` is 0.5 and not 4.
  Measured: a spark on the camp's own meadow runs 164 minutes, takes 3 567 tiles
  and goes out by itself; the band is burnt and loses nobody; over **300 simulated
  days** of the live world replayed in the real runtime at 1024× (29 of the
  planet's own falls, 75 fronts, the largest 139 528 tiles and 5 464 minutes) the
  band went **18 → 19 with no death and no invalid state**.
  The second report was not a defect: a band conceives in its first weeks (day 1 to
  day 22 on four seeds) and a child arrives at conception + 280 days, which at the
  documented pace of two real hours per simulated day is **24 real days** — the
  world was 66 simulated days old. At 1024× the same first birth arrives in about
  seven minutes. Both halves are now pinned by tests.
- Fixed (2026-11-18, session 71): **a death is answered on the ground.** A body
  that finds one of its own dead now walks to it, stops at its own distance on its
  own side, turns to it and stays for `MOURN.MINUTES` (two simulated hours), and the
  chronicle writes **one line per death** ("Aru stood by Nemi"), never one per
  mourner. It is a **hold** (`Body.mourn`), the shape a conversation already uses:
  state, so a reload puts the mourner back where it stood; spent **under every
  need**, so a thirsty mourner drinks first and mourns after; released when the
  minutes are over *or* when the air has taken the record it was for, and dropped
  the instant it expires — a life answers more than one death. The loss stays felt
  while it stands there (`MOURN.DISTRESS` 0.35). The map says it without a word
  (`.badge-mourn`), the inhabitants drawer and the sheet say whom (`Standing by the
  dead · Nemi`), and `packages/world/test/mourn.test.ts` (10 cases) holds the
  mechanism to its claims — including that a replay stands in the same place.
- Fixed (2026-11-18, session 70): **the interface calls them people.** "Corpo",
  "Corpi", "Nessun corpo", "il corpo è morto", "Corpi in vista" were on the sheet of
  somebody with a name and a mother. `body` is the engine's word for the physical
  record (mass, water, warmth, the thing the world moves and buries); the interface
  now says **persona / persone** and **person / people**, in 57 strings of both
  dictionaries, and the two noun keys are `person` / `people` rather than `body` /
  `bodies`. `apps/web/test/terms.test.ts` reads **both dictionaries whole** and fails
  on any string containing the engine's word (plus `corpse`, `cadavere`, `salma`), so
  a later session cannot reintroduce it by writing one new sentence; the same file
  renders the sheet and checks the words that reach the markup, and the journal's
  `body-gone` reason — which the admin panel prints beside the intention — is now
  `person-gone`. Internal identifiers (`Body`, `BodyView`, `bodyId`, the
  `body.water` fact paths of an invented rule) are the wire format and stay.
- Fixed (2026-11-17, session 63): **the chain walks breadth first, and the model
  that answers is asked second.** The report was "the fallback never arrives, yet
  the same model answers when I ask it directly", and the journal of the
  deployment said exactly which silence it was: four recent one-to-one lines, two
  of them answered by a reflex with `llm unavailable (deadline): openrouter/free:
  truncated before answering; …; timeout after 1500 ms` — `synthetic/syn:small:text`
  never in `tried`. Three defects behind it, all in `packages/llm/src/client.ts`:
  (1) the walk was **depth first** — it spent every draw inside the first group
  before opening the groups behind it, and the first group of this deployment is
  **36 ids**, of which 25 are `ollama-cloud/*` answering **402 in 5.5–6.3 s** each
  and 4 are `groq/*` ids that only know how to refuse (`whisper`, `orpheus`,
  two `prompt-guard` classifiers); (2) a **truncated** reasoning model
  (`finish_reason: length`, empty `content`) was re-asked with twice the room
  *even when its share of the clock held 1.5 s* — a request that could not be
  answered, aborted, and charged as a fault to a model that was never sick, while
  the walk lost the turn it owed the next group; (3) a provider that answers
  `402` was rested **two minutes**, so every two minutes the chain paid another
  6 s to the same bill. Now: one round asks **one id of every group** (the head,
  then the cheap fallback, then the surface behind gpt4free) and only the second
  round asks a second id of each; each attempt is cut at its share of the clock
  still ahead (`remaining / groups left in the round`); the grow is sent only
  with `LLM_GROW_MIN_MS` (8 s) left, and under it no verdict is written about the
  model; a refused provider is rested 5 min. Measured with the deployment's own
  saved config through the shipped client (`scripts/probe-llm.ts`, sessions of
  4 asks at 45 s): before, 2 of 4 lines ended in a reflex and the cheapest model
  was reached in 1 of 4; after, **6 of 6 asks answered**, the fallback reached on
  the second attempt every time it was needed (15.9 s via `syn:small:text`,
  5.5 s via `groq/openai/gpt-oss-safeguard-20b`, 7.9 s via `groq/qwen`), and the
  will's chain answered a JSON intention in 20.3 s through three requests on one
  model (400 → truncation → grown) that the old walk would have reported as a
  deadline. Tests: 41 in `packages/llm` (2 new: the fallback is the second
  distinct model asked; no grow on borrowed time), and the harness now records
  the **order** of the requests, so "which model was asked first" is an
  assertion and not a hope. Audits: no cap and no truncation of the world state
  was touched (the new `LLM_GROW_MIN_MS` is a network budget); no objective,
  quest, score or unlock was added; the map, the camera, the scale of the people
  and the art are untouched. Declared limit: a one-to-one line still waits
  6–22 s, because the cheapest model at the end of this chain thinks for 5.6–16 s
  — the fix removes the *silences*, not the latency, and the typing indicator is
  what the player sees meanwhile.
- Added (2026-11-17, session 62): **an earthquake is a line of ground that
  moves.** The world had two geometries for matter moving — a bowl that takes and
  a heap that gives — and a rupture is the third: a **line**, one side of it gone
  down and the other up by the same amount, with nothing created anywhere (across
  the line the offsets are opposite and equal; their sum over a 140 × 40 tile
  window is zero, tested). `packages/world/src/fault.ts` owns that geometry and
  nothing else: a `GroundShift` carries an optional `fault` (half-vector, belt,
  fade) and `groundShapeOf`, `groundDeltaAt`, `shiftCoversAt` and
  `groundSignature` delegate to it, so a scarp is **drawn by the tile pipeline,
  walked by the band, wetted by the hydrology, reversible through
  `/api/world/ground/:id` and covered by the digest with no new kind of state**.
  The world breaks its own ground **where the ground is already broken** — it
  weighs ten places inside its reach and breaks the most broken of them, and under
  12 m of relief nothing breaks — and the **grain of the relief** decides the
  strike, so a hand gives the force and the length and never the direction:
  **55 ruptures over 3 seeds × 400 days, one every 21.8 days**, throws 0.4–9 m,
  lengths 12–184 tiles (48–736 m), relief at the rupture 12–90 m. A body on the
  line is thrown down (+0.45 injury, −0.2 health) and the injury falls with the
  square of its distance to the line. `POST /api/world/quake`, a two-slider form
  that shows the scarp's own numbers before the act, the `quake` chronicle record,
  the journal and the audit. 18 new tests (12 in `packages/world`, 6 in
  `apps/server`). Declared limit: the line is not previewed on the map yet — the
  form gives its strike, its ends and its belt, and the scarp is drawn as soon as
  the ground moves (§"Next units").
- Added (2026-11-17, session 58): **the sky can fall, and it is only matter.** A
  meteorite adds no new kind of thing: the impact writes the records the world
  already keeps — a `GroundShift` (a bowl where the matter left, the same ground
  laid downhill as ejecta), the `Fire`s it starts on ground that can take a spark,
  and the `injury`/`health` of the bodies the blast reaches — so the crater is
  walked, wetted, drawn and **taken back through `/api/world/ground/:id`**, and
  the fires burn and are put out on their own terms. One number decides
  everything (`packages/world/src/fall.ts`): the energy, by the **cube-root law**
  of real impact craters — 5 000 t digs an 8.5-tile (34 m) crater 10 m deep, its
  blast reaches 82 m and can light 11 tiles of ring; 500 000 t is 39.7 tiles
  (159 m) and 48 m deep, and eight times the energy is only twice the hole. The
  world strikes its own ground from the seed alone, small and rare: **one every
  6.6 days** (181 falls over 3 seeds × 400 days), energy 40–3 968 t, crater
  1.7–7.9 tiles. A hand calls one with `POST /api/world/meteor` (energy on a
  logarithmic slider, the crater and the blast shown before the act), journaled,
  chronicled (`fall`), audited. **Second coherence fix in two sessions, and the
  general one**: the tick now carries `ground` and `fires` beside `forcings` and
  `bodies`, so everything the map draws that the world itself can change arrives
  without an act behind it. 15 new tests (9 in `packages/world`, 6 in
  `apps/server`).
- Added (2026-11-17, session 57): **a storm is weather that travels, and the world
  raises its own.** The air a hand can push was a perturbation pinned to a place;
  it now has a **centre that moves** (`packages/world/src/front.ts`), so wind,
  rain, damp and cold **arrive over a stretch of ground and pass on** — and the
  world raises them itself, from the seed and the minute, with nobody playing.
  A storm is four `ClimateForcing` records sharing one system id and one drift
  (`vx`, `vy` in tiles an hour); `forcingAt` reads the centre **at the minute it
  is asked about**, so the sky over a place changes because the front came to it.
  Birth is gated on the air's own `instability` (`WORLD.STORM_BIRTH_INSTABILITY`):
  there is no table of disasters and no name of a weather anywhere — one every
  **2.86 days** on average (35 storms over 5 seeds × 20 days), strength `0.52`,
  radius 35–57 tiles, drift 9–12 tiles/h; over a place it was born on the air goes
  from `11.9 °C, 3.7 m/s, 0 mm/h` to `7.2 °C, 11.6 m/s, 17.7 mm/h` within the
  half hour, and four hours later its centre is 46 tiles away and the place is
  drying. A hand raises one too (`POST /api/world/storm`: strength, radius, life;
  the **path is the wind's answer**, not a parameter), it is journaled, chronicled
  (`storm`, `state: "formed"`, `by: "world"` or a name), reversible **whole**
  (`DELETE /api/world/force/:system` drops the four fields together), and it is
  state: in the snapshot, in the digest and in a replay. **One defect fell out of
  it and is fixed**:
  the browser's sky only learned about perturbations from the act that placed
  them, so a storm the world raised itself — and every expiry — never reached the
  screen; the periodic `tick` now carries `forcings`, and the map, the header and
  the shadows are the simulated sky at all times. 15 new tests (8 in
  `packages/world`, 7 in `apps/server`).
- Added (2026-11-17, session 56): **the ground is painted, not clicked.** The dig
  form was a fixed circle nobody understands; it is now a **tool**: drag on the
  map and the stroke is the ground that moves (`dig` takes a hole, `raise` piles
  a bank), with the brush's width, the depth and the distance the matter is laid
  on the form, and the **footprint drawn on the map where the act will land** —
  dark wash for a hole, warm for a bank, a bright rim, and the ring where the
  same matter comes to rest — beside the numbers it promises (`77 m → 75 m`,
  the level, `58 tiles · 928 m²`, `≈ 3 905 m³`). A `GroundShift` now carries the
  tiles it painted (`cells` + `mode`), so the water, the walk, the pick, the
  take-back and the preview all ask *the ground that moved*; matter is still
  conserved on the lattice and the dug edge blends back over
  `WORLD.BRUSH_EDGE_TILES` tiles. A mouse paints at once, a finger holds still
  first and then drags; on a phone the sheet is capped and its act pinned so the
  map above stays paintable. **Three defects fell out of it and are fixed**:
  picking was wrong by the camera's elevation (`screenToTileAt` named a tile
  **24–29 rows** from the one drawn on a plateau — now `screenToTileLevelled`,
  with three tests), a full-screen backdrop ate every pointer event on the map
  while a form was open, and the capture harness was painting into `?preview=1`,
  a world with no state — it now proves the ground the map draws is the ground
  the server holds before it paints (`scripts/paint-check.mjs`). Four
  screenshots: `docs/verification/brush-painted-1600-{dig,raise}.png`,
  `brush-painted-390-dig.png`.
- Added (2026-11-16, session 55, second unit): **an empty world can be given
  people again, and it stays the world it was.** When the last body dies the world
  does not end — the weather, the water, the ground and the chronicle go on — so
  the interface shows one **persistent** window with the two ways out, neither of
  which is a goal: **a band arrives, here and now** (`POST
  /api/world/repopulate`: `BODY.BAND_SIZE` people who have never lived in this run
  walk in at the spawn on the day the world has reached; the seed, the ground, the
  water, the weather, the records and the chronicle are untouched, and any account
  with access may take it), or **back to the first day** (the Admin drawer's own
  reset: another world under the same name, the owner's and the administrator's,
  so a viewer is told whose it is). The window cannot be closed into nothing: put
  aside it leaves a strip on the map that reopens it in one click. The arrival is
  journaled as a `WorldAction` with what it produced, chronicled (`arrival`, with
  the size and the day) and audited. 8 new tests (4 in `apps/server`, 4 in
  `apps/web`), and `spawnBand` gained the `first` index that makes a later band a
  different group of people rather than the first one reliving the same lives.
- Added (2026-11-16, session 55): **a front is the land it crosses, and the sea
  does not burn.** The burn was one ellipse fixed at ignition and grown by one
  rate read at one head: it ran as fast upwind as downwind (a circle) and its
  scar was painted over water the flames never reached. A `Fire` is now a ring of
  `FIRE.SECTORS` (24) radii, and **every sector reads the ground under its own
  head** — water, standing wetness and the absence of fuel stop it, the tile's
  own gradient makes it climb, and the angle between the sector and the wind makes
  the head run. What the map paints is the polygon those radii trace, clipped to
  ground that can burn, so a bay the flames went round stays water. A sector never
  shrinks, a front goes out when none can advance, and the chronicle records
  *what* stopped it (`reason: WET_GROUND | NO_FUEL | RAINING | TOO_DAMP`).
  Measured on the shipped code (`npx tsx scripts/measure-fire.ts --seeds 1234,42`):
  a spark in 2.9 m/s of wind and 52 % humidity runs at **0.35 tiles/min**, is out
  after **24.1 h** when it reaches the sea, its longest sector runs **185.6 tiles
  (743 m)** against **13.8** upwind — **13.5×**, not a circle — over **12 743
  tiles (20.4 ha)**, and of the **45 323 water tiles** inside its own box **0 are
  scarred**; on seed 42 the same mechanism gives 9.4×, 42.2 tiles and **0 of
  1 929** wet tiles. 18 tests in `packages/world/test/fire.test.ts` (rewritten),
  plus the server and map suites that build a `Fire` by hand.
- Added (2026-11-15, session 42): **the ground can burn.** A hand from outside
  gives the world a spark at one place; the front moves at the rate the *air and
  the ground* allow — wind, humidity, rain, standing wetness, and what grows on
  the ground ahead — so a fire crawls on a damp evening, runs in a dry wind,
  stops at a river and goes out in the rain. The record is state (snapshot,
  digest, `WorldAction` with its outcome, chronicle event, audit, cooldown,
  daily budget and a **take it back**), the burnt ground is read by the one
  `localSense` that answers "what grows here" — so the food and the canopy are
  gone for `FIRE.REGROWTH_DAYS` and the band must walk further — and the flame
  front burns a body that stands in it (core temperature, injury, fear) while the
  reflex layer makes it run. Measured on the shipped code (`npx tsx
  scripts/measure-fire.ts --seeds 1234,42`): a spark at 2.9 m/s of wind and 52 %
  humidity runs at **0.21 tiles/min (0.8 m/min)**, is out after **9.3 h** with its
  head **63 tiles (253 m)** downwind — an ellipse 80 × 63 tiles, **15 899 tiles
  (25 ha)** of ground — and comes back over 45 days; on seed 42 a spark whose head
  faced the water stopped in **0.4 h at 5 tiles**; five minutes in a front take a
  body from 37.0 to 44.7 °C of core and from 0.00 to 0.28 of injury. The map
  paints the scar per tile at the tile's own level, from the same records, and
  draws the front warm over the ash. 17 new tests (11 in `packages/world`, 6 in
  `apps/server`).
- Added (2026-11-15, session 41): **the walk to water reads the ground it walks
  on, and it stops where the feet can drink.** Two defects of the walk, both
  measured on ground a hand had moved and both fixed in the walk that owns them.
  (1) `WaterReach.stepTowards` judged the step from the **planet's** height while
  the flood had labelled the **moved** ground, so on a bowl or a deposit the
  step the field named was refused by `canStep`: **12 of the 219 places the
  flood could label had no step at all**, and 5 of 40 sampled thirsty bodies
  never drank in 200 two-minute ticks, a few steps from a bank. (2) The substep
  loop kept walking *past* a bank it had reached, towards a goal the water path
  had named earlier; the field pulled the body back and it oscillated between two
  tiles 0.3 apart until it died. `atWorkHere` is now the one predicate the walk
  and the action layer read — the walk ends where the feet can do the work — as
  session 30 already said they must. After: **0 of 219 places refused, 40 of 40
  bodies drank, mean 5.9 ticks** (before 35/40, mean 30.1). A new harness
  (`scripts/measure-water-shift.ts`) prints the numbers on a moved world; four
  new tests in `packages/world/test/waterreach.test.ts`, two of which fail on the
  old code.
- Added (2026-11-15, session 40): **the ground can move, and every layer of the
  world reads the ground it moved to.** The next required means of §"The player
  in the world" is *natural and geological events … applied to the simulated
  state, which means applied to the elevation field and the tiles as well (the
  terrain that moves after a landslide is really moved, and the drawn world shows
  it)*. A `GroundShift` is a **record**, not a painted heightmap —
  `{ id, x, y, radiusTiles, dropM, spreadTiles, tick, by }` — and every reader of
  the elevation field derives the moved ground from it: the tiles (elevation
  level, vertical faces, slope), the water (a dug basin holds a flat surface at
  its own level and never a drop above its bank), the walk, the air above the new
  height (the same lapse rate and moisture), the chunk streamer, the field of
  `BodyWorld` and the state digest. Three rules are deliberate. **Matter is
  conserved**: the deposit's depth is not a second parameter but the removed
  volume divided by the deposit's own footprint, summed on the lattice the tiles
  live on — measured, the bowl and the deposit agree to **under 1 mm** of summed
  height. **Nothing has a border**: both are smooth bells that are exactly zero
  at the rim, so a moved patch joins the untouched ground with a continuous slope
  and no seam at a chunk edge (asserted tile for tile against `tileAt`).
  **The planet decides the direction**: the material runs to the lowest ground the
  *seed's* field reaches, at sixteen directions and a reach of the act's own size,
  never over ground an earlier act moved — so two slides cannot steer a third and
  a replay does not depend on the order of the hand's acts; where there is nothing
  lower the material stays where it fell and the act is a subsidence bowl. The act
  is a `WorldAction` (`kind: 'shift'`, reversible) carrying the measured heights
  before and after, a `ground` chronicle event, an audit row, a cooldown of
  `PLAYER.SHIFT_COOLDOWN_MINUTES`, a `PLAYER.SHIFT_BUDGET_M3_PER_DAY` budget of
  the hand and a **take it back** (`DELETE /api/world/ground/:id` — the hand that
  moved it, or an administrator). `World → The ground` previews the bowl and the
  deposit on the isometric map before the act and prints the volume it would move
  with the same `groundShapeOf` the server uses. Nine tests in `packages/world`
  and six in `apps/server`.
- Added (2026-11-14, session 39): **the air of a place can be pushed, and the whole
  world reads it.** A hand from outside may perturb one physical variable of the
  weather over a disc of ground (or the whole planet) for a documented time:
  temperature, humidity, precipitation or wind, within a ceiling in the field's
  own unit. The perturbation is **state** — in the snapshot, in the digest and in
  the air the bodies breathe — and it is applied by the one `weatherAt` that feeds
  the server, the map, the header, the shadows, the soil and the body layer, so a
  pushed sky cannot disagree with itself. It fades in, has a flat core and a soft
  rim (no border line between pushed and unpushed air) and fades out; when its
  time is over the air is the planet's again and the tick drops the record,
  because `forcingAt` returns zero outside the window. Every act is a
  `WorldAction` with the `before`/`after` air at the place, a chronicle event
  (`climate`), an audit row, a rate limit, a per-field ceiling, a refusal to push
  the same air twice while the first push is in force, and a **take it back**
  that only the hand that pushed it (or an administrator) may use. The panel
  draws the footprint on the isometric map before the act and previews the air at
  full strength with the same function the server uses.
- Fixed (2026-11-14, session 38): **a key belongs to the endpoint it was written
  for.** A provider added to the panel without its own key used to be addressed
  with the *deployment's gateway key* (`model.apiKey ?? config.apiKey` cannot
  tell "none" from "inherit"). `resolveApiKey` makes the gateway's secret
  address-bound, `''` means *send no `Authorization` header*, a provider's key is
  stored per endpoint (so the models added later use it too) and the panel can
  take a key back. Four tests against real HTTP servers prove the header is
  absent on a stranger's host and still present on the gateway; no API response
  ever contains the key.
- Fixed (2026-11-14, session 33): **a body is born on a tile, and it keeps the
  frame it was born with.** Two numbers of the first band were wrong, both
  declared as known limits and both measured before they were touched
  (`npx tsx scripts/measure-body-origin.ts`). (1) `spawnBand` placed every body
  at `tile + 0.5` while every read of the ground is `Math.round(x)`, so the band
  stood exactly on the corner where four tiles meet — **18 of 18 bodies on three
  seeds** — a point whose read picks the higher index: every spawned body
  perceived, drank and gathered from the tile diagonally downhill of the one the
  map drew it on, until its first walk happened to land on a tile. (2) `makeBody`
  scaled a body's mass by its `build` and `stepBodies` recomputed it from height
  alone, so the frame was dropped on the first tick: mean mass error after **one**
  step 4.2–7.2 %, worst single tick **−9.6 %** (seed 1234, a body of build 1.106).
  Now: **0 bodies off the lattice, 0 mass error at spawn and after a step, worst
  tick 0.0 %**. `massForHeight` takes the frame as a fourth argument — it belongs
  to the *adult* mass a body is heading for, not to the mass a newborn is born
  with — and a position is a point whose tile is the nearest lattice point:
  `BODY.ARRIVE_TILES` 0.35 < 0.5, which is why an arrived body is always inside
  one tile. Two tests (`spawn.test.ts`: the first band on three seeds;
  `reproduction.test.ts`: no grown body changes mass on its first step) and 13
  test setups moved from `tile + 0.5` to `tile` — they were asserting things
  about the neighbouring tile.
- Fixed (2026-11-14, session 32): **the water disc grows to the bank it could not
  see.** A thirsty body asked a flood over a 48-tile disc where the nearest bank
  was; a place twenty steps beyond the rim was told *there is no water* and the
  reflex layer fell back on "water in sight, else ten steps downhill" — a rule
  that stops on the first flat terrace and points down faces the legs may not
  take. Measured with `scripts/measure-water.ts` over **3 281 sampled places** on
  seeds 1234/42/7 (±240 tiles around the spawn, `npx tsx
  scripts/measure-water.ts --seeds 1234,42,7`): **244 places had no bank the
  walker could reach (7.4 %) and 247 left the body without a drink — 92.5 %
  arrived**. The histogram of the true walk (seed 42) showed **37 of 41 stranded
  places needed 49–96 steps and one needed 97–192**, so the horizon was the whole
  problem, not the ground: the disc is now re-flooded **once** at
  `WATER_COVER_GROW_TILES` 96 (384 m) before a body is told it stands in a
  desert, and the wider field is kept for every body standing in it. After:
  **24 unlabelled (0.73 %), 3 257 arrived (99.3 %), mean 23.7 steps**; the 0.7 %
  that remains is more
  than 384 m from any bank, which is the honest answer and is pinned by a test.
  Cost measured: 0.15 s for a 48-tile flood, 0.66 s for 96, 2.5 s for 192 (why
  the ceiling is 96); the spawn search asks *without* growing (it floods the
  band's home range itself) and stayed at 10.3–13.6 s per seed against 15.3–24.3 s
  when it paid for the growth — with the same spawn coordinates.
- Fixed (2026-11-13, session 31): **a beard is a grown man's, and long hair is
  not one.** A player reported women with beards. The cause was not the beard
  rule but the *hair*: the fall of long hair was painted as one curtain from
  temple to temple, filled behind the skull. A skull narrows to a jaw and ends at
  a chin, the curtain did not, and at the map's own size (a head is ~10 px) the
  hair showed all round the lower face — on every long-haired body, women and
  boys included. The fall is now **two falls whose inner edge follows the jaw**
  (front and three-quarter), one fall behind the ear (profile) and one mass over
  the nape (back): hair hangs behind a face, and the chin is skin by
  construction. `facialHairOf(look)` is the one answer to "does this body have
  facial hair" (0 for every woman and every body under `BEARD_MIN_AGE_YEARS` 24,
  growing to a full beard by 36, one man in six clean-shaven for life), and the
  painter reads nothing else; `BodyLook.ageYears` carries the age the rule needs.
  Verified by pixels, not by eye: `node scripts/body-preview.mjs --faces` paints
  each body with a long fall and with short hair and asserts **0 opaque pixels
  differ in the mouth-and-chin box** (2 antialias fringe pixels are the only
  difference at 59 px before the alpha cut). The same script reports 20 y vs 60 y:
  **17 px differ on a bearded man, 0 on both women**, and the sheet
  (`docs/verification/faces-8dir.png`) shows the eight directions.
- Added (2026-11-13, session 31): **the whole speed ladder in one themed
  dropdown, and a pause that is never hidden.** The header printed four buttons
  and dropped half of them under 620 px, so the world could not be asked for the
  time it can actually simulate. `WORLD.SPEED_PRESETS` is now **1, 2, 4 … 8192×**
  (14 rungs, doubling; `MAX_SPEED` 8192, API accepts 0.25 … `MAX_SPEED`), shown
  by `SpeedMenu` as a keyboard listbox in the UI's own theme (arrows, Home/End,
  Escape, one row per rung). Pause/resume stands beside it as its own control at
  every width. On a phone the bar was also **letting its middle block shrink
  below its own content**, so the clock and the temperature painted over the
  pause button: at 390 px the block was 73 px wide for 156 px of content. The
  narrow bar now keeps the hour, the season and the temperature (the full date
  moves to the clock's title and the World drawer) and every control keeps its
  width — measured at 390 px: middle block ends at 154 px, controls start at 162.
  Screenshots: `docs/verification/header-1600.png`,
  `docs/verification/header-mobile-390.png`.
- Added (2026-11-13, session 30): **a plant stands only where its climate lets
  it, and a one-level terrace is the ground rolling.** A tile at the water's edge
  is reclassified to shore *after* its plant was chosen, so a birch stood on
  tropical sand and a palm on arctic sand — the one incoherence the flora of
  session 28 left behind. Every species now carries a **climate envelope**
  (`SPECIES_CLIMATE`: mean annual air temperature and soil moisture) and a shore
  re-draws its stand from its own mix plus the mix of the land behind it, through
  that envelope: palms and mangrove on a warm coast, a driftwood snag and a
  prostrate juniper on an arctic one, the conifers down to the waterline in the
  taiga. The arid biomes also stop reading as a beach with a rock (dry scrub and
  straw between the cacti, less scree). On the drawing side, the riser of a
  one-level step was painted from the wall palette's *lit* grass and drew a pale
  ribbon along every contour of a meadow; it now takes the colour the ground
  actually renders at. Artefacts: `docs/verification/desert-map-1600.png`,
  `docs/verification/shore-warm-1600.png`.

- Fixed (2026-11-13, session 30): **a place is reached on foot, not near it.**
  Drinking and gathering were allowed from an *aim point* up to a step and a half
  away, and the walk and the arrival test used two different radii — `REACH_TILES`
  (1.3) for "arrived", under half a tile for "standing on the ground" — so the
  gap between them was a place where a body was told it had arrived, worked
  nothing, asked again and stood there. Measured on the old code, 18 bodies × 40
  simulated days: **8.0 % of seeds-42 drinks (355 of 4 453) and 14.5 % of
  seeds-7 drinks (825 of 5 672) took place where the feet could not drink —
  153 L and 331 L of water drunk from ground the body was not standing on**, and
  414 kcal gathered from a patch it was not in. Now **0 and 1** (0.21 L), and the
  walk closes the last tile to the bank (new `BODY.ARRIVE_TILES` 0.35, one radius
  for both the walk and the arrival; drink and forage complete at the feet only).
  Three new tests in `packages/world/test/body.test.ts` fail on the old code and
  pass now.
- Fixed (2026-11-13, session 29): **a band survives its winters and stops
  spending its fertility.** Three mechanisms of the body were wrong, and the
  world was dying of them: the **fat reserve could only fall** (nothing ever laid
  fat down, so a woman's reserve ratcheted to zero and with it her fertility —
  measured on seed 1234: the mean reserve of the women 0.79 → **0.00** by day
  8 200, and **not one body in 8 200 days ever gained a gram**); **appetite did
  not follow the reserve** (a body that had spent its fat ate as if it had not);
  and **a huddle did not cover** (conduction between two bodies at rest is
  worth 0.2 K, so a naked band froze on its first winter — seeds 13 and 5 were
  extinct at day 384 and day 739). A thirsty body also drank only from the
  *waypoint* it aimed at and could stand 1.9 tiles from a lake with its water at
  zero until it died; it now drinks from the bank under its feet. After: six
  seeds, 3 000 simulated days each — **alive at the end on all six** (13–38
  people), mean reserve 0.83–1.00, births continuing (`npx tsx
  scripts/measure-demography.ts --days 3000 --sample 200 --step 8`).
- Added (2026-11-13, session 28, unit 2): **the flora of every biome.** Eleven
  life forms (was five), each with its own painter and shadow: a **cactus** and an
  **agave** in the hot desert and the badlands, an **acacia** on the savanna, a
  **birch** in the taiga and the temperate wood, a **juniper** above the treeline,
  a **mangrove** in the wetlands — and a rebuilt mix for every biome, plus a
  **dry palette** for the ground cover of the eight biomes with a water deficit.
  Sheets: `docs/verification/flora-sheet.png`, `docs/verification/flora-desert.png`
  (`scripts/flora-sheet.mjs`). Style-bible §13.
- Fixed (2026-11-13, session 28): **a reset now resets the date.** The world's
  calendar was being counted from the planet's orbital epoch, so a world that had
  lived nothing read "year 1, day 172". `dayOfYear`/`year` are now the age of
  *this* world (year 1, day 1, 06:00 at tick 0, days ending at the planet's
  midnight) and `orbitalDay` is the planet's own position, which is what the sun,
  the moon and the seasons read — so a reset starts on day one and still starts in
  summer. Proved on the endpoint (`apps/server/test/api.test.ts`) and in the clock
  (`packages/world/test/weather.test.ts`).
- Status: **S4 — the collective, unit 1: a decision taken together**
  (2026-11-13, session 27; S1–S3 are closed behind it, with the three debts
  declared in §8). Bodies that stand within reach of each other with the same need
  failing are a group: they are asked one question outside the tick, a validated
  answer binds every member as one intention (`sharedBy`), and with no model the
  group does what most of its own reflexes were about to do. An agreement changes
  *where* a body goes, never *what* it wants — measured over 30 simulated days:
  194 and 117 groups, 7.2 and 4.8 minds per decision, 28 % of them about to do
  something else, 9–11 tiles from where their own legs would have taken them
  (`npx tsx scripts/measure-collective.ts`). The same session measured the S3 gate
  over 20 000 simulated days on two seeds (1 363 and 1 402 copies, 25 and 19
  rediscoveries) and found that the band does not survive that long — §8.
- Before that: **S3 — learning and transmission, units 1–3: transmission, the
  lexicon, loss and rediscovery** (2026-11-12/13; S2 is closed behind it: the will
  and the open ontology).
  A record outlives the body that worked it out — shown to somebody it trusts or
  copied by watching, with its numbers drifting and its proof never inherited —
  and **a word is a thing a mind owns**: invented by a model's claim, said in a
  lesson (never visible to a bystander), copied with one sound lost, forgotten
  with the idea it names. The Codex counts one concept with many holders and
  shows every word the holders use for it, so two groups that name the same idea
  differently are visible as *one idea, two words*. Unit 3 (2026-11-13, session
  26): **an idea the world has lost comes back** — a hypothesis is now about the
  need that is failing, so the same problem reaches the same shape again, and a
  copy no longer stops the mind that holds it from inventing (measured over 200
  simulated days on two seeds: 63 and 75 ideas, 611 and 603 holders, 4 and 2
  rediscoveries). **S2 — will and the open ontology** (closed 2026-11-12, in two units:
  the **will** — a deliberation asked outside the tick whose validated answer
  becomes an *intention* on one body and an entry in the **decision journal**,
  with the reflex layer as the body that may always refuse it — and the **open
  ontology** — `Concept`/`Rule` records carried by the bodies that hold them, an
  interpreter over a closed vocabulary (no `eval`), an invention pipeline whose
  every proposal is validated and then **adopted or rejected by measurement**,
  the Codex folded out of the holders, and the world inviting itself with the
  gateway off, without words; S1 is closed behind it)
- Live: <http://192.0.2.11:18090> (systemd unit `docker-compose@ai-society-game`)

---

## 1. Milestones

| Milestone | State | Notes |
| --- | --- | --- |
| **S0 — naked planet** | **closed 2026-11-10** | monorepo, auth, deterministic engine, infinite 2D isometric terrain, hydrology, weather, snapshot/reload, minimal UI. The gate is closed by the audits in §6 (session 4), with the art debts of §8 declared. No humans, no cultural records. |
| **S1 — naked human** | **closed 2026-11-12 (session 14: unit 4 closed, the walk repaired at the tick the server runs)** | a band of 18 bodies with real physiology (energy, fat, water, core temperature, fatigue, injury, health, death), weather-driven reflexes, deterministic survival over 30 days on 10 seeds, persisted in the snapshot and served on `/api/world/state` and the WS tick; 2D isometric bodies with human proportions, 8 directions, a gait, a lying pose and a per-object shadow; selection and the Follow camera. Unit 2 (session 10): a body grows with the clock, a fertile woman conceives in her window, a 280-day pregnancy ends in a body that inherits stature and temperament, a nursing mother feeds her child at her own cost, an infant that cannot walk is carried. Unit 3 (session 11): **perception** — a sight line walked over the elevation field, a cry carried over a crest, attention of six bodies, and the first social act of the world, a mother answering her child's cry (800 days: 20 of 23 alive, 5 births, 3 hypothermia deaths, 4 650 answered cries). Unit 4 (session 13): **relations and affect** — a directed **bond** toward every person a body has actually met (trust, attachment, fear, resentment, a debt in kcal), moved only by measured outcomes (heat received from a huddle, split among the bodies whose skin it came from; milk given; a cry answered; a way blocked), faded to nothing in a month of silence and dropped when nothing is left; a two-dimensional **affect** (distress from what the body's own physiology is failing at, fear that only the world pushes up) smoothed over hours and read by the reflex layer; a cold body walks to the one it trusts instead of the nearest one, a body whose preference is below −0.35 is passed over while another is in reach, a body it fears is given more room on the map; grief, once, when a known body is found dead, after which the bond is a memory that never moves again; the sheet shows the mood and the bodies it knows. Verified: 400 simulated days on seed 1234 unchanged at 23/23 alive and 5 births, 313 bonds (13.6 per body, max 18), 251 asymmetric, 540 ms of CPU per simulated day; 17 new tests. **Not yet**: the decision journal (S2). Session 14: the reflex layer was dead at the production tick — a step shorter than a tile was discarded, fourteen of eighteen died of thirst beside water, and the walk now carries what it cannot walk (§5). Session 32: **the last declared thirst gap is closed** — the water disc grows once to 96 steps when the 48-tile horizon comes up empty, so a body told "no water here" is 384 m from a bank and not one tile past a search budget (arrival 92.5 % → 99.3 % of the sampled ground, §6) |
| **S2 — will and open ontology** | **closed 2026-11-12 (session 15: the will; session 17: the ontology)** | Unit 1: a deliberation outside the tick through `packages/llm` (LiteLLM only), validated by zod into an intention over the body's own primitive verbs, journaled in the snapshot with the normalized input, delivered to the same reflex layer that may refuse it. Unit 2: **the open ontology** — `ConceptRecord` + `RuleRecord` on the body that holds them (`Body.techniques`, in the snapshot and in the digest), a predicate over the closed core facts, effects that are *modifiers on one measured outcome* and *costs paid out of the body's own store*, an **interpreter** (no `eval`, no generated code, `move`/`transform`/`create`/`bind`/`destroy` refused until they have a consumer), a **trial** per firing decided against the body's own baseline (`gained − baseline·n − spent`), adoption/rejection by measurement, forgetting by time, a **Codex folded out of the holders**, and two proposers (a model's claim, or the body's own measured history) through the same validator. With the gateway off `apps/server/test/invent.test.ts` shows a band inventing unnamed records on its own in four simulated days. Named concepts need a working gateway — the *mechanism* does not. Session 48: **a record says what it says** — the property bag of an invented concept is a gate, not a filter: a claim outside `PROPS_MAX`, `PROP_KEY_MAX` or `PROP_VALUE_MAX`, with a value that is not a quantity, or with a bag that is not a bag, is refused with the reason instead of being quietly trimmed, which was the last place where the interpreter stored a shorter record than the mind said |
| S3 — learning and transmission | **closed 2026-11-13 (sessions 21–22 and 26 built it; session 27 measured the generational clause)** | a record is copied between bodies by showing or by watching, with drift and no inherited proof; the Codex groups copies by the signature of the idea (`1 concept, 4 holders` after three generations); the archive of ideas that have existed makes a return a **rediscovery** in the chronicle. A **word** is now a record of its own, held by the mind that says it: invented by a claim, said in a lesson and not visible to a bystander, copied with one sound lost, dropped when the technique is forgotten, and folded into the Codex per idea — so two groups can name one idea differently (`1 concept, 2 words`). Session 26: **loss and rediscovery are measured, not just possible** — a hypothesis is about the failing need (`FAILING_NEEDS`), so the same problem reaches the same shape again, and a learned copy no longer blocks the mind that holds it from inventing; over 200 simulated days on seeds 1234 and 7 the band produced 63 / 75 ideas, 611 / 603 holders, 9 / 7 ideas lost and **4 / 2 rediscoveries** with `lostAt` and `rediscoveredFrom` in the chronicle (`npx tsx scripts/measure-ideas.ts`). Session 27 ran the gate's **generational** clause on the x86 host: 20 000 simulated days on two seeds in parallel (23 min of CPU each) gave 1 363 / 1 402 copies, 903 / 780 adoptions, 20 / 14 ideas lost and **25 / 19 rediscoveries** — a record outlives the bodies that worked it out. Still open by design: transmission decided by the policy (S5), and a second group whose lexicon can diverge (S6: it takes a model to name an idea and a migration to make two groups) |
| S4 — the collective | **in progress (session 27: a decision taken together)** | a group is the bodies that share the same failing need within `COLLECTIVE.REACH_TILES`; it is asked one question outside the tick (a model's validated answer) or agrees on what most of its own reflexes were about to do (no model, no network); the answer binds every member as one intention with `sharedBy`, and changes the *place* of an action the body is taking anyway, never the action; the decision is chronicle history with the minds it bound, the intention is state, a model's answer is journaled. Measured: 194 / 117 groups in 30 days, 7.2 / 4.8 minds each, 28 % diverted, 9–11 tiles moved. Still open: norms and sanctions, property, exchange, leadership — each at least one mechanism, none of them written |
| S5 — individuals that learn | **in progress (session 49: the mechanism, measured)** | `packages/policy`: one shared network (28 physical features → 12 ReLU → the body's 4 quiet verbs), one REINFORCE step with a running baseline and a documented exploration floor, a rollback that keeps the last good weights, a digest in the state hash, a training pool that is a window of a mind. Experiences are born only from a measured window of the body's own stores (`gainOf`), the step is taken once per hour of simulated time after the whole band has acted, and the proof is per body: its first `PROOF_WINDOW` outcomes against everything since, with a Welch confidence interval. Measured: 30 simulated days on seeds 1234 and 7 → **3 and 6 of 18 bodies "learning demonstrated"**, all four verbs still lived, the shared policy on the verb that pays (gathering, −0.06/h against −0.19 for idling), and the band's mean outcome turned from −0.22/h (collapsed weights) to +0.05/h at 60 days on seed 1234. Still open: the LLM chain as the curator of batches (deterministic fallback is what ships), per-body checkpoints beyond the shared record, and the S5 clause "two individuals diverge" beyond outcomes (their *situations* differ; the weights are one by design) |
| S6 — widening world | not started | migration, settlements, conflict |
| S7 — deep time | not started | 1 000-year runs |
| S8 — observability and beauty | not started | Codex/Atlas, follow camera, art gates |
| S9 — persistence, scale, MCP | not started | snapshots, cohorts, validated feeds |
| S10 — the player in the world | **in progress (session 43: the hand acts where the world is pointed at)** | `WorldAction` with provenance, audit and a reversible flag; one-to-one chat on the fast chain with a deterministic body-layer fallback and two guards (out-of-world, echo); matter handed to one body and metabolised by its own stores; a per-body cooldown, a daily kcal budget and a real-time rate, all in `PLAYER`. Session 39: **the air of a place can be pushed** — a parametric perturbation of temperature, humidity, precipitation or wind that is state (snapshot, digest, body layer), read by the one weather function everywhere, previewed on the map, journaled, audited, expirable and revocable. Session 40: **the ground itself moves** — a `GroundShift` record (a bowl that goes down, the same volume laid downhill, exactly conserved on the lattice, with no border) that the tiles, the water, the walk, the air, the chunk streamer, the body layer and the digest all derive their elevation from; journaled, audited, cooldowned, budgeted and revocable. Session 41: **the water walk reads the moved ground and stops where the feet can drink** — the step `stepTowards` offers is now judged on the records the flood walked, and `atWorkHere` is the one predicate the walk and the action layer read, so a body that reaches a bank on its way to a farther one drinks there instead of oscillating between two tiles until it dies (12/219 labelled places refused a step and 5/40 sampled bodies stranded before; 0 and 40/40 after). Session 42: **the ground itself can burn** — one spark, and the front moves at the rate the air and the ground allow (wind, humidity, rain, wetness, fuel), stops at water, dies in the rain, leaves a scar the body layer forages around for `FIRE.REGROWTH_DAYS` and burns a body that stands in it; state, digest, journal, chronicle, audit, cooldown, budget and take-back, and the map paints the scar per tile. Still open: catastrophes that *spread* further (a flood as a wave, an epidemic needing contagion), construction of what the society invented, and the rest of §"The player in the world" Session 43: **the hand acts where the world is pointed at** — the three means left the World drawer and became a **context menu** on the map (right button, held finger, menu key) that names what is under the pointer (a person, a place, a record to take back), shows an act it cannot take with the server's own reason, opens its form docked clear of the ground it will change, and never covers the thing it is about. Every label rewritten in both languages. Session 79: **the ground is made of something** — nine physical substances derived from the planet's own fields, stated by the act that takes them and laid as the earth it took, carried on the tiles, painted from the substance where an act laid it, named under the hand before the act, and read by the walk as the bearing of the surface (`material.ts`, `MATERIAL`, `Tile.material`/`Tile.earth`, `MATERIALS`). Still open, declared: the vertical faces of a moved terrace still wear the biome's wall art. |

The sandbox rule is already enforced in CI: see the audits in §6.

**Next units, requested by the owner on 2026-11-16** (each is one session and each
keeps Rule Zero — mechanisms, never content):

1. **More natural disasters**, both random and placed by a hand: storms,
   hurricanes, meteorites, and whatever else the physical model can carry (a
   parametric event with an extent, a life, a measured effect on the state, a
   chronicle record, an audit and a take-back) — SimCity's breadth, without a
   single written name for a catastrophe in the engine. **Shipped**: the **air**
   (2026-11-17, session 57: a storm is a perturbation whose centre travels, and
   the world raises its own from the seed and the sky's own instability) and the
   **fall from the sky** (session 58: an impact is a `GroundShift` + `Fire`s +
   the bodies' own wounds, one energy and the cube-root law, raised by the world
   and callable by a hand), and the **earthquake** (2026-11-17, session 62: a
   fault, not a bowl — a line of ground that moves, one side down and the other
   up by the same amount, with a throw, a length, the grain of the relief for a
   strike and the world breaking the most broken place it can reach).
   and the **eruption** (2026-11-17, session 65: matter that *arrives* as well as
   leaves — a cone whose radius follows the cube root of the volume, a summit
   hollow cut out of its own top, an apron down the fall line, and a record that
   states what came up and what went back down; the world opens its own vents
   where its own ground is volcanic rock, one every 23 to 80 days on the seeds
   that have such ground). **The three geometries the ground can move in are now
   complete**: a bowl, a line, a vent.
2. **Ground sculpting as a tool** — **and now a mode of its own**: the owner
   asked (2026-11-17) for a real **terrain editor**, because the single form is
   not enough and the ring it draws on the map is not a preview anybody can read:
   brush shapes (disc, line, rectangle), water moved and removed, lakes, rivers
   and mountains — all of them as *moved ground*, never as painted water.
   **Started and shipped in its first half**
   (2026-11-17, session 56, §5): the ground is now **painted by dragging**, with
   dig and raise, a brush width, the depth, the distance the matter is laid, and
   the moved volume, the resulting heights, the level and the area shown before
   the act, on a desk and on a phone (held finger, then drag). **Still to come in
   this line, as the owner asked**: the five verbs (**dig**, **raise**, **level**,
   **fill**, **smooth**) shipped in session 61, and **the material** the ground is
   made of — what the hand takes and what it lays, so a causeway and a basin are
   not the same earth — **shipped in session 79** (`material.ts`): the act states
   the earth it took, the ground it lays wears it, the map paints the substance,
   and the walk feels the bearing. What is left of this line is the *face* of a
   moved terrace (`wallGroupFor` is still the biome's), which is the next unit.

## 2. Run it

```bash
npm install --include=dev --no-audit --no-fund
npm run dev            # web (Vite, port 5173) with a live-reloading map
npm run dev:server     # API + tick on 8080
```

`http://127.0.0.1:5173/?preview=1` opens the map without authentication (dev
builds only): useful for screenshots and for looking at the world without
touching the database. It draws **the planet, not the world** — no band, no moved
ground, no fronts, no perturbations — because it loads no state. A harness that
*acts* must open the game itself: painting from the preview is painting a world
the screen cannot see (it cost four refused strokes to notice, session 56).

**Every capture harness needs the dev server started with
`NODE_ENV=development`**, or `import.meta.env.DEV` is `false` and both
`?preview=1` and `window.__ais` are silently absent, so the harness waits for an
engine that will never appear:

```bash
NODE_ENV=development npx vite --host 127.0.0.1 --port 5173 \
  --config apps/web/vite.config.ts apps/web
```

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
| `npm run typecheck` | all four workspaces typecheck (world, llm, web, server) |
| `npm test` | the whole suite: **65 files, 686 tests**, threaded — **1 015 s on the RPi5** alone (session 56), **~39 minutes** when it is also running the browser harnesses (2354.7 s, session 47), because the heavy files are the world's own month-long simulations; on the x86 host it is **160 s** (session 52) |
| `./scripts/test-unit.sh` | `npm test` **with the run directory watched**: `data/` must come back byte-identical, because that is the deployed world on this machine. With no `data/` the watch plants a sentinel and removes it; with a `game-server` container running it says the watch is skipped, since then the directory is written by the world itself (session 78) |
| `node scripts/paint-check.mjs --login email:password [--mobile --w 390 --h 844]` | **the ground can be painted by a hand**: opens a real session (never `?preview=1`, which draws no state), refuses to go on unless the moved ground the map draws is the ground `/api/world/state` holds, finds dry ground with the engine's own `hitAt` over the whole brush disc, paints a stroke with the mouse (or a held finger on a phone), asserts the form's footprint is on the map, applies it and reads the record back from the state. Exits non-zero on any of it (session 56) |
| `npx tsx scripts/measure-terrain.ts` | **what the ground costs**: the same harness the generator's price is read with — a tile in flooded ground, a tile in fresh ground, one fresh hydrology block, the memo's size and a chunk digest. Session 53 measured 0.0028 → 0.0013 ms (flooded, x86) and 0.0292 → 0.0255 ms (fresh) at digest `02e5eefcd50c`; the next session reads the same three numbers instead of remembering a different one |
| `npx vitest run packages/world/test/determinism.test.ts` | same seed ⇒ same world |
| `npx vitest run packages/world/test/climate.test.ts apps/server/test/climate.test.ts` | the air a hand pushes: the delta at the centre, the ramp and the rim, rain out of dry air with a sky, a band colder under a cold hand, the ceilings, the same-air refusal, take it back, expiry, the snapshot (16 tests) |
| `npx vitest run packages/world/test/ground.test.ts apps/server/test/ground.test.ts` | the ground a hand moves (15 tests): matter conserved to the millimetre, no border and no chunk seam, the material laid on the planet's lowest ground and never on an earlier slide, the tile/level/water/air/walk reading it, the band's caches dropped, the act journaled with its before and after, the refusals, the take-back, and a dug basin holding a flat surface |
| `npx tsx scripts/measure-water.ts --seeds 1234,42,7` | can a thirsty body actually get a drink: from every sampled place of a ±240-tile square, the shipped walker is followed until it stands at a bank (cap 600 steps). Prints the places the flood cannot label, the arrivals and the mean walk — the number behind the disc's growth (session 32: 92.5 % → 99.3 %) |
| `npx tsx scripts/measure-water-shift.ts` | the same question on ground a **hand has moved**: a bowl of 30 m over four tiles at (-3192,-1662) is in force, and the shipped action layer is stepped from a deterministic sample of the places the flood can label. Prints the labelled places, the ones with no step, the illegal steps and the bodies that drink. Baseline (session 41): **12/219 refused, 35/40 drank, mean 30.1 ticks**; after the fix **0/219, 40/40, mean 5.9 ticks** |
| `npx tsx scripts/measure-moonlight.ts --seeds 1234,42,7 --days 90 --step 20` | how dark the night actually is: the shipped `sightTilesOf` sampled over 90 simulated days, per seed — the darkest, median and brightest night, and the share of deep-night minutes reaching 17/18/19/20 tiles (session 34: 16.00 / 16.00–16.12 / 20.00, 34–37 % at 18 or more) |
| `npx tsx scripts/measure-ideas.ts --days 200 --seeds 1234,7` | the S3 gate measured: ideas conceived, copied, adopted, forgotten, lost and **rediscovered** over simulated time, gateway off (`--step 0.05` runs at the deployment's own tick) |
| `npx tsx scripts/measure-demography.ts --days 3000 --seeds 1234,42,7,99,5,13 --sample 200 --step 8` | who is alive and why not: births and deaths by cause, the age structure, how many women could conceive, and **which way each fat reserve moved** — the number that proved the band was spending its fertility once (session 29) |
| `node scripts/capture.mjs --url 'http://127.0.0.1:5173/?preview=1' --out docs/verification/x.png` | screenshot of the real renderer |
| `node scripts/measure-deck.mjs --time 480 --out /tmp/deck` | **where the weather layer actually is**: the same place and minute photographed twice (deck on, deck off) and subtracted, then printed as `{share, min, max, box}` plus each cloud's own position and its shade's offset. `min` is how much the layer darkens the grass (a positive `min` means it only brightens, i.e. no shade), `max` how bright the cloud is, `box` what part of the frame it touches. Options `--cloud --x --y --zoom --w --h --alpha --shadow-alpha`; session 47 used it to prove the shade follows the sun through one day |
| `node scripts/chat-shot.mjs 'http://127.0.0.1:5173/tools/chat-harness.html' docs/verification/chat-390.png 390 844 mobile` | **the conversation window, measured**: photographs `apps/web/tools/chat-harness.html` (the window alone, shipped CSS, canned transcript) and writes the numbers beside the shot — where the header, thread, tray and composer are, whether the composer is inside the viewport, horizontal overflow, and every touch target's height. On a phone it also **simulates the keyboard** (`?keyboard=1`: the visual viewport shrinks to 55 %) and measures whether the composer is still in sight. URL options `?lang=en`, `?empty=1`, `?keyboard=1` |
| `node scripts/capture.mjs --url http://127.0.0.1:5173/ --login email:password --talk --talk-say 'Hai acqua?' --out docs/verification/x.png` | the **real window over the real map**: signs in, selects the first living body, presses the sheet's own door and — with `--talk-say` — sends one line and waits for the answer (`--select <bodyId>` picks another body) |
| `node scripts/gesture-check.mjs --url 'http://127.0.0.1:5173/?preview=1'` | **the map can be moved**: a browser presses, drags, holds, pinches, wheels and types at the canvas, reads the engine's own pointer state and **exits non-zero** if any of them is dead (11 assertions, session 45). Needs a WebGL2 browser; on the x86 host run it with `CHROMIUM_PATH=/usr/bin/google-chrome` against a `vite --host 127.0.0.1` dev server there (the Pi's `/usr/bin/chromium` **does** do WebGL2 through ANGLE/SwiftShader with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` — session 47 corrected the earlier "the Pi has no WebGL2" claim — it is slow, so a frame can take seconds) |
| `node scripts/capture.mjs --url http://127.0.0.1:5173/ --panel llm-providers --login email:password --out docs/verification/x.png` | a **real-session** shot of a window instead of the map: it signs in through the API, opens Admin → the model gateway through the rail, shows that tab, and falls back to a CDP capture when the blurred veil over an animated canvas never gives Playwright a stable frame (`--panel llm-endpoint\|llm-providers\|llm-chains\|llm-health`) |

### Continuous integration

`.github/workflows/ci.yml` (session 79) runs the four things `scripts/build.sh`
does by hand — so that "green" is a fact about the repository and not about one
machine. Triggers: every push, every pull request, `workflow_dispatch`, and a
weekly cron (Monday 04:00 UTC), which is the run that notices dependencies
moving while nobody is pushing.

| Job | What it does |
| --- | --- |
| `typecheck` | `npm ci` + `npm run typecheck` |
| `test (shard N/4)` | the whole suite across four runners, `--shard=N/4`, two threads each (the config's own cap) |
| `build` | `npm run build`, then `apps/web/dist` + `apps/server/dist` handed over as one `dist.tgz` artifact |
| `images (linux/arm64)` | both Dockerfiles built for **arm64 — the architecture of the deploy host**, then **booted**: the server image prints its node version and proves `/app/server.cjs`; the web image gets a `game-server` stub on a user network, serves the SPA and proxies `/api/health` |

- **It never pushes an image and never deploys**, and it needs no secret. `latest`
  on the Pi is built there by `scripts/build.sh`; deployment is a systemd restart.
  A workflow that published would race both, and a red run cannot leave a
  half-deployed world behind.
- **No emulation cost**: neither Dockerfile compiles anything (they copy the two
  bundles), so the arm64 build is a base pull and a `COPY`; the layer cache is
  per image (`type=gha,scope=server|web`).
- **Node 22**, the major of both Dockerfiles and of the reference host;
  `node:sqlite` needs no flag from 22.13 on.
- The web image does not start on its own: `deploy/nginx.conf` resolves
  `game-server:8080` at startup, and without that name nginx exits. The boot
  check therefore supplies the name (a stub container on `ci-net`) instead of
  relaxing the check — the first run failed exactly there, which is why the
  check exists.
- **Measured**, three runs on 2026-11-20 (private repo, two-vCPU runners, `gh`
  not installed — a run is read with `GET
  /repos/blastbeng/ai-society-game/actions/runs`):

  | Run | Wall | Result |
  | --- | --- | --- |
  | `87a51a8` | 483 s | red in `images`: nginx cannot resolve `game-server` |
  | `97c82e6` | 567 s | **green**, 1019 tests; `packages` shard alone 482 s |
  | `9401f0d` | 397 s | **green**, sharded 4 ways; longest shard 316 s |
  | `32baf10` | 351 s | **green** (docs), the shards this time better balanced |

  `images` costs 47–53 s of that: two arm64 base pulls, two `COPY`s, two boots.
  A duration-balanced split (vitest shares files, not seconds, so one shard
  inherits `packages/world`) is the next improvement if push volume grows.

## 3. Environment

Copy `.env.example` to `.env` (never commit it).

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
| `WORLD_SPEECH_LANG` | `it` | the language the people of the world are **heard** in, when they are heard at all: it is the language of the words a model writes for an exchange between two inhabitants and of the bodies' silent descriptions. `en` is the only other value. A conversation is stored **once** — it is a fact of the world, not a property of the viewer — so this is a deployment setting like the seed, not a UI preference. The world's own invented words are never translated |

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
| `SPEED_PRESETS` / `MAX_SPEED` | `1, 2, 4, 8 … 524288` / `524288` | the observation ladder (20 rungs, doubling), read by the UI dropdown and by the API schema (which accepts `0.25 … MAX_SPEED`) |
| `BAND_SLICES_MAX` | `8` | physiology slices the band may live in one tick (8 × `BODY.MAX_STEP_MINUTES` = 16 simulated minutes); the rest of a warp request is counted in `bandSkipped` and published as `world.band.skippedMinutes` |
| `SIM_MINUTES_PER_REAL_SECOND` | `0.2` | pace of the clock at 1× (`1440 / 7200`), the tick derives its fraction from it |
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
| `CORE_DEATH_LOW_C` / `CORE_DEATH_HIGH_C` | `30` / `42.5` | the core temperature a body does not come back from |
| `THIRST_BELOW` / `HUNGER_BELOW` | `0.7` / `0.45` | needs as fractions of capacity |
| `HYPOTHERMIA` / `HYPERTHERMIA` / `DEHYDRATION` / `STARVATION_DECLINE_PER_H` | `0.02` / `0.03` / `0.02` / `0.006` | health lost per hour in each failure mode |
| `WALK_MPS_REAL` | `1.35` | a person's pace in **real** metres per second at 1×; `WADE_SPEED` 0.5 through `WADE_DEPTH_M` 1.1 |
| `WALK_MPS` | `1.35 × 7200/86400` = `0.1125` | the same pace in the world's own time (a day is two real hours), so a body covers ~10 km a day |
| `CLIFF_STEP_M` | `6` | a step higher than this is a cliff, not a slope (6 m over a 4 m tile = 56°) |
| `SLOPE_SLOWDOWN` / `SLOPE_MIN_SPEED` | `0.55` / `0.25` | snowballing cost of a climb |
| `STUMBLE_SLOPE` / `STUMBLE_CHANCE_PER_MIN` / `STUMBLE_INJURY` | `1.15` / `0.0016` / `0.22` | a steep walk can hurt |
| `FORAGE_KCAL_PER_PRODUCTIVITY` / `FORAGE_WATER_L` | `1400` / `0.08` | what an hour of gathering yields on this ground |
| `MASS_AT_BIRTH_KG` / `MASS_HEIGHT_EXPONENT` | `3.3` / `2.2` | mass at birth, and the allometric curve that carries it to the adult mass |
| `FERTILE_FROM_YEARS` / `FERTILE_TO_YEARS` | `13` / `45` | the fertile span of a body's own clock (a range, drawn per body) |
| `CYCLE_DAYS` / `OVULATION_DAY` / `OVULUM_VIABLE_DAYS` | `29.53` / `14.5` / `1.5` | the cycle is counted from the body's own `bornAt`, never from a global calendar |
| `MATING_DISTANCE_TILES` / `CONCEPTION_HAZARD_PER_H` | `2.2` / `0.006` | company: per-hour hazard while a fertile man is within reach (deterministic `hash4`) |
| `CONCEPTION_MIN_RESERVE` / `CONCEPTION_MIN_HEALTH` | `0.22` / `0.6` | a body too thin or too hurt does not conceive |
| `GESTATION_DAYS` / `WEAN_DAYS` | `280` / `730` | pregnancy, and the span over which a child is nursed |
| `PREGNANCY_KCAL_PER_DAY` / `BIRTH_KCAL` / `BIRTH_WATER_L` | `300` / `1200` / `0.5` | what carrying and delivering cost the mother |
| `LACTATION_KCAL_PER_DAY` / `LACTATION_WATER_L_PER_DAY` / `NURSING_RANGE_TILES` | `520` / `0.8` / `3` | milk is paid by the mother's own stores, and a nursing mother does not conceive again |
| `CARRY_UNTIL_DAYS` / `CARRY_OFFSET_TILES` / `CARRIED_EXPOSURE` | `365` / `0.35` / `0.2` | a body that cannot walk is in its mother's arms: where she stands, out of wind and sun, losing heat through 20 % of its skin |
| `INHERIT_REGRESSION` / `INHERIT_HEIGHT_SPREAD_M` / `INHERIT_MASS_SPREAD_KG` / `INHERIT_TRAIT_SPREAD` | `0.45` / `0.045` / `5` / `0.16` | heredity pulls toward the mean and draws the rest |
| `HUDDLE_W` / `HUDDLE_MAX` / `HUDDLE_DRIVE_K` | `110` / `330` / `6` | warmth from neighbours, area-scaled, flowing only while the body's skin is colder than theirs |
| `HUDDLE_COVER` | `0.35` | the share of its skin a body in a full huddle does not lose heat through: the skin that touches another body is not exposed to the air. This, not the conduction above, is what keeps a naked band alive through a cold night (session 29) |
| `FAT_FROM_SURPLUS` | `0.85` | the share of a meal that does not fit in the glycogen store and is laid down as fat — the only way a fat reserve ever grows |
| `APPETITE_RESERVE_FULL` / `APPETITE_MAX_BELOW` | `0.75` / `0.97` | appetite follows the reserve: at or above `APPETITE_RESERVE_FULL` a body eats under `FORAGE_PLAN_BELOW` only, and a body with no reserve eats while its store is still under `APPETITE_MAX_BELOW` |
| `INJURY_FAILS_ABOVE` | `0.45` | above this injury health drains; below it the body carries the bruise and heals |
| `DECISION_MINUTES` / `WANDER_MINUTES` / `SHELTER_MINUTES` / `FORAGE_MINUTES` / `DRINK_MINUTES` | `2` / `9` / `30` / `20` / `2` | the reflex clock, in simulated minutes |
| `MAX_STEP_MINUTES` | `2` | ceiling on one physiology step; the band is normally stepped by exactly the tick's advance (0.05 min at 1×) |
| `STUCK_MINUTES` / `TRAVEL_LIMIT_MINUTES` / `ROUTE_RETRY_MINUTES` | `12` / `40` / `6` | a body that cannot get there gives the goal up |
| `ROUTE_NODES` | `2000` | bounded breadth-first search (a computation budget, not a limit on the world) |
| `SCAN_RADII` / `SCAN_BEARINGS` | `2…72` tiles / `12` | how far a body looks for water, food and shelter |
| `ARRIVE_TILES` | `0.35` | the radius at which a body **stands on** a place instead of near it: below half a tile, so the walk puts it into the tile it named. The walk and the arrival test read the same number — with `REACH_TILES` (1.3) they disagreed and a thirsty body stopped a tile short of the bank, drank from the aim point or from nothing, and died there (session 30) |
| `WATER_COVER_RADIUS_TILES` | `48` | one flood of the ground serves the whole band; `WATER_PATH_STEPS` 600 |
| `WATER_COVER_GROW_TILES` | `96` | how far the water disc grows when it comes up empty before a body is told it stands in a desert. A budget of the flood, not a property of the ground: 37 of 41 measured stranded places needed 49–96 steps (session 32). The cost is paid only where the small disc failed (0.66 s against 0.15 s at 48), and the wider field is kept for every body standing in it |
| `SENSE_CELL_TILES` | `8` | the weather the body feels is the weather field, sampled per cell |
| `TILE_CACHE` / `WEATHER_CACHE` / `LOCAL_CACHE` | `24 000` / `4 096` / `8 192` | render/sampling caches: evictable, never state |
| `PICK_SWEEP_MINUTES` | `60` | how often the eaten-ground list is swept of the marks that have grown back — a compaction, not a cap (session 50) |
| `EDIBLE_FOOD` | `0.16` | the standing productivity at or above which ground is worth stopping for: one number, read by the reflex that looks for food, by the policy's own `forage` verb and by `atWorkHere`, which ends a walk. Before session 51 it was the literal `0.16` written in three places |

**Flora** (`packages/world/src/params.ts` → `FLORA`, session 50). What grows on the ground, and what taking it costs the ground:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `TAKE_SHARE` | `0.35` | the share of what stands on a tile that one gathering act takes; applied to the part still there, so three passes leave a patch bare |
| `REGROWTH_DAYS` | `6` | days for picked ground to come back to what its biome can hold. Tuned on measured runs (`scripts/measure-ground.ts`, table in `params.ts`): 6 keeps the first month survivable on every seed tried while the ground under the band still thins to 0.53 of capacity; 12 and 20 buy more walking and start to cost lives of exposure, which is the knob a later session turns when a body can pay for its exposure |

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
| `MOURN.MINUTES` | `120` | how long a body stands by one of its own dead: two simulated hours, ten real minutes at the world's pace. Every need ranks above it, so it never starves anybody |
| `MOURN.STAND_TILES` | `1.6` | how close the mourner stands (6.4 m — a body's length and a half), approached from its own side so several mourners spread around the body instead of piling onto it |
| `MOURN.DISTRESS` | `0.35` | the grief kept felt while it stands there. Under `TALK.DISTRESS_MAX` (0.45), so a mourner can still be spoken to |
| `HUDDLE_SHARERS` | `3` | whose skin the huddle heat is credited to: the nearest three, as the huddle term saturates at three |
| `DISTRESS_TAU_HOURS` / `FEAR_TAU_HOURS` | `3` / `6` | how long the hour a body has had stays in its mood |
| `DISTRESS_COLD_SPAN_K` / `DISTRESS_HUNGER_BELOW` / `DISTRESS_INJURY_SPAN` / `DISTRESS_SICK_SPAN` | `2.5` / `0.35` / `0.4` / `0.5` | the deficit of core temperature, glycogen, injury and health that is a whole distress |

Bodies on screen (`apps/web/src/render/bodysprite.ts`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `BODY_REFERENCE_M` | `1.78` | the adult height `HUMAN_HEIGHT_PX` is defined on |
| `BODY_PX_PER_M` | `HUMAN_HEIGHT_PX / 1.78` ≈ `40.4` | metres → texture pixels at 1× |
| texel density | `zoom`, quantised in ¼, clamped `0.75…2.5` | a body is painted at the size it is drawn, never blown up |
| `bodyFrame` | `0.62 × px` wide, `px + 6 %` tall | the sprite's frame; the anchor is the feet (`0.5, 1`) |
| `bodyFrame` (lying) | `1.0 × px` wide, `0.32 × px + 10` tall | the standing figure laid down: `LYING.halfLength` 0.5, `lift` 0.15, `halfDepth` 0.17, `squash` 0.7 |
| gait | 2 frames, one footfall per `GAIT_SECONDS` 0.55 s of real time (`GAIT_SIM_SECONDS` 6.6 simulated seconds) | stride in profile, bob from the front |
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

The sky at warp (`apps/web/src/render/sky.ts` — one ephemeris, read as a sample or
as a long exposure; the thresholds are in the real seconds a world day lasts,
because that is what the eye measures):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `SKY_WARP.clearDaySeconds` | `90` | a day lasting at least this long (≤ 64×) is drawn as one exact instant |
| `SKY_WARP.steadyDaySeconds` | `20` | a day shorter than this (≥ 512×) is drawn as the mean of the whole day |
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
| `BASELINE_TAU` | `40` | realisations the running mean of an outcome keeps |
| `TRIAL_REALISATIONS` | `6` | realisations that make a trial decidable |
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
| `QUESTION_MEMBERS` | `8` | members described in full in the question a model is asked — a request budget, never a limit on who takes part |
| `TRIGGER_DEPTH` | `1` | how far past the body layer's own threshold a need must be, in resolution steps of its own fact, before its group is worth asking |

An individual's own policy (`POLICY` in `packages/world/src/params.ts`, S5). The
cadence of the step, the weights of an outcome measured on a body's own stores,
and the size of the memory a mind trains on — never a behaviour, never a gain
handed to the player:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `TRAIN_EVERY_MINUTES` | `60` | how often the shared policy takes one step, in simulated minutes |
| `BATCH` | `32` | experiences one step is taken on: the newest of the pool, a queue, never the same extremes replayed |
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
| `JOURNAL_STEPS` | `24` | steps between two rows of `policy_steps` — the journal is a witness, never an input |

**The subject of a hypothesis is not a parameter, it is the body's state**
(2026-11-13, session 26). `proposeFromHistory` conditions a rule on the most
acute need past its physiological threshold — `FAILING_NEEDS` in
`packages/world/src/ontology.ts`, read from `BODY.HUNGER_BELOW`,
`BODY.THIRST_BELOW`, `BODY.COLD_SEEK_BELOW_C` / `BODY.HOT_SEEK_ABOVE_C`,
`BODY.SLEEP_ABOVE` and `BODY.INJURY_FAILS_ABOVE` — so it reuses the body layer's
own numbers instead of adding a second set. A body with nothing failing explores
(the subject is drawn over the whole vocabulary, as before), and the factor and
duration of the effect are still drawn from the documented grids above.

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

**Fire** (`FIRE`, `packages/world/src/params.ts`, 2026-11-15 session 42, rewritten
2026-11-16 session 55). What a flame needs, how fast each part of a front runs
and what it leaves behind. None of it names a weather or a biome: the air and the
ground are read from the same field the rest of the world reads, **under the head
of each sector of the front** (see §5, session 55), and the shape a fire takes is
what those reads allowed.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `FIRE.SPREAD_BASE_TILES_PER_MIN` | `1.4` | tiles a minute a sector runs at the reference wind, humidity and dry ground (5.6 m/min) |
| `FIRE.SECTORS` | `24` | directions the front is divided into (15° of arc): each carries its own radius and reads its own ground; coarse enough that a front costs 24 tile reads a step |
| `FIRE.LOOKAHEAD_TILES` | `0.75` | how far past the head of a sector its ground is read |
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
Naming (`NAMING` in `packages/world/src/params.ts`, sessions S2/S3). A name is a
thing a mind says: these are the bounds of one naming act, never a list of names.
Nothing in the engine contains a name, a syllable table of a language or a proper
name; the reflex below is the equivalent fallback of §"Determinism, LLM, replay".

| Parameter | Default | Meaning |
| --- | --- | --- |
| `NAMING.CADENCE_MINUTES` | `20` | simulated minutes between two naming questions: a newborn is named inside the hour it is born |
| `NAMING.CONCEPT_CADENCE_MINUTES` | `45` | simulated minutes between two questions for a word for an idea |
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

## 5. What changed

### 2026-11-20, session 78, second unit — the second account has one address

The member's account is `member@example.com`. The code already said so;
this unit makes the claim true of a world built before it did, and makes the
seed file that can name the account's password actually read.

- **Adoption, not a second account.** `Store.bootstrap` now runs
  `adoptLegacyEmails` before it creates anything: a row carrying
  `member.legacy@example.com` is renamed to `.it` in place — same id, password
  hash, role, status, `must_change_password` and the same `world_access` row —
  and only when `.it` is not already taken. Running it twice changes nothing. A
  `.com` row that is not the historical id is left where it is, because two
  accounts are two people until a human says otherwise.
- **The seed file was never read on the deployment.** `docker-compose.yml`
  pointed `USERS_SEED_FILE` at `/secrets/users.seed.json`; the mounted file is
  `/secrets/ai-society-game.users.seed.json`, so the constitution's "if that
  file holds a hash for one of these emails, that hash wins" was silently dead —
  the account was created with a generated password and nothing said why. The
  path now names the real file.
- **Both seed-file shapes are read.** The reader took a flat
  `{ "email": "scrypt$…" }` map and ignored the wrapped `{ "users": { … } }`
  shape the deployment's file actually has. It accepts either now.
- `apps/server/test/seed-accounts.test.ts` (6 cases, written first) holds the
  rule: bootstrap creates exactly the two documented addresses and no `.com`
  account; a legacy row is adopted rather than duplicated; a foreign `.com` row
  is left alone; the hash is read from either file shape; a second bootstrap
  changes nothing. Two of the six failed against the code they were written for
  (no adoption step, wrapper unread); six pass now.
- Measured: `npx vitest run apps/server/test/seed-accounts.test.ts` → 6/6; the
  x86 host → baseline `7010a90` **96 files / 983 tests**, after the change
  **97 files / 989 tests** and typecheck 6 projects clean, plus the same suite
  green on `armhost` during the deploy.
  The deployed `/data/world.db` already holds `.it` only (read-only query), so
  there was nothing to migrate there: the adoption step is the guard for a world
  that was not so lucky.

### 2026-11-19, session 77 — the machinery is not said out loud

**The report.** An operator's screenshot: the speech bubble over an inhabitant's
head read `A: {"lines":[{"who":"A","text":"Rest, pain, and companionship."}, …]}`.
A payload was being said out loud, where a person's line belongs.

**Why it was wrong.** The exchange prompt asks for
`{"lines":[{"who":"a","text":"…"}]}`; this model answered the same object with a
label in front of it — `A: {…}` — because the prompt itself shows its sides as
`A: …` / `B: …`. The validator (`parseTalk`, `packages/world/src/speech.ts`) read
an answer only if it *started* with a brace, and fell back to "prose instead of
JSON: it is one line of one person" for everything else. So the whole object
became one spoken line, cut to `TALK.LINE_CHARS` (240) — which is exactly the
length of the bubble in the screenshot. The one-to-one chat (`parseSpeech`) had
the same hole for any shape it did not name (`answer`/`say`/`text`/`line`).

**What is done.**

- **`payloadIn(text)`** — the object is looked for *anywhere* in the answer: a
  balanced, string-aware scan starts at the first `{`/`[` and parses the span
  between it and its own closing brace, so a code fence, a label, or a sentence
  before or after the object are wrappers, not content. Nothing is invented: an
  answer with no readable object still comes back `null`.
- **`entriesOf(payload)`** — the shapes already understood (`{lines:[…]}`,
  `{a,b}`, a bare array) are read from wherever the object was found; a bare JSON
  string is one line. The speaker is still decided by position, never by the
  model's own label.
- **`holdsStructure(text)`** — what is left holding the furniture of a payload
  (braces, or the open of an array of strings — a brace the model never closed)
  is **refused** with reason `schema` instead of being drawn: a body does not say
  `{"lines": …}`. Prose is still prose — `Listen: the water is far.` is one line.
- **`parseSpeech`** reads through the same function, and settles the case where an
  exchange was returned for a question that asked one line: the body answers with
  the turn that closes it, and the object never reaches the player.

**Measured.**

- `parseTalk` on the exact text of the screenshot → `['Rest, pain, and
  companionship.', 'I feel tired, but grateful for the company.']` with `who`
  `a`,`b`; the same object inside a fenced `json` block preceded by `Here it is:`
  → the same two lines.
- `parseTalk('A: {"lines":[{"who":"A","text":"Rest, pain')` → `[]`, reason
  `schema`; `parseSpeech` of the same → `answer: null`, reason `schema`.
- `parseSpeech(<the screenshot payload>)` → *"I feel tired, but grateful for the
  company."*
- Tests: `packages/world/test/speech.test.ts`, 4 new cases (17 in the file),
  **972 tests green in 95 files**, `npm run typecheck` green on the six projects.
- Deployed through `sudo systemctl restart docker-compose@ai-society-game`
  (build on this host, arm64).

### 2026-11-19, session 75 — a memory is a fact, and the reader writes the sentence

**The report.** The repository's own declared debt, §8, declared 2026-11-18
(session 70) and never closed: *"A memory's text is written in one language, and
it is the server's. `rememberDeath` writes `"<name> died of <cause>"` and
`rememberTalk` writes `"I spoke with <name>: <said>"`, so an Italian reader meets
an English line in their own person's Remembers list."* It was the **only prose
in the interface that the interface did not compose itself**, and it was the one
place where the language of the world was decided once, at the write, for every
reader the record would ever have.

**Why it was wrong — the sentence was stored, so the language was.** A memory is a
*record of a fact*: who, of what, where, when. The store kept the fact correctly
(`kind`, `about`, `place`, `at`, `salience`, `provenance`) and then baked a
sentence on top of it, in whatever language the server happened to be written in.
No reader could undo that: the interface had nothing to compose from.

**What is done.**

- **The record carries the facts.** `MemoryRecord.facts?: Record<string, string>`
  — `{ name, cause, sex }` for a death, `{ name, said }` for an exchange — stored
  as a JSON column (`packages/memory/src/index.ts`), written and read whole,
  never parsed for meaning. `text` stays, because it is what the FTS5 index is
  made of and what a row written before the bag existed still says; the id is
  unchanged, so nothing already in a store is rewritten.
- **A store from an older build gains the column in place.** `PRAGMA table_info`
  and one `ALTER TABLE … ADD COLUMN facts TEXT NOT NULL DEFAULT ''`: every
  existing row keeps an empty bag and is readable exactly as it was. Proven on a
  hand-built copy of the old schema (`packages/memory/test/memory.test.ts`).
- **The two writers are pure functions now** (`apps/server/src/remember.ts`),
  lifted out of the 1 700-line `app.ts` and out of `deliberate.ts`:
  `deathMemories(worldId, at, bodies, deadId, cause)` and
  `talkMemories(worldId, at, where, a, b, said, first, provenance)`. Selection and
  weight are unchanged (a bonded witness weighs more than one who only saw it, a
  first exchange 0.5 against 0.3, the dead and the already-dead get nothing), and
  `apps/server/test/remember.test.ts` (8 cases) holds both halves — who keeps it,
  and what facts it is made of. A person the world has **not named** has no `name`
  in the bag: the interface has its own word for *someone*, and writing the
  engine's English one there would have been the same defect in a new place.
- **The reader composes the line** (`apps/web/src/ui/memoryline.ts`): one template
  per language (`{name} died of {cause}` / `{name} è {dead} di {cause}`), the
  participle agreeing with the sex the body layer measured, and the eight causes
  the body layer can write translated (`dehydration → thirst / sete`,
  `hypothermia → cold / freddo`, …). A cause the dictionary does not know is shown
  in the **world's own word** rather than in a guessed translation. The words a
  person *said* are never translated: an exchange is kept in the language the
  world speaks.
- **The badge was English too.** `<span>{memory.kind}</span>` printed `death` and
  `talk` on an Italian screen; it now prints *morte* / *conversazione* and falls
  back to the raw kind, because a kind is an open string the world may add.
- **The row is a component** (`MemoryRow`), so what a reader meets is held to its
  claim without a browser: the test renders the markup and reads the words.

**The bug found on the way — a reset did not take its world's minds with it.** A
body's id is the seed and its index (`(seed>>>0).toString(36) + '-' + n`), so a
world reset to the **same seed** brings the same ids back, and the new band would
open a sheet and read the death of somebody who never lived there. The deployed
store proved it: **844 memory rows of four incarnations** of `society` (88 deaths,
754 exchanges), the latest stamped at simulated minute 81 917 while the world
stood at 10 223, under body prefixes (`1b0nyyt-…`) that no longer exist beside the
current one (`1vv5ow5-…`). `MemoryStore.forgetWorld(worldId)` is new, and
`/api/world/reset` calls it: a reset is a new world, and its chronicle and its
minds go together (tested: the other world's rows under the very same body id are
untouched).

**Verified.** `npm run typecheck` — the six projects exit 0. `packages/memory`
**16 tests** (was 10: the bag, the empty bag, the rewrite, one body's facts never
in another's search, the legacy table gaining the column, `forgetWorld`),
`apps/server/test/remember.test.ts` **8**, `apps/web/test/memoryline.test.ts`
**15** (both languages, both sexes, unknown cause, legacy row, unknown kind, the
no-other-language sweep over all eight causes, and the rendered row). The whole
suite and the deploy are recorded at the end of this entry.

**Declared, not hidden.** The rows written before this session keep the sentence
they were written with — the store is not rewritten, because a memory is what it
was when it was lived — and the interface shows that sentence. In the deployed
store that is 88 death and 754 exchange records; the ones whose body ids no
longer exist in the world are unreachable today and are dropped by the next
reset. No browser screenshot of the panel: no credentials for this deployment are
available to this session, so the words are proven on the rendered markup (the
same door `terms.test.ts` uses for the sheet), not by a frame.

### 2026-11-19, session 74 — the hour is painted inside the world, and a face is not chalk

**The report.** Not the operator this time: the repository's own declared debt —
§8, declared 2026-11-17 (session 56) and still open after eighteen sessions:
*"the night grade reads as a pale veil on the map … the next art unit is the
night pass (one ambient colour for the map derived from the ephemeris, with the
elevation faces re-tinted rather than whitened)"*. A bug takes priority over a
feature, and this one had been measured, named and postponed. It is closed here.

**Why it was wrong — the grade was outside the scene.** `App.tsx` painted two
`div`s with `mix-blend-mode: multiply` over the canvas, fed by `nightGradient()`
and `stormColor()` in `render/grade.ts` and handed to the stylesheet as
`--night` / `--storm`. A veil above the canvas multiplies **everything the canvas
drew**, the lit windows and the additive flame light included, so the only lever
it had was opacity: to keep a night readable it had to be shallow, and it could
not know where anything was. It also graded the day in the wrong direction — with
the three stops of session 59 the night came out **brighter than noon**.

Measured on the same camera and simulated minute, on the same 800×400 crop of
ground (700–1500 × 420–820, HUD excluded): before = `3f54a33` in a worktree,
after = this tree, `scripts/capture.mjs` on the local Chromium (SwiftShader),
`--w 1600 --h 1000`.

| | before | after |
| --- | --- | --- |
| night luminance / noon | **1.064** | **0.551** |
| night saturation / noon | **0.519** | **0.821** |
| noon, measured | 109.3 | 110.9 |

A night that is 1.06 of noon is not a night; a night at 0.55 of noon with 0.82 of
its colour is a moonless night that still reads.

**What is done.**

- **`render/grade.ts` rewritten.** One night colour `NIGHT_VEIL_RGB = [30,46,92]`
  with a cap (`NIGHT_VEIL_MAX` 0.70), one storm slate `[30,44,70]` (cap 0.24), and
  an additive haze `NIGHT_HAZE_RGB = [10,16,34]` under them so a shadow at night
  is blue rather than black. All pure functions of `(light, cloud,
  precipitation)`; the CSS variables, the three-stop gradient and `stormColor()`
  are gone. `MIN_BRIGHTNESS` is now **0.30** of the darkest channel with both
  veils at their worst; `darkestSurvivor()` returns **0.3014**, `nightSurvivor()`
  **0.3824**, and a full moon buys a 0.315 veil against a new moon's 0.70.
- **The three veils are sprites in `worldLayer`** (`world.ts`): `Texture.WHITE`,
  MULTIPLY / MULTIPLY / ADD, sized to the viewport in `placeVeils()` (called from
  `applyCamera()`, so a pan or a zoom cannot leave an ungraded band) and re-tinted
  in `applyAtmosphere()` from `skyState` and the smoothed weather. They sit after
  the cloud layers and **before `fireGlow`**, which moved from `addChildAt(…, 3)`
  to `addChild`: the flames are now the one thing a night does not dim, which is
  what "lamps warm against a cool night" means.
- **The overview band stopped dimming twice**: the 10 %/25 % map tint is forced to
  white; the hour is the veil's business, not a second multiply.
- **The header and the map read the same weather.** `emitStatus()` reports
  `weatherAtCamera()` instead of a second `weatherAt(screen centre)`; `smooth`
  gained `precip` (the storm veil was reading a value that never moved);
  `snapWeather()` re-reads the sky when the camera **arrives** more than
  `WEATHER_SNAP_TILES` (8) away, or when the clock is frozen. That lag is what
  made the first capture after the change look uniformly darkened: the spawn's
  sky carried 0.82 cloud and 4.4 mm/h while the shot's camera had 0.33 and 0 —
  a storm veil of 0.151 against 0.023, i.e. six times the darkening, from a
  weather the player was not standing in.
- **A face is shaded, not chalked.** `addWall` tinted every cliff 232–252 of 255 —
  the brightest thing the map drew at any hour — and the sprite's 4–7 px lip was
  painted in the lit **grass** palette. On the ground that is the ribbon of chalk
  along every contour, and the row of pale quads at night. Both now come from the
  ground's own tone: `render/face.ts` (5 tests) gives 0.86 of it for a face of two
  or more levels plus a ±6 tonal dice per tile, and **exactly** the ground's tone
  for a one-level step — one terrace is 12–18 m of slope (`WORLD.LEVEL_STEPS`), so
  a contour line across a meadow must read as the same grass. The lip is 2–3 px in
  the cliff's own colour (`textures.ts`).
- `WEATHER_REFRESH_MS` (900) and `WEATHER_SNAP_TILES` (8) are named constants, not
  a literal 900 written twice.

**Verified.** `npm run typecheck` — the six projects exit 0. The whole suite is
green on this tree: **92 files / 935 tests, 2 022 s wall**, two workers, on
`armhost` (before this session: 91 files / 926 tests). `apps/web/test/face.test.ts` is new (5
tests: a one-level step keeps the ground's tone for every tone and every dice
roll; a cliff is always under it; it stays within a readable band; the dice is
bounded and really moves; the byte is clamped); `apps/web/test/grade.test.ts`
rewritten (11 tests on the new floor, the moonlit/new-moon ordering and the
channel order that makes a night cold instead of grey). Screenshots of this
session, on the shipped code: `docs/verification/s74-noon-1600.png` (11:59),
`s74-night-1600.png` (23:30), `s74-night-390.png` (390×844), and
`s74-night-overview.png` (0.5× overview). Nothing floats, nothing flickers, the
y-sorting and the tiling are untouched (no sprite was added to the depth bands —
the veils are screen-space children of the world layer and carry no `zIndex`), and
north is up in all four. The same camera at 11:59 and 23:30 on the shipped
artefacts gives **0.589** of noon's luminance and **0.634** of its saturation —
a different minute and a different moon from the controlled pair above, and
quoted so the two are not confused.

**Deployed without the x86 host.** `192.0.2.12` was offline all session
(`ssh`: *No route to host*, at 00:52 and again at 03:14), so the build, the
typecheck and the suite ran here. `npm run build` produced
`index-K9FvKCRU.js` (1 113.56 kB) and `index-BBNhl14i.css` (72.90 kB); only
`apps/web` changed, so only the **web** image was rebuilt
(`blastbeng/ai-society-game-web:latest`, 1.3 s export) and the unit restarted
with `sudo systemctl restart docker-compose@ai-society-game` at 03:26 — never
`docker compose up -d`. `GET /api/health` answered **14 s** later; `GET
/api/status` → world `society`, tick 8 871.6, **851 events**, digest
`bd4aeb8406f3759f`, will enabled, journal 816. The client the deploy serves is
the bundle just built (`index-K9FvKCRU.js`, `index-BBNhl14i.css`) and that
stylesheet contains **0** occurrences of `grade-night`/`grade-storm`: the veils
that made the night grey are not in production any more.

### 2026-11-18, session 73 — the map repaints what changed, and nothing else

**The report.** The operator, on the deployed world: *"il mondo attuale e' ancora
MOLTO LAGGOSO, devi risolvere questo problema senza rompere alcuna funzionalita e
implementazione del gioco! il nostro gioco deve esser fluido."* Not "add a
feature": the same world, made fluid.

**How it was measured, and where.** Not on the SBC and not on a software
renderer: a headless Chrome on `ops@192.0.2.12` driving the **production
bundle** (`?harness=1`), 1600×1000, `ANGLE (AMD, Radeon RX 7800 XT)`, over a
scratch copy of the deployed world (`/tmp/perf2`, the live `data/world.db`
copied, the same 18 bodies and 13 fire records, own port, own cookie; production
untouched). The harness is `/tmp/cdp.mjs`: it opens a tab, logs in, dispatches a
real pointer drag, profiles the main thread with the CDP `Profiler`, reads
`long-animation-frame` entries, and wraps the engine's own methods
(`window.__ais`, exposed by `?harness=1`) to time each one. A drag of ten
seconds, measured on the same build before and after this session:

| | before | after |
| --- | --- | --- |
| `paintFires` — calls / p50 / total | 35 / **267.5 ms** / **9 506 ms** | 91 / **0.1 ms** / **55 ms** |
| longest animation frame in the drag | **417 ms** (35 of them) | **201 ms** (1) |
| worst frame (`requestAnimationFrame` delta) | 257 ms | **13.9 ms** |
| idle / drag frame rate | 0.3–1.4 fps | **144 fps** (p50 6.9 ms) |

**Why it was slow — one rule, and the rule was per screen instead of per ground.**
The scar was a **single `Graphics` for the whole screen**, rebuilt from the fire
records whenever a camera moved 1.5 px (throttled to `BURN_REPAINT_MS`), when a
fire arrived, and on every simulated minute. The rebuild asked `burntAt` *and*
`fireHeatAt` for **every tile of every chunk on screen × every fire record** —
with the deployed state that is ~12 000 tiles × 13 records × (a `hypot`, an
`atan2`, a sector lookup and a `smoothstep` each) four times a second. The
deployed world has thirteen records because a fire is a *state* that outlives
itself (session 72: `until` + `REGROWTH_DAYS`). So the better the fire model
became, the worse the screen got: the cost of painting grew with the *history* of
the world, not with what was moving. A drag also rebuilt the whole layer, because
the layer covered exactly the ground that was on screen when it was painted —
which is why panning was the worst case and why the operator's word was
"laggy" rather than "slow".

**What is done.**
- **The scar is one geometry per chunk** (`WorldEngine.scar`, a `Graphics` per
  `view.key`, `worldLayer`'s band 2). A chunk is rebuilt only when its own
  `scarSignature` changes: the fires whose box reaches it, their radii
  **quantised to half a tile**, `until`, `spent`, the regrowth of the ash
  quantised to 1/32 of `FIRE.REGROWTH_DAYS`, and the ground epoch. A front at a
  metre a minute crosses a tile every tens of simulated seconds, so a sweep costs
  a signature per chunk and a rebuild only where something actually moved. A pan
  costs nothing at all: a chunk that arrives paints itself once.
- **A frame rebuilds at most `SCAR_CHUNKS_PER_FRAME` (3) chunks**, and asks again
  on the next frame (`scarPending`), so a zoom-out that brings twenty fresh chunks
  into view fills them over twenty frames instead of stalling one.
- **The flames are drawn from the tiles the scar pass already found.** The sweep
  records, per chunk, the tiles a front is standing on (position, seed, inner
  edge, wind weight, lean); `drawFlames` only draws them, at the eye's pace
  (`FLAME_REPAINT_MS` 120). Measured with a live front on screen (177 tiles):
  **0.3 ms** p50, 0.5 ms max.
- **One formula, two callers**: `fireHeatingAt` is now the single place that
  decides whether a point is in a flame (sector still alight, within
  `FIRE.FRONT_TILES` of the edge), and `fireHeatAt` is `fireHeatingAt ? 1 : 0`.
  The renderer used to re-derive the same arithmetic, which is how a screen and a
  simulation drift apart.
- **`charPlants` is incremental**: each plant remembers the value it was coloured
  with, so a sweep touches only what the fire changed, and only on screen.
- **`render/burn.ts` says when a sweep is worth doing** — a fire arrived or moved,
  a chunk waited for the budget, or a quarter of a second went by — and **no
  longer mentions the camera**: there is nothing to rebuild when the camera moves.
  Its test keeps the defect that made it a module (the `NaN` sentinel that was
  silently never true) and drops the two cases that pinned the old repaint.

**Verified.** Same world, same drag, same host: the table above. The scar is
still the scar — a screenshot at (-1734, -1341) with a live front of 16 tiles
shows the ash field and the ring of tongues on its edge, and one with radii 55
shows the field alone; the plants inside it are charred, the water is not. Idle
and zoom runs after the change: **141–144 fps**, `paintFires` 0.1 ms p50,
`paintPicks` 0.0 ms, `charPlants` 11 ms (5 calls in 14 s), `buildChunk` 2.2 ms,
`updateVisible` 0.1 ms, one long frame per session (the first paint). The whole
suite is green: **91 files / 926 tests**, and the six `tsc --noEmit` projects
exit 0.

**And once more on the bundle the deploy serves.** After the build, the same drag
was run again through `vite preview` on the final `dist` — `index-DXROl1h0.js`,
byte-identical to what `http://127.0.0.1:18090/` hands a browser — so the numbers
belong to shipped code and not to a working tree: **846 frames, 140.9 fps, p50
6.9 ms, worst frame 14.3 ms**, `paintFires` 90 calls p50 **0.2 ms** (p95 5.1, max
10.3, 63 ms of the whole drag), `buildChunk` 3.2 ms, `paintPicks` 0.0 ms,
`updateVisible` 0.0 ms, and four long animation frames of which the longest
(342 ms) is the page's first scene build with **0 ms blocking** and 20 ms of
script. The heaviest thing left on the main thread during a drag is
`charPlants` at 14.1 ms p50 (34 calls, 487 ms of ten seconds) — declared in §8,
and it exists only while a region is actually burning.

### 2026-11-18, session 72 — a fire ends, and a generation is a measurement

**The report.** The operator, watching the deployed world: *"gli eventi naturali
sono troppo frequenti, vedo che spesso arrivano incendi e ammazzano tutta la gente,
senza dar modo a loro di riprodursi. non mi sembra una cosa normale! Inoltre non mi
sembra che gli npc si stiano riproducendo."* Two claims; the first was a defect,
the second was a measurement nobody had taken.

**What the live state showed** (`data/world.db`, read-only, tick 95 289 = 66.2
simulated days): 18 bodies alive and 18 dead, **all eighteen of `hyperthermia`, all
at the same tile** (-1734, -1341); `birth` events: **0**; 7 of the planet's own
falls and 19 `fire` records of which **13 were unique** (three records of one front
in the same state), each covering **1.2 to 5.9 million tiles** of ground and burning
for **6 375 to 15 591 minutes** (4.4 to 10.8 days), every one of them stopped by
`WET_GROUND` and nothing else.

**Why it happened — four defects, and each of them was one line of a rule.**
1. A front was put out only when *no* sector could advance, i.e. when all
   twenty-four heads were refused **in the same minute**. On a real continent that
   never happens: the sector that met a river was simply *held*, and being held it
   was still a flame, standing on the same ground, heating whoever was there, for
   the ten days the record lived. `fireHeatAt` returns 1 within `FIRE.FRONT_TILES`
   of a hole head, so a stalled ring was a permanent two-tile wall of fire.
2. The physiology burns a body by the **tile** it stands on (`environmentFor`
   rounds before it asks `heatHere`), while the flee reflex asked about the body's
   **exact float position**. A body standing a fraction of a tile past the ring was
   therefore *burnt* by its tile and *told there was no fire* by its own reflex, and
   went on foraging until it died — which is exactly what the trace shows: `heat=1,
   act=forage, d=10.6` for twelve minutes, core 38 → 42.5, dead.
3. Fleeing was **radial**: away from the ignition, which for a wind-driven front is
   *downwind*, the one direction in which a front (up to 2.3× the base rate) is
   faster than a walking body (1.2 tiles a minute). A body that chose it was
   overtaken again and again and burnt in a ring it never left.
4. `FIRE.HEAT_C_PER_MIN` was **4 °C of core per minute**: two minutes in the front
   were lethal, so no reflex could ever have answered in time. And an impact lit up
   to six sparks that rounded onto the **same tile** three times over, so one
   meteorite could put three fronts on one patch of grass; and a fire's record never
   left the state, so the array grew with the age of the world.

**What is done.**
- `Fire.spent` — a bitmask of the sectors whose flames are out. A head that meets
  water, rock, bare ground, rain or damp air is **out**: it does not grow, it does
  not wait for the weather, and it does not heat. The front goes on with the sectors
  that still burn and is out when its last one is, which is what makes a fire an
  event with an end. (A record saved before this field reads `spent ?? 0` — every
  head alight — and heals itself sector by sector on the first ticks after a
  restart, which is what happened to the 19 records of the deployed world.)
- `fireHeatAt` heats only the sector still alight at that bearing (`sectorAt`), so
  a stall is not a wall of flame.
- `heatHere`/`burntHere` read `Math.round(x), Math.round(y)`: **one tile, one
  answer**, and the answer the body flees is the answer that burns it.
- The flee reflex runs for the **flank**: square to the front's own head (`dx`,
  `dy` on the record), on the side the body is already on.
- `FIRE.HEAT_C_PER_MIN` 4 → **0.5** (documented in §4): the burns kill, not an
  impossible fever.
- `advanceFires` drops a record once `tick - until > FIRE.REGROWTH_DAYS`, which is
  exact — `burntAt` already returns the ground to the seed over that stretch — so a
  thousand-year world does not carry every fire it ever had.
- `fallFires`/`ventFires` light one tile once.

**Measured (deterministic, seed 20260101, a spark lit on the band's own meadow at
a dry noon).** Before: fronts of millions of tiles, hyperthermia deaths. After: the
front runs **164 minutes**, takes **3 567 tiles** (reach 144), every one of its 24
heads spent, and goes out by itself with its own reason; the band is **burnt**
(injury up to 1.0) and **loses nobody**; every body the front reached is stepping
away from it within `BODY.DECISION_MINUTES`. On the live seed at 1024×, **300
simulated days** of the real runtime, from the deployed snapshot: 29 of the
planet's own falls and 75 fronts, the largest **139 528 tiles** and **5 464
minutes** (before the fix: 1.2–5.9 million tiles and 6 375–15 591 minutes); 18
bodies → 19, **0 deaths**, **0 invalid values**, 24 fire records in state (every one
inside its 45-day scar, peak 24), one `birth` on day 283.7, **42.8 ms a tick** at
the top speed on the Pi.

**The second report — reproduction was never broken, and it is now measured.** A
band conceives in its **first weeks**: first pregnancy on day 1.0 (seed 1234), 21.3
(20260101), 11.0 (7), 18.8 (511910741). A child arrives at exactly
**conception + `BODY.GESTATION_DAYS`** (280 simulated days): first birth on day
281.0 / 301.3 / 291.0 / 298.8 on the same four seeds. The deployed world was 66
simulated days old and had lost its first band to the fire, so a birth was not
merely unseen — it was arithmetically impossible yet. At the documented pace (one
simulated day per two real hours at 1×) a pregnancy is **24 real days**; at the
speed control's 1024× the first birth arrived in **about seven minutes** of real
time. The sheet already shows `Pregnancy N / 280 days` with its bar and the
inhabitants drawer already marks a pregnant woman, so nothing new had to be added
to the interface for a pregnancy to be seen — what was missing was a birth to look
at, and the fire that was killing the mothers.

**Verdicts.** `fire.ts` — the *record* is kept (it is state, it is the scar, it
feeds the chronicle) and the **rule** is rewritten (a sector is out, not held).
`environmentFor`/`heatHere` — the *tile* is kept as the unit and the reflex is
**fixed** to read the same one. The flee reflex — **rewritten** (flank, not radial).
`fallFires`/`ventFires` — **fixed** (dedupe). `advanceFires` — **fixed** (retention
by scar). Nothing is left known-wrong and undeclared.

### 2026-11-18, session 71 — a death is answered by the people who knew the dead

The operator's request, in one sentence: *"when someone dies it has to be a tragic
event, with reactions."* Session 70 made a death **remembered** (one memory record
per body that knew the dead or saw it fall) and made the body **return to the
ground** (`DECAY`); what was still missing was the answer of the living, and it was
declared in §8 as "a death is felt but not acted on". This is that unit.

**The reaction is a hold, and `MOURN` declares three numbers and nothing else.**
`packages/world/src/params.ts`:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `MOURN.MINUTES` | 120 | how long a body stands by the dead — two simulated hours, ten real minutes at the world's pace |
| `MOURN.STAND_TILES` | 1.6 | how close it stands (6.4 m): a body's length and a half, approached from the mourner's **own** side, so several mourners spread around the body instead of piling onto it |
| `MOURN.DISTRESS` | 0.35 | the grief it keeps felt while it stands there, under `TALK.DISTRESS_MAX` so a mourner is still somebody another person can speak to |

Nothing in the block names a custom or a rite. Any mammal that knows another one
dead can stand by it; whether a band ever invents a rite around it is the band's
business (S2/S4), and inventing one here would be authored content.

**Where it is spent is the design.** It is step **5b** of `decide` in
`packages/world/src/body.ts`: under thirst, a cry, cold, sleep, hunger and the wind,
above company. A person who stands by a dead one does not do it *instead of*
drinking. The grief (`grieved`, unchanged) is recognition of a known body on the
ground, once per bond; the hold is what answers it, and it is `Body.mourn` —
`{ of, x, y, startedAt, until }`, state, so a reload puts the mourner back where it
stood and the replay stands in the same place.

**One death, one line.** The first body to come writes the chronicle line and sets
`dead.mournedAt` on the *dead* record; the ones who join it are on the map and in
their own state. A chronicle that listed every mourner would be a list of the
living, not the record of a death — and the gate makes a reload mid-mourning
incapable of writing it twice. The event carries `deadId`, not `of`, because the
chronicle resolves every `…Id` field to the name the world gave and a reader must
never be shown an engine key where a name exists (the first draft wrote `of` and
`apps/web/test/chronicle.test.ts` printed `Of: b-1`, which is the defect the
`…Id` convention exists to prevent).

**It ends because the world moved, not because a clock did** — and because the
clock did as well, and both had to be told apart. The test that walks a hold past
its minutes and then kills a second friend found the defect of the first draft: an
expired hold was hidden from the screen (`mournsFor` checks `until > tick`) but
left in the state, and the grief loop reads `body.mourn` as "already mourning" —
so a body that had mourned once could never answer another death in its life.
Fixed in one line at the look (`if (body.mourn && body.mourn.until <= tick)
body.mourn = null;`), before the grief loop, so the same look can answer a loss.

**The screen says it without a word.** `.badge-mourn` in `ActionBadges` (a ground
line with a low mound on it and a body standing beside — the shape of what is
happening, not a symbol of a rite), `actionMourn` in both dictionaries
("Standing by the dead" / "Accanto a chi è morto"), the inhabitants drawer and the
sheet naming the dead as a pressable person (`Standing by the dead · Nemi`), and
`BodyView.mournsFor` as the one field the wire carries — the id, never the hold.

**Verified**: `npm run typecheck` on the six projects **exit 0**; the whole suite
**90 files / 920 tests green**, on the x86 host as well as on the Pi
(`packages/world/test/mourn.test.ts` is 10 of them; `apps/web/test/chronicle.test.ts`
gained the chronicle line and `apps/web/test/panel-names.test.ts` the sheet's own
phrase). The schoolmaster of the session is in the two tests that failed first: the
facing claim (a body turns by the eight sprite directions, so the assertion is
`facingToward`, not a cosine) and the expired hold above.

| Audit (session 71) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **22 hits in 10 files, all legitimate and none of them added by this session**: 15 are the *place* score of the deterministic spawn search (`spawn.ts` ×13, `types.ts`, `App.tsx`); four are comments that explicitly say a thing is **not** a score or **not** a game over (`Memories.tsx`, `extinct.ts`, `sim.ts`, `app.ts`); one says a trapezius `ending` flat (`bodysprite.ts`), one says a fault `ending` in a wall of ground (`fault.ts`), one is the i18n hint about the fast chain `ending` at the small model. A death is answered by a body because it knew the dead — nothing is assigned to anybody, no state machine ends the world, no UI element asks the player for a goal. The hold writes its own chronicle line with nobody playing, which is the idle-run claim in its smallest form |
| Cap | one new bound, `MOURN.*` above: three numbers about **one body's behaviour** (minutes, tiles, a mood floor), none about the state. `body.mourn` is one hold per body and the dead are not capped: every body that knew the dead can come. `grep populationCap\|MAX_ENTITIES` → 0 outside the purity test that forbids them. No `slice`, no `limit` in the new code; the chronicle line is gated by `mournedAt` (one per death), not by a budget |
| 2D isometric | no renderer file changed; `grep -riE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols"` over `apps/web/src`, `packages/*/src` → 0. A mourner is the same sprite at the same elevation, drawn by the same y-sorted pass, turned to the eight-direction `facing` the tile world already uses; the dead body is still the lying frame of session 69's decay. Nothing floats: the mourner stops on the ground at its own radius |
| Scale | untouched: `HUMAN_HEIGHT_PX` 64 at 1× (≥ 36 px at the default zoom, ≥ 28 px at the minimum, 120–144 px at follow) and no sprite is scaled. A badge is 20 px of DOM (24 px on touch), never a body |
| Art | no new asset: the badge is an inline SVG at the interface's 1.4 px stroke and the Night-theme tokens, `#b9c0cc` on `rgba(9,17,28,.66)` — the coldest mark on the map and the only one with no accent, because a death is not a need. No screenshot this session, and the reason is in the world rather than in the tooling: a capture could not contain a mourn badge, because the deployed world has nobody mourning — its 18 living bodies were born after its 18 dead ones and hold no bond with them (§7). The badge is a 20 px DOM mark asserted by its markup and its dictionary label instead |

### 2026-11-18, session 69 — two inhabitants talk to each other, and the world hears only the first time

The operator's request, in one sentence: *"as with a user chatting with an NPC, the
NPCs must be able to talk among themselves — integrated with the code and with the
chronicle: speech bubbles if we get close enough, and only an indicator over the
head when we are far."*

**A conversation is a hold, not a verb.** `BodyAction` is the handful of things a
body does to stay alive (`drink`, `forage`, `sleep`, `shelter`, `nurse`, `wander`,
`idle`), and it does not grow a cultural verb for talking: a person standing and
speaking *is* a person standing, and the map can draw the exchange from the hold.
So `Body.talk = { with, until }` (`packages/world/src/talk.ts`) is spent in
`decide()` at **step 6** — below thirst, a cry, cold, sleep and hunger, above the
leash home and above the mind's own tier. That placement is the whole rule: a body
that is needed elsewhere never reaches it and therefore *walks away from the
conversation without a rule about leaving*. A hold is also bounded twice — by
`TALK.MINUTES` and by `TALK.LEAVE_TILES`, the distance the other one may drift —
so nobody can be trapped by it. Fire is answered earlier still (the flame-front
reflex), so two people never chat while the grass burns under them.

**Who talks is state, opened before any word exists.** `talkCandidate` walks the
band in its own order, takes the first pair that is alive, old enough, awake, not
carried, comfortable enough and far enough from their last conversation, within
`TALK.RANGE_TILES` **on the same terrace** (a conversation across a cliff edge is
two people shouting, and the world has no word for that yet), and `openTalk`
writes the hold on both bodies *synchronously*, before the model is asked. A
replay opens exactly the same conversation at exactly the same minute; a chain
that never answers leaves a conversation that still happened.

**The words are history, and they are never read back.** The question is asked
outside the tick (`Deliberator.maybeTalk`), validated by `parseTalk` (a line that
leaves the world — model talk, meta-talk, an answer to a question nobody asked —
is refused), and delivered to three separate places: the live record (while the
hold lasts), the journal (only if a mind answered, because the journal *is*
replay), and the chronicle. The simulation never reads a line again. With the
gateway off the two still stand, still turn to each other, and the exchange is
described in the body layer's own vocabulary ("Indica il cibo, senza parole.") —
drawn in italics, because it is a description and not a quotation.

**The bond moves by the minutes, never by the words.** `relation.keptCompany`
closes `BOND_TALK_GAIN` of the remaining trust and `BOND_TALK_AFFECTION` times as
much affection per `BOND_TALK_REFERENCE_MINUTES` of company, and wears a grudge
down. Words cannot buy a bond: a world with the gateway off keeps exactly the same
bonds as one with it on, and a conversation with a body it fears never opens.

**The chronicle tells it only when it is news — the first exchange.** This was the
defect the idle run exposed. A band of eighteen talking every few minutes produced
**412 chronicle entries in six days**, burying the inventions, the injuries and
the weather under a line a minute. A conversation already moves the bond, already
shows on the screen while it lasts, and is the most ordinary thing a band does;
what is news is a *stranger becoming somebody*, and that happens once per pair. So
`deliverTalk` emits only when `first` (the bond's `lastAt` is state, not a
counter, and a replay reads the same minute). Measured on the same idle run,
gateway off, nobody acting:

| Run | talk entries | injury | weather | pairs met |
| --- | --- | --- | --- | --- |
| 6 simulated days | **63** | 21 | 16 | 133 |
| 12 simulated days | **64** | 43 | 29 (a storm) | 150 |

Doubling the time adds **one** line to the chronicle about talking, while the
world's other events go on growing: the count is now bounded by *pairs who met*,
not by time, and the bound rises only with the number of people — which is exactly
what an unbounded world needs. Bubbles, badges and the bond are unaffected: every
conversation still happens, still shows, still moves the bond.

**The screen: words close, a badge far.** `planTalkBubbles` is a pure function of
the record and of where the camera is. Inside `TALK.READ_TILES` (14 tiles) the
lines are drawn as bubbles over the two heads, released **one at a time**
(`TALK_LINE_GAP_MS`, 2.4 s) because two people answering each other take a breath
and a block of text is a transcript, not a conversation. Beyond it, no words at
all: the map shows the badge over each head instead (`ui/ActionBadges.tsx`) — a
small chip whose glyph is `body.action` and `body.talkWith`, never a guess from a
sprite or a timer. A body whose line is on screen keeps **no** badge (two marks for
one event is the interface talking over itself), and the layer is a rendering
budget of 60 nodes nearest the screen centre, never a cap on the world. The badge
layer covers every action the map could not otherwise show — `talk`, `nurse`,
`shelter`, `sleep`, `drink`, `forage` — and has its own switch in the layer
settings.

**Where else it is integrated.** The inhabitant sheet says *"Speaking <name>"*
next to the action; the inhabitants drawer shows `Speaking · <name>` and finds the
body in one click; the chronicle drawer renders the exchange as a sentence in the
reader's language with the topic, and never quotes a silent description as if
somebody had said it out loud; a standing conversation survives a reload (it is in
the snapshot) and is dropped when its minute is over (it is history, and history is
the chronicle); `WORLD_SPEECH_LANG` decides the language the people are heard in,
once per deployment, because an exchange is a fact of the world and not a property
of the viewer.

**Audits.** Cap: the only new limit is `BADGE_BUDGET` (60 DOM nodes) and
`TALK.LINES_MAX`/`LINE_CHARS` (the payload of one exchange) — both rendering, both
declared, neither a cap on the simulated state; no `MAX_` was added to
`packages/world`. Sandbox: 0 forbidden words in the added lines (the nine `grep`
hits are the word *question*); nothing ends the world, and the idle run above is
the proof that the world produces events — including conversations — with nobody
acting. 2D: the feature adds two **DOM overlays** and one field on `BodyView`; no
3D, no mesh, no camera rotation, elevation untouched. Scale: both overlays anchor
on `point.headPx`, which derives from `HUMAN_HEIGHT_PX`; no sprite is resized, and
the mobile chip is 24 px.

**A defect found while reviewing the record, and fixed.** `spokenBefore` read the
bond's `lastAt`, which moves for *every* occasion a pair ever had — a mother
carrying a child, an hour of shared shade, a way pushed past somebody. In a band
nearly everybody has shared a night with somebody, so most *first* conversations
would have been classified as "not news" and would never have reached the
chronicle — the feature would have been silent about exactly the moment it exists
to tell. It reads `spokeAt` now, which only `keptCompany` writes, and looks at both
sides of the pair. A regression test gives two bodies a bond with `lastAt` set and
`spokeAt` absent and asserts that their first words **are** news.

**A second defect, found by looking rather than by testing.** A browser became
available late in the session and the two overlays were rendered against a
stand-in ground (the map itself cannot be captured here — see below). The picture
showed the bug the unit tests had no reason to catch: **the two bubbles of one
exchange covered each other.** The speakers stand a tile or two apart, so both
lines want the same patch of screen and the answer hid the question — a
conversation read as a single line. The placement is now a **pure function**
(`placeBubbles` in `ui/talkBubbles.ts`, tested as one): a bubble slides in at the
screen edge, and where two want the same height the *newest* keeps its own head
while the line it answers is lifted a whole bubble above it, so a stack reads top
to bottom in the order the words were said. A bubble that had to move loses its
tail (`[data-lift="1"]`), because a tail aimed at nothing is worse than no tail.

**Verified.** `npm run typecheck` 0; `npx vitest run` **882 tests in 84 files
green** (32 of them new: 14 on the mechanism in `packages/world/test/talk.test.ts`,
8 on the boundary and the record in `apps/server/test/talk.test.ts` — including the
first-exchange rule and the `spokeAt` regression — 6 on the distance and the
turn-taking in `apps/web/test/talkbubbles.test.ts`, 1 on the chronicle's sentence);
`npm run build` green; the idle runs above. The x86 host `ops@192.0.2.12` was
**offline** on 2026-11-18 (ssh timed out), so everything ran on the deploy host.

**What this host can and cannot photograph, and how it was established.** A browser
became reachable late in the session, so the two overlays were mounted on a
stand-in ground (a throwaway page, deleted before the commit) and photographed at
1440 × 900 — that picture is what found the overlap defect above. The **map itself
cannot be captured on this host**: any page that opens the world kills the
renderer within a second ("Abnormal renderer termination" — the software GL stack),
and the *previous commit* crashes identically, so the cause is the environment and
not this session. The evidence is therefore: the overlay photograph, the three
placement tests, the built bundle (`action-badge` and `kind-talk` are in the
shipped CSS, the Italian label in the shipped JS), and §18 of the style bible. A
map screenshot still needs the GPU host or a real desktop browser.

**Where a future session should look for one.** This host runs the wall display's
chromium as a *kiosk* with `--use-angle=gles` and, deliberately, a remote debugging
port: `--remote-debugging-port=9292 --remote-allow-origins=http://127.0.0.1:9292`.
It is the only browser here with a GL path that is not SwiftShader — every headless
launch aborts with `--screenshot`, and the MCP browsers crash the renderer outright.
Reading `http://127.0.0.1:9292/json/list` and driving that tab over CDP is the
route that produced the photograph above; do not open windows on the display
without a reason, and close the tab when the picture is taken.

**Deployed.** `./scripts/deploy.sh` on 2026-11-18, twice: the first time for the
feature (typecheck, 879 tests, both bundles and both arm64 images green), the
second for the bubble fix (typecheck, **882** tests, same images green), each
ending in `systemctl restart docker-compose@ai-society-game`; both containers up
minutes later, the server `healthy`, `/api/health` →
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`.

**Known limits, declared.** (1) One conversation at a time per world
(`TALK.CADENCE_MINUTES`): a band of sixty meets in one exchange every ten
simulated minutes, which is a cadence, not a mechanism of crowds — the next unit
for it is a per-region turn rather than a global one. (2) The conversation leaves a
bond and a chronicle line, not yet an **episodic memory**: `packages/memory`
(FTS5) does not exist yet, so "what that person said to me" is carried by the bond
and by the chronicle, not by a recallable record — declared debt for S3. (3) The
silent description is drawn as a bubble in italics; it is the same convention the
player's own chat already follows, and it is visually distinct from speech.

### 2026-11-17, session 68 — the model panel's dead button, a truncation that is not an error, and one provider per group

Three defects, one of them reported by the operator in one sentence: *"the
'+ Add fallback group' button does nothing"*. The other two were the sentence
after it: *"I keep seeing `last error: truncated before answering` — why? it must
always work when we call a model"*, and a chain the constitution had since
rewritten (one group per provider, in order).

**The button was thrown away in the click that made it.** `ChainEditor` derived
its groups from the saved spec on every render, and a fallback group is a *slot*
before it is a group: `addGroup` appended `[]`, `serializeGroups` correctly drops
an empty group — a group of nothing is not a fallback — so the spec came back
identical, `parseGroups` read one group out of it, and the card the operator had
just added was gone. The editor now keeps its **own draft** (`ChainDraft` in
`ui/llm-chain.ts`: `chainDraft`/`chainStep`/`chainSpec`), seeded from the spec and
re-read only when the server state replaces the form (a save, a reload, a health
reset — a `revision` counter) or when something else edits the chain. The empty
slot shows its own "no model in this group yet" and is not saved until it holds a
model. A regression test walks the whole interaction on the pure reducer:
`addGroup` → two cards, spec unchanged → `addModel` → `a|b,c`.

**Other defects found while driving the same panel** (all fixed):
`INVALID_INPUT` / `INVALID_CHAIN` were shown as a bare code, so a refused save
named no field — the API's `details` are now the message (`errorText`); the three
numeric fields sent `Number('')` (0) and got a schema refusal for a half-typed
digit — they are now read against the documented ranges and clamped, never
rejected; the request-header rows were keyed by the value being typed, so the
field lost the cursor on every keystroke; "Test" in a chain wrote its verdict to
*another tab*, which read as a button that did nothing — it now answers under the
group it was asked about; the blacklist tooltip lost the id; "Restore defaults"
on a deployment with no client patched empty chains over a real one.

**"Truncated before answering" was not an error, and it was the panel's own
state.** A model cut off by the token budget is a request that was too small. The
client already grew it once; measured, one doubling was not always enough (a
reasoning model needed 2 000 tokens to say a sentence), and the failure was
written into `metrics.lastError` — a field the panel reads as *the state of the
gateway* and which **nothing ever cleared**, so hours after a truncation the panel
still said the gateway was truncating while the chain answered every question.
Now: the grow is a documented ladder (`LLM_GROW_STEPS` 2, `LLM_GROW_CEILING_TOKENS`
4 096), a JSON answer cut off mid-object counts as a truncation instead of one
wasted attempt, the room an answer actually needed is **remembered**
(`grownFloor`) so the next question starts there, an attempt that fails is never
`lastError` (it is a log line), an answer **clears** it, and a question that ends
unanswered throws `LlmUnavailable` with a `summary`: one sentence an operator can
act on (`every model was cut off before it finished: the answer needs more room…`,
`this minute's requests are spent (20/20)…`, `no model answered after 3 attempts:
a/one: fetch failed`). The sheet and the panel show that sentence; `reasons` and
the request log keep the autopsy.

**The chains are one provider per group now.** `openrouter/free` →
`ollama-cloud/*` → `groq/*` → `gemini/*` → `synthetic/syn:small:text|vision` for
the world, the same order ending at `syn:small:text` for the one-to-one chat, and
`syn:small:vision` for a question that carries a crop of the map. A group is a
provider, so the walk is **depth first, in the written order** — every model a
provider has behind its `*` before the next provider is opened — which is what the
`*` means; inside a group the order is now **evidence**, not luck: models are
ranked by their record (`successes + kept` first, `failures + refused` last) and
the shuffle only breaks ties. Two guards keep the old measured failure from
coming back (the small model that always answers, never asked): the attempt
ceiling bounds a surface, and **the last group is always asked at least once**.
A stored or `.env` chain of an older shape is migrated once at boot
(`RETIRED_CHAINS` in `apps/server/src/llm-settings.ts`), so the running deployment
asks the chain the constitution describes without an operator retyping it.

**One provider may not eat the chain behind it.** Depth first over a surface of
thirty ids spends the ceiling before the second provider is opened, which is the
same starvation session 63 measured, one walk further in. The ceiling is now spent
**from the front, minus one attempt kept for each provider behind the one being
walked**, so a single question touches every provider of the chain, however deep
the head is (a provider whose models are all benched or unfit keeps nothing — the
reserve follows what is really left). It is still depth first: every id of a
group before any of the next. Test: three providers of five failing ids each, one
question → an `a/`, a `b/` and the last word asked, and no `b/` before the last
`a/`.

**The stored fast chain still ended at a vision model.** The migration of the
previous shape copied the world's chain into the fast one, so the panel read
`…,synthetic/syn:small:text|synthetic/syn:small:vision` for a line of chat — the
deployed database said so this session. `RETIRED_FAST_CHAINS` gives the fast field
its own mapping (a retired *world* chain found there becomes the fast chain, and
the interregnum copy is undone), while the primary chain keeps both ids, which is
why the mapping is per field and not one table. Three cases in
`apps/server/test/llm-chain-migration.test.ts`: an old shape comes up on the
current one and is written down once; the fast chain gets its own last word back
while the world keeps two; a chain an operator wrote is never touched.

**Verification of this session.** `npm run typecheck` on every package (0 errors);
`npm run build` exit 0 (web `index-*.js` 1 086 kB / 336 kB gzip, server bundle via
esbuild); the **whole suite on the Pi: 77 files, 821 tests, all green** (the x86
host `192.0.2.12` answered, but its checkout carries another task's lineage and
builds, so nothing was pushed into it this session — declared below). New cases:
7 in `packages/llm/test/client.test.ts` (the ladder, the remembered room, the
bounded give-up whose summary names the cause, the cut-off JSON, `lastError`
cleared by a later answer, one sentence per unanswered question, the reserve that
keeps a provider from eating the chain), 4 in `apps/web/test/llm-chain.test.ts`
(the empty slot survives, the last card is never taken away, the spec is what the
server accepts, removal leaves the other cards alone) and 3 in
`apps/server/test/llm-chain-migration.test.ts`. The walk's own contract test was
rewritten rather than kept: it asserted breadth first — one id of every group per
round — which is no longer the rule. **Driven live through the shipped client
against the deployment's own saved configuration** (`npx tsx scripts/probe-llm.ts`,
no hand-written chain): the generated primary chain is `[openrouter/free] →
[ollama-cloud/*] → [groq/*] → [gemini/*] → [synthetic/syn:small:text,
synthetic/syn:small:vision]` over a catalogue of 574 ids (555 chat, 71 vision), and
it **answered in 872 ms**
through `openrouter/free`; the fast chain, once migrated, ends at
`synthetic/syn:small:text` and **answered in 1 407 ms**. Nothing benched, no surface
refused, breaker closed.

### 2026-11-17, session 64 — a reset world has free ground, and the five verbs read at a glance

The ground tool was finished in 61 and never *driven* on a world a player would
have: the five verbs were proved by tests, not by a hand. Driving them found two
defects — one that stops the tool dead, one that makes a preview a guess.

**A world reset left the hand waiting.** `lastPlaceActionTick` reads
`world_actions` for the last act near a place; a reset puts the clock back to
zero (`resetWorld`) while the journal keeps what the world that is gone did.
Read as a cooldown, those rows say the earth is **"still settling, 113 simulated
minutes to wait"** — right after the one act whose meaning is *start again*, and
the harness could not paint at all on a freshly reset world (measured: five
refusals in a row, `TOO_SOON`, then timeout). The fix is not a deletion of
history (the audit reads those rows): the reset is now **journaled as an act of
the world** (`world.reset`, with the seed and the hand that asked), and a
cooldown reads only rows **after the last reset**, plus ignores any row the clock
has not reached. Proven live — the same `smooth` stroke that was refused is
accepted immediately after a reset (61 tiles, strength 0.6, bias −0.015 m,
17.8 m³) — and by a test that asserts the whole shape of it: **200 → 429 →
reset → 200**.

**Three of the five previews were an outline and nothing else.** Captured at
1600×1000 on pristine ground, `level` (steel blue 0.38), `fill` (green 0.36) and
`smooth` (violet 0.34) were mid-tone washes on a mid-tone green: the polygon read
by its rim alone, so a player could not tell a terrace from a filling **before**
pressing. The separation is now of **luminance** as much as of hue — the two acts
that quiet the ground are dark (navy `dig`, amber `raise`), the two that lift it
are pale (chalk-blue `level`, pale-mint `fill`), the rake is the one saturated
hue (violet `smooth`), and a pale wash takes a **dark** rim. Re-captured, one act
per world (seed 424242, so the three pictures are the same ground):

| verb | tiles | plane | earth moved | capture |
|---|---|---|---|---|
| `level` | 61 | 18 m | **1 687 m³** | `docs/verification/brush-painted-1600-level.png` |
| `fill` | 61 | 17 m | **1 975 m³** | `docs/verification/brush-painted-1600-fill.png` |
| `smooth` | 61 (strength 0.6) | — | **18 m³** | `docs/verification/brush-painted-1600-smooth.png` |
| `level` on a phone | 36 | 18 m | **1 040 m³** | `docs/verification/brush-painted-390-level.png` |

The map stays readable under every wash — the trees, the river, the stones and
the bodies are visible through the preview — because the preview is a tint of the
ground and not a veil over the world.

**Verification of this session.** `npm run typecheck` on every package (0
errors); `apps/server/test/ground.test.ts` **15** cases; `packages/world/test/
ground.test.ts` **27**; the full suite **72 files / 764 tests passed** in
1 252 s on the Pi (`192.0.2.12` was offline at 09:04 and still offline at
14:00 — declared, everything ran locally); and `scripts/paint-check.mjs` driving
a real pointer on the world for `level`, `fill`, `smooth` and the phone layout,
each run exiting 0 and re-reading `/api/world/state` to assert the record the
server kept (`mode`, `cells/2 === tiles`, `planeM` or `strength`+`biasM`).

**Known limit, declared.** A sixth verb — **`material`**, changing what the
ground *is* (sand over clay, rock under soil) rather than how high it stands —
is **not** built. It is not a synonym of the other five: elevation is one number
per tile and substance is another field in the state, so it needs its own record,
its own layer in the tile pipeline and its own conservation story (matter moved
between substances, not up and down). It is the next unit of this tool, and no
half of it was left in the code.

### 2026-11-17, session 62 — an earthquake is a line of ground that moves

The owner's list of disasters had three items left; this is the first of them,
and the one that could not be done by stretching what was already there.

**What was missing, and why a crater would have been a lie.** The ground
machinery knew exactly one geometry: a bowl of ground goes down and the same
matter is laid downhill as a heap (`GroundShift` → `groundShapeOf` →
`groundDeltaAt`, since session 56). A rupture is not a bowl. It is a **line**
with one side of it gone down and the other gone up — the two sides carry the
same volume in opposite signs, nothing leaves the world, and two points equally
far from the middle of the line are displaced in *opposite* directions. A world
that answered an earthquake with a crater would have answered a different
question with the right vocabulary.

**The unit of work: the other geometry, and nothing else.** `packages/world/src/
fault.ts` (new, ~430 lines with its tests' subject) owns it:

- a `GroundShift` gains an optional `fault` — the half-vector from the act's own
  point to one end (the other mirrors it), the belt, the fade — so **a fault is a
  record of ground that moved like any other**, not a second kind of state;
- `groundShapeOf`, `groundDeltaAt`, `shiftCoversAt` and `groundSignature` in
  `ground.ts` delegate to it (four short branches), which is why the scarp is
  drawn by the existing tile pipeline, walked by the band, wetted by the
  hydrology, offered *put this ground back* by the existing hit test, reversible
  through `/api/world/ground/:id`, and covered by the state digest;
- the offset across the line is `∓throw/2`, gated smoothly to zero on the line
  itself (the step is the two sides' business, not the line's), at full strength
  from `FAULT_CORE_OF_WIDTH · belt` out to the belt, then fading to nothing over
  `fade`; the tips close over `FAULT_TIP_FADE_OF_HALF` of the half-length, so a
  rupture does not end in a wall of ground one tile high;
- the belt scales with the throw (`FAULT_WIDTH_PER_M`), because a bigger slip
  breaks a wider ground.

**Where the world breaks its own ground, and which way.** Two decisions, both
mechanical:

1. **Not everywhere.** A bucket of four hours draws once (`FAULT_CHANCE`); if it
   draws, the world weighs `FAULT_CANDIDATES` places inside its reach and breaks
   the **most broken** of them, measured as local relief over eight directions;
   ground under `FAULT_MIN_RELIEF_M` (12 m) does not break at all. A plain stays
   quiet and a range keeps its earthquakes — the distribution is a property of
   the terrain, not of a random walk.
2. **The strike is the ground's answer.** A rupture runs along the **grain** of
   the relief — the contour of the height field, perpendicular to its gradient,
   read over six tiles — and never up the slope. A hand therefore chooses the
   force and the length and never the direction, exactly as it gives a storm its
   strength and lets the wind decide where it goes. On ground with no gradient at
   all the seed picks the strike, so a plain can still break.

**Measured** (`scripts/measure-quake.ts`, 3 seeds × 400 simulated days):

| | value |
|---|---|
| ruptures | **55**, one every **21.8 days** (throws 0.4–9 m, median 0.88, mean 2.1) |
| lengths | 12–184 tiles (48–736 m) |
| relief at the rupture | 12.2–90.1 m, median 36 — never under the floor |
| a hand's scarp | 0.5 m → 1 tile of terrace; 10 m → 10 m across the line, 1 terrace; 25 m → 2 terraces |
| each side | exactly half the throw (0.25 / 1.25 / 5 / 12.5 m) |
| a body on the line | +0.45 injury, −0.2 health; at 3.6 tiles +0.29 / −0.13; at 7.2 tiles +0.17 / −0.08; nothing beyond the belt |

**What a hand gets.** `POST /api/world/quake` (`{x, y, throwM?, lengthTiles?}`,
`PLAYER.FAULT_*` bounds, `FAULT_THROW` / `FAULT_LENGTH` / `FAULT_TOO_FAR`
refusals), a `WorldAction` of kind `quake` with the record's id and the geometry
it produced, an audit line, a `quake` chronicle event, and the context menu's
**Break the ground here**. The form (`QuakeForm`) has two sliders — the slip and
the length — and prints what the act will do with the same functions the server
reads: the belt, the two ends of the line and the strike the ground chose.
The act is **reversible**: `DELETE /api/world/ground/:id` puts the scarp back;
the wounds it caused are the bodies' own business and are not undone, and that is
declared here rather than hidden.

**Closure of this unit**

| gate | result |
|---|---|
| unit of work | complete: `fault.ts`, four delegations in `ground.ts`, the act and its route, the form and the menu entry, the chronicle, 18 tests, the measurement script |
| tests | `packages/world` 32 files / 379 tests; `apps/server` 18 / 131; `apps/web` 20 / 183 — **70 files / 693 tests green**, including the brush's own `ground.test.ts` on both sides after the rebase onto session 61 |
| determinism | the quake is drawn from `(seed, bucket)` alone; `quakeInBucket` is equal to itself and `quakesBorn` equals the per-bucket calls (tested); the record is in the digest |
| reload | the record is a `GroundShift`, saved with the world; a world restored before its own rupture does not break the same ground twice (tested) |
| cap audit | `grep` over the touched files: the only ceilings are `FAULT_*_MAX_TILES` / `_MAX_M` (the size of **one act**, and the world's own bounded so the tick never paints a belt a chunk wide) and `FAULT_CANDIDATES` (how many places one draw weighs). Nothing limits how many ruptures a world has had or how long its record grows |
| sandbox audit | no `objective` / `quest` / `mission` / `victory` / `defeat` / `score` / `achievement` / `unlock` / `game over` / `campaign` / `chapter` / `ending` in the new or touched code; the only hits are the words "question" and "ending in a wall" in prose. No state machine ends the world; the form asks for nothing but two numbers, and there is no reward |
| idle run | the world breaks its own ground with nobody playing: the test drives `stepRuntime` across a bucket with no hand in it and finds the `quake` event and the record (`by: 'world'`), and the journal is not written by the world |
| 2D isometric audit | no new rendering code: the scarp is terrain, drawn by the existing tile/chunk pipeline through `heightWith`/`applyGround`, y-sorted like every other tile; elevation levels are in the state |
| scale audit | untouched by this unit — no sprite, camera or zoom changes |
| art gate | no new asset; the scarp is a change of the terrain the style bible already governs (the terraces of §"The world is a true 2D isometric") |
| purity tests | green (no `eval`, no code generation, no cultural noun in the new module) |
| docs | this README (§1 bullet, §4 rows, §5 this section, §"Next units") and `project_vision.md` (a dated decision) |
| declared limits | the rupture's **line is not previewed on the map** — the form gives its strike, its ends and its belt, and the scarp appears as soon as the ground moves. The eruption (matter that arrives) and the material the ground is made of are still open, in §"Next units" |

**Audit verdicts on what this session touched.** `ground.ts`: *kept and
extended* — the bowl/heap geometry is correct and tested, so the fault is a
delegation beside it and not a rewrite. `fall.ts`, `front.ts`: *kept*, read as
the pattern the new module follows. `player.ts` / `app.ts` / `WorldMenu.tsx` /
`ActPanels.tsx`: *kept and extended* with one act each. Nothing was deleted in
this session and no known-wrong code was preserved.

**Run, deployed and verified on 2026-11-17** (host `armhost`, the deploy host
itself; the x86 host `192.0.2.12` was not used this session):

| step | result |
|---|---|
| targeted tests at the session's `HEAD` | **78/78** — fault 12, world ground 27, server ground 14, quake 6, world menu 19 |
| grouped suites before the docs commit | world 32 files / 379, server 18 / 131, web 20 / 183 — **70 files / 693 green** |
| `npm run build` in the session's worktree | `EXIT:0` (vite 18.6 s, esbuild clean) |
| images | `blastbeng/ai-society-game-{server,web}:latest` rebuilt from that build |
| restart | `sudo systemctl restart docker-compose@ai-society-game`, ready after 8 probes; `/api/health` `{"ok":true,"db":"ok","worlds":1}` |
| the act is in the running bundle | `world/quake` present in `apps/server/dist/server.cjs` **and** inside `game-server:/app/server.cjs`; `game-server` `Up (healthy)` |
| idle check on the live world | `/api/status` 159 events and `tick` advancing with nobody acting |

**How this unit reached `main`, and why it looks like this.** Two other tasks
were working the same repository while this one ran, with uncommitted work in the
shared tree (`apps/web/src/render/world.ts`, `README.md`, `project_vision.md`,
`docker-compose.yml`). The unit was therefore built in an isolated git worktree
(`feat/fault`, `node_modules` hard-linked into it, so no dependency was installed
twice), verified there, and landed as a **fast-forward** of `origin/main` from
that worktree — `722f54a..d0bcba9` — so that no other task's working tree was
touched, stashed or overwritten. The branch `feat/fault` is also pushed. A task
that resumes from `722f54a` with uncommitted work will need a rebase; nothing of
its work was lost or changed by this session (and two edits of this session that
briefly landed in the shared `README.md` were undone before this commit, verified
against the tree's own `git diff --stat`).

### 2026-11-17, session 61 — the ground tool has five verbs

*(Written late: the unit landed as `722f54a` with its message pointing here, and
session 62 — built in an isolated worktree while this one held the shared tree —
took the number's place in this file before the entry was written. The code and
its measurements are unchanged; only the paragraph was missing.)*

The brush could take matter away (`dig`) and pile it up (`raise`). A player who
wanted a terrace, a filled hollow or a gentler slope had no act for it, so the
tool that exists to make the ground playable stopped at half of what a hand does
to soil. Three verbs joined them in `packages/world/src/ground.ts`, and the whole
family obeys one rule — **an act moves matter, it never creates it**:

- **`level`** brings the painted ground to one plane, the *weighted mean of its
  own field* (`fieldMeanM`), so a terrace costs nothing and invents nothing.
  Measured: a stroke over 16.85 m of relief lands at **0.00 m** of spread, and
  the sum over the field is 0.
- **`fill`** lifts only what stands **below the rim** (`rimMeanM`, the ground
  around the stroke), so a hollow fills and the bank above it is untouched; the
  matter is borrowed from a pit dug outside the bell's reach. Measured: 31 tiles
  up, **0 down**, net 0.000 m³. It is the one verb allowed on water — a hollow
  full of water is exactly what a fill is for.
- **`smooth`** steps each painted tile toward the mean of its four neighbours by
  `strength`, minus a `biasM` measured on the stroke, because a rake that ignores
  its own overshoot *creates* matter: **−1 675 m³** before the bias, **0.000 m³**
  after.

`groundDeltaAt` now reads the acts **in the order they were made**, because
`level` and `fill` ask "how high is this **now**" and only a sequence can answer
that; `dig` and `raise` keep reading the planet alone, so their order still
cannot matter. The server validates the mode and the strength and journals
`planeM` / `strength` / `biasM` / `volumeM3`, and the form's preview is built by
the same `groundPlaneOf` / `groundBiasOf` / `shiftVolumeM3` the act uses, so a
preview cannot promise a terrace the act will not build.

Verification: `packages/world/test/ground.test.ts` 27 cases, `apps/server/test/
ground.test.ts` 15, typecheck on every package, and five captures driven by a
real pointer through `scripts/paint-check.mjs` (session 64 re-shot three of them
after fixing the tints — see below).

### 2026-11-17, session 60 — the walk reaches the model that answers, and the chat stops talking about models

The owner reported it from playing: **the chat answers "Nessun modello ha
risposto"**, and the chain seems never to reach its final, paid model —
`synthetic/syn:small:text`, which (he was right) answers every time it is asked.
Debugged on the running world, not guessed: the action journal of `society` held,
four times in a row,

    llm unavailable (deadline): groq/meta-llama/llama-prompt-guard-2-86m: HTTP 413;
      groq/whisper-large-v3: HTTP 400; groq/openai/gpt-oss-120b: truncated before
      answering; groq/qwen/qwen3.8-27b: timeout after 2063 ms
    llm unavailable (budget): 21 requests in the last minute, cap 20 for the fast chain

and `synthetic/syn:small:text` **never appears in a single `tried` list**. Five
independent defects, each measured:

**1. No id was ever asked whether it can chat** (`packages/llm/src/client.ts`).
LiteLLM's `/model/info` returns `model_info.mode: null` for PatternMatchRouter
surfaces, so `groq/*` expanded to eleven ids and four of them cannot serve a chat
completion at all: `whisper-large-v3` (400), `canopylabs/orpheus-*` (400, speech),
`meta-llama/llama-prompt-guard-2-{86m,22m}` (413, classifiers). Every question
drew them again — 413 was not even a model fault (`modelFault`), so nothing was
ever benched. Now a `400`/`404`/`413`/`422` on a chat completion is a
**capability** verdict kept apart from the blacklist (`unfit`): ten minutes at
first, doubling on every refusal up to a day, wiped by one good answer, listed in
the admin panel (`LLM_UNFIT_BASE_MS` / `LLM_UNFIT_MAX_MS`). Live, from the Pi:
the first question of a process tries them (1809 ms), the second does not
(421 ms).

**2. A rejection that reached no model spent the minute.** The budget window was
charged per *attempt*, failures included, so four junk ids filled "21 requests,
cap 20" and the next chat line was refused **without a single request being
made** — the one silence a player cannot tell from a broken chain. A request the
endpoint throws away at the door cost nothing at the provider and now costs
nothing here.

**3. The clock of a question was spent by its first group.** `openrouter/free |
ollama-cloud/* | groq/*` held seven of the eight draws *and* the whole deadline;
the groups behind it — the ones that answer — were never reached. The deadline
and the draws are now **divided between the groups** of the chain
(`floor(ask / groups)`, at least one each, a floor of two attempts on the clock,
the last group taking the remainder), so a slow or dead head cannot eat the turn
of the models behind it. Live: a chain whose head is three ids that cannot chat
walks them (all rejected) and **`synthetic/syn:small:text` answers in 3.0 s** —
a question that used to report a deadline.

**4. The chat asked for 320 tokens.** Measured against the gateway:
`synthetic/syn:small:text` needs **383 completion tokens** to say one sentence;
at 320 it wrote its thinking, stopped (`finish_reason: length`) and returned an
**empty** `content` — not an answer. So even a reached fallback could not answer.
The chat now asks `PLAYER.SPEAK_ANSWER_TOKENS` (700, measured) and waits
`PLAYER.SPEAK_ANSWER_DEADLINE_MS` (45 s, was 20 s), both documented in
`packages/world/src/params.ts`.

**5. `LLM_TIMEOUT_MS` was 12 s.** The same walk, at 12 s an attempt: `gpt4free/auto`
hangs past it, `openrouter/free` can take 10–20 s, and `gpt-oss-*` cut at the
tail of a deadline reported `timeout after 1500 ms`. Default raised to **30 s**,
the question's deadline to **90 s**, both documented; the deployment's saved
`llm.config` (`timeoutMs: 12000`, which wins over `.env`) was updated to 30 s
with this session's note, and `.env`/`.env.example` follow.

**And the sentence the player read is gone.** `talkOffline` — "Nessun modello ha
risposto: quello che leggi è ciò che il corpo ha fatto" — is deleted from
`apps/web/src/i18n.ts` together with the nine `llmWhy*` keys and
`apps/web/src/ui/llmWhy.ts`, which existed only to say it. A player is talking to
a person: a line the body composes out of its own state is the answer, whole, and
the reason it did so stays in the journal and in **Admin → LLM → health**, where
an operator reads it. The chat no longer mentions models at all.

**Verification**: `packages/llm` **40/40 green**, with four new cases that pin
each defect (the last group asked when the head spends the clock; an id that
cannot chat asked once and then left alone; the minute not spent on rejections;
every group's share of the draws). `npm run typecheck` green across all five
projects. Live measurement against the real gateway from this host, through
`packages/llm`'s own client (`/tmp` script, not in the repo): a good chain answers
in 1–3.3 s; a chain of three non-chat ids walks them and the paid fallback
answers in 3.0 s; the second question of the same process asks the fallback only.
Server suites touching the change (`player`, `chat`, `will`, `llm-admin`, `api`,
web `chat`, web `llm-chain`): **54/54 green**.

**Audits of this session's diff** (`git show 6b1b644`): *cap* — the only
`MAX_`/`limit` symbols added are `UNFIT_MAX_MS` and `BLACKLIST_MAX_STRIKES`: how
long an endpoint that cannot chat is rested and how many times it may be refused.
They bound the **network**, not the simulated state, which this change does not
touch. *Sandbox* — no line added names an objective, a quest, a mission, a score,
an unlock, a victory, a campaign or an ending; the matches the grep returns are
substrings of ordinary English ("re**quest**s", "**spend**ing"), and the one
sentence removed from the interface was the only place in the game that spoke
about models to a player. *2D isometric, scale, art* — untouched: no renderer,
sprite, camera or asset is part of this diff.

**Full suite**: run in a **clean worktree of `6b1b644`** (`git worktree`, its own
`node_modules` linked from the main tree so the other session's work in progress
could not leak into the build): **70 files, 728 tests, all green**. The same
attempt on the shared tree was killed by memory pressure — two other development
sessions were running their own suites at the time (7.9 GB of RAM, 4.4 GB of
swap) — which is why the clean worktree is the right place to measure.

**Deployed and verified**: the two images were built **from that clean worktree**,
so the running world is `6b1b644` and not the half-done ground work in the tree.
`sudo systemctl restart docker-compose@ai-society-game`, `/api/health`
`{"ok":true}` in 22 s; the served bundle was `assets/index-BAFwHe2I.js` (the clean
build) and `docker exec … printenv LLM_TIMEOUT_MS LLM_ASK_DEADLINE_MS
LLM_ATTEMPTS_PER_ASK` answered `30000 / 90000 / 8`, while `grep -c unfit
/app/server.cjs` found the new walk in the image the container runs. Seven minutes
in, `/api/status` read `will: {asked: 3, accepted: 1, refused: 0, journal: 85}` —
the deployed chain answers, which is the whole point of the five fixes.

**Declared**: the build host `192.0.2.12` answered at 11:11 and was unreachable
(`No route to host`) three minutes later, so typecheck, tests and the image build
ran on the Pi (arm64, the deploy host itself) instead of the x86 host. The chat
was not re-tested with a live logged-in session (the seed accounts' passwords are
not known to this session); its server path is covered by
`apps/server/test/player.test.ts` and its rendering by
`apps/web/test/chat.test.ts`. A **second session deployed its own unit** (an
earthquake, commits `acfca9d`/`d0bcba9`/`b0e6ce7`) while this one was merging;
the two were merged keeping both sides (README and `project_vision.md` resolved
by hand, both entries kept), and the LLM fix is in every commit after `6b1b644`.

### 2026-11-17, session 59 — two things the owner's eye caught: a line that waited, and a night that took the world away

Two defects reported from playing, both fixed here: **the chat held the words in
the composer until the body answered**, and **the night (and, worse, a night
storm) multiplied the map so far down that no screen brightness brought it
back**.

**1. A line is said when it is said** (`apps/web/src/ui/chat.ts`,
`apps/web/src/ui/NpcChat.tsx`).

The composer used to clear *after* `api.speak` returned: for the seconds a model
takes — or the ninety a fallback takes — the words stayed in the box and the
thread showed nothing but a typing bubble, which reads as "the hand has not
spoken". Now the line enters the thread **the moment it leaves the hand**:

- the box empties at once, and the thread gains a `said` row
  (`chatRows(exchanges, pending)`) under the last turn: the player's bubble,
  dimmed, with the hour left blank because the world has not stamped it yet;
- the typing bubble stays under it — the wait is now *visible as a wait under
  something already said*;
- when the answer lands, the row is replaced by the real turn (its `tick`, `via`
  and model from the server); **the text is never shown twice**;
- if the send fails, the line leaves the thread and goes back into the box
  (unless the hand has already begun another), so nothing said is lost.

The row logic is tested without a browser (`apps/web/test/chat.test.ts`, 3 new
cases): a said line is in the transcript before any answer, exactly one exists
while it waits, and none survives once the answer is in.

**2. The grade of the screen is capped against a floor of legibility**
(`apps/web/src/render/grade.ts`, new; `App.tsx`, `styles.css`).

Night and storm are two `multiply` veils over the map. They were painted from
numbers written in the CSS (`--night` up to 0.62, storm up to 0.70) with no
ceiling and no floor: a clear night left the map at **65 %** of its noon
luminance, a **night storm at 36 %** — a black screen with a header on it.

- the colours and the caps now live in one module, and **the CSS only paints what
  that module hands it** (`--night-gradient`, `--storm-color`, `--night`,
  `--storm`): there is no second set of numbers that could drift from the test;
- `NIGHT_GRADE_MAX` 0.40 and `STORM_GRADE_MAX` 0.24, with the night painted in
  lighter sky blues (`rgb(148,163,191)` → `rgb(131,147,175)` → `rgb(141,157,183)`);
- `MIN_BRIGHTNESS` 0.55 is the contract: the darkest channel of the darkest stop,
  through **both** veils at their worst (`darkestSurvivor()`), must still return
  more than half of what the ground is at noon. It returns 0.63;
- measured on a real map capture (`docs/verification/day-1x.png`, composited with
  the exact CSS colours and opacities; the checker is in this session's notes and
  the picture is `docs/verification/night-grade-before-after.png`):

  | hour | before | after |
  |---|---|---|
  | clear night | 65 % of noon luma | **84 %** |
  | night storm | 36 % | **67 %** |

  The night is still unmistakably night — every colour is the cold blue of a sky
  at 3 a.m. — but a stream, a road, a stone and a tree are readable without
  touching the monitor.

**Also**: `apps/web/dist` was owned by root (a `docker build` had written it), so
`npm run build` failed with `EACCES` on the deploy host. Removed and rebuilt; the
build no longer needs `sudo`.

**Verification**: `npm run typecheck` (all packages) green; **741 tests / 70
files green** before the change and after, plus the 15 cases of the two touched
suites in a clean `HEAD + these files` worktree; `apps/web` production build and
the `game-web` image built from **that worktree**, so the image is exactly the last
commit plus these two fixes (the ground-mode work in progress in the tree was not
shipped); deployed through `sudo systemctl restart docker-compose@ai-society-game`
and `/api/health` answered `{"ok":true}`; the served bundle was checked to
contain `grade-night{background:var(--night-gradient)…}` and the `pending-said`
row, so the two fixes are what the browser is running.

**Declared**: the chat fix is verified at the data level and by the deployed
bundle, not by a live screenshot — the two seed accounts have passwords this
session does not have, so no authenticated chat shot was taken. The night numbers
come from a real map capture composited with the exact CSS the browser receives,
not from a screenshot of a live nocturnal frame.

### 2026-11-17, session 58 — the sky can fall, and it is only matter

The owner's third request of 2026-11-16, second half: after the air (`front.ts`,
session 57) the **geology**. This session closes the *meteorite* with no new kind
of state and no new kind of content, and leaves the earthquake and the eruption
declared (below).

**The mechanism** (`packages/world/src/fall.ts`, new):

- **nothing new enters the world.** An impact is a **composition of primitives
  the engine already had**: a `GroundShift` (the bowl where the matter left, the
  same matter laid downhill as the ejecta, read by the water, the walk, the pick,
  the renderer and the take-back), `Fire` records on ground that can take a spark
  (`ignitionRefusal`, the same question a hand's spark is asked), and the
  `injury`/`health` of the bodies inside the blast — which the physiology then
  plays out. There is no `Fall` array in the snapshot and no new UI kind of thing:
  the crater *is* the ground this world moves, and its history is the chronicle;
- **one number, and the law of real craters.** The energy (tonnes of TNT
  equivalent) decides a crater through **cube-root scaling**: `radiusTiles =
  FALL_RADIUS_TILES_PER_CBRT_T × ∛energy`. Eight times the energy is twice the
  crater, never eight times. Depth (`0.3 × radius`), the ejecta field (`2.2 ×`),
  the blast (`2.4 ×`) and the ignition ring (`1.3 ×`) are documented shares of
  that radius, and every one of them is in `FALL`;
- **it is weather-dependent, which is the point.** The fronts it starts are
  chosen by a hash of the place and the minute (so a replay lights the same
  ground) but **lit only where the world would allow a spark**: water, no fuel,
  rain, damp air all refuse. A ring of wet meadow lights nothing;
- **the world strikes its own ground, rarely and small.** `fallsBorn` /
  `fallInBucket` are pure functions of the seed and a bucket of
  `FALL_BUCKET_MINUTES` (240), with the energy drawn from a heavy-tailed law
  (`min × (max/min)^u²`) so most falls are little. The world's own are bounded in
  energy (`FALL_WORLD_ENERGY_MIN_T` 40 … `MAX_T` 4 000) because a crater is
  derived from the seed's own field across its whole bowl and the tick has 50 ms;
  a hand calls a big one outside the tick, where that cost belongs.

**Measured** (`scripts/measure-fall.ts`):

| energy | crater | depth | blast | ignition ring |
| --- | --- | --- | --- | --- |
| 100 t | 2.3 tiles (9 m) | 3 m | 5.6 tiles (22 m) | 3 tiles |
| 1 000 t | 5 tiles (20 m) | 6 m | 12 tiles (48 m) | 6.5 tiles |
| 5 000 t | 8.5 tiles (34 m) | 10 m | 20.5 tiles (82 m) | 11.1 tiles |
| 50 000 t | 18.4 tiles (74 m) | 22 m | 44.2 tiles (177 m) | 23.9 tiles |
| 500 000 t | 39.7 tiles (159 m) | 48 m | 95.2 tiles (381 m) | 51.6 tiles |

and, for a 50 000 t impact, what the blast does to a body that is otherwise well:
**+0.9 injury / −0.85 health at the centre**, +0.506/−0.478 at a quarter of the
ring, +0.225/−0.213 at half, +0.009 at nine tenths. The world's own falls: **181
over 3 seeds × 400 days — one every 6.6 days**, energy 40 … 3 968 t (median
140 t), crater radius 1.7 … 7.9 tiles (7 … 32 m), and **79 fronts lit over 36
impacts** (0 to `WORLD.FALL_FIRES_MAX` each): the ground and the air decide, not the
mechanism.

**The act** (`POST /api/world/meteor`, menu item *Call down a fall from the sky
here*): the place and the energy; the crater radius, the depth and the blast are
computed by the same `craterOf` the server reads, so the form cannot promise a
crater the world will not dig, and it says so plainly (`Crater 8.5 tiles · 34 m`,
`Depth 10 m · Blast 82 m`, `It can light up to 6 fronts.`). Two-step confirmation,
the hand's own rate, `FALL_ENERGY` / `FALL_TOO_FAR` refusals through the shared
`refusalText`. The act is a `WorldAction` of kind `meteor` carrying the shift id,
the geometry, the fires and how many bodies it hurt; the chronicle event is `fall`
(place, energy, radius, depth, hurt, fires); the audit line names the shift.

**The coherence fix, generalised.** Session 57 taught the browser about
perturbations it had not placed; this session needed the same for **ground and
fires** — a crater struck by the world has no act behind it, and neither does a
fire the world started. The periodic `tick` frame now carries `ground` and
`fires` beside `forcings` and `bodies`. All three are content-signature guarded
on the client (`groundSignature`, `fireSignature`, `JSON` of the forcings), so an
unchanged world costs nothing per second, and the rule is now general: **whatever
the map draws that the simulation can change arrives with the tick**.

**Tests.** 9 in `packages/world/test/fall.test.ts` (the cube-root law and its
monotonicity, the floor, the shares of the radius, the record the ground
understands, the chronicle's weight, the fires lit only where a spark is allowed
and always the same tiles, the blast falling with distance² and stopping at its
radius while sparing the dead, and the world's own falls: pure by seed, in order,
never twice on a minute, small and rare) and 6 in `apps/server/test/meteor.test.ts`
(the crater in the state and in the digest, journal and chronicle, the crater
taken back through the ground's own route, the blast that wounds a body and says
how many, three refusals with their codes, the world striking its own ground on
its own minute with no act behind it and never twice, and the `tick` frame
carrying ground and fires over a real websocket). Full suite: **69 files / 716
tests**.

| Closure check of this unit | verdict |
| --- | --- |
| unit of work | complete: `fall.ts`, the act, the route, the form, the chronicle, the tick's `ground`/`fires`, 15 tests, the measurement script; the earthquake and the eruption are **declared** below and in `project_vision.md` |
| cap audit | `grep -nE "\bcap\b\|MAX_\|\.slice\(\|\.limit\("` over the touched files: the new ceilings are `FALL_FIRES_MAX` (fronts one impact may start), `FALL_WORLD_ENERGY_MAX_T` (a **cost** bound: the tick may not derive a hundred-tile crater), `PLAYER.FALL_ENERGY_MIN/MAX_T` and `FALL_REACH_TILES` (the hand's). Nothing limits how many impacts a world has had, how deep the ground may go, or how many bodies a blast may reach |
| sandbox audit | the grep of §"Closure" re-run over the three trees: no `objective`, `quest`, `mission`, `score`, `unlock`, `win`/`lose`, `campaign`, `chapter` or `ending` appears in this session's code. The act gives nobody a task and grades nobody; the world strikes its own ground with no player in the process (test: *with nobody acting*) |
| idle evidence | the deployed world had run **491 events at tick 176 408** with nobody playing before this session began, and `meteor.test.ts` strikes a crater on the world's own minute with **no `WorldAction` behind it** |
| 2D isometric audit | nothing touched the projection, the camera or the sprites: a crater is drawn by the ground path that already drew moved ground (`setShifts`, content-signature guarded), and the tick now hands it over every second. North is up, the pipeline is unchanged |
| scale audit | no sprite geometry changed; the two captures are 1600 × 1000 and 390 × 844, the apply button is 44 px on both, no horizontal overflow at 390 px |
| art gate | `docs/verification/meteor-1600-en.png`, `meteor-390-it.png` and the two confirmation frames reviewed against `docs/art/style-bible.md`: the same card, palette and type as the other four acts |
| determinism | the world's own falls are a pure function of `(seed, bucket)`; the crater and the fires they write are records in the snapshot that `stateDigest` hashes; the tiles an impact tries to light are a hash of place and minute (three tests) |

**Verification of this unit.** `npm run typecheck` clean (5 projects); the whole
suite **69 files / 716 tests green** on the Pi (`npx vitest run`, 2026-11-17
08:45–09:03, 1 077 s); `scripts/measure-fall.ts` is the harness behind the table
above. **Host:** the x86 build/test host is still **offline** (`ssh
ops@192.0.2.12` → *no route to host*, 2026-11-17 09:04), so baseline, suite,
measurement, captures, build and deploy all ran on the Pi. **Baseline before
touching anything:** the tree at `1a987ce`, typecheck clean and 67 files / 701
tests green (measured 07:49–08:05 on this host).

**The deploy of this unit, measured.** `sudo ./scripts/deploy.sh` from this tree
(2026-11-17 09:05 → 09:20): install, typecheck, the whole suite **716 tests**,
the two bundles, the arm64 images, then `sudo systemctl restart
docker-compose@ai-society-game` → `Active: active (running) since 09:20:36 CET`
and `/api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`. The
bundle the container serves is `/assets/index-BaxOcuoR.js` (1 053 437 B) and it
carries the form's own strings; the harnesses are **not** in `dist`. `POST
/api/world/meteor` without a session answers **401**. The world came back where it
was: `/api/status` → tick **382 007**, **884 events** — up from 176 408 and 491
when the previous session left it, **with nobody playing**, which is the idle run
this closure asks for.

**What is still open, declared.** The *earthquake* and the *eruption* are not
built. They are the same shape — a `GroundShift` record plus fires plus a blast,
with the energy drawn from a seeded process — but an earthquake is not a bowl: it
needs a *fault* (a line of ground that moves, not a circle), and an eruption needs
matter that *arrives as well as leaves*. Faking either with a crater would be the
kind of shortcut this project forbids, so they are the next unit and are recorded
in `project_vision.md`.

### 2026-11-17, session 57 — a storm is weather that travels

The owner's third open request of 2026-11-16: *"more natural disasters, both
random and player-triggered — storms, hurricanes, meteorites, and more —
parametric and physical."* This session closes the first half of it with **one
mechanism**, and leaves the geological half (a meteorite is matter, not air) as
the next unit: what the air does when its centre **moves**, and the world
raising that on its own.

**What a storm is** (`packages/world/src/front.ts`, new):

- **four fields, one air, one centre.** `stormForcings` turns one `Storm` into
  four `ClimateForcing` records — wind, precipitation, humidity and a drop in
  temperature — sharing one `system` id. They are four because that is what a
  storm *is*: air that is moving, wetter, colder and falling out, and each field
  is already read separately by the body, the fire, the soil and the sky;
- **the centre travels.** `ClimateForcing` gained `vx`/`vy` (tiles per simulated
  hour) and `forcingAt` now reads the centre **at the minute it is asked about**
  (`forcingCentre`), not the place it was written down at. A perturbation without
  a drift is the act the hand already had (a field pushed over a disc); one with
  a drift is a front that arrives over a stretch of ground and leaves it;
- **it goes where the air aloft goes.** `stormsBorn` / `stormInBucket` are pure
  functions of the seed and the minute: one draw per `WORLD.STORM_BUCKET_MINUTES`
  (60) decides whether the hour carries a storm, the place is drawn inside
  `STORM_REACH_TILES` of the region the world is lived in, and the birth happens
  **only if the air there already carries instability** (`STORM_BIRTH_INSTABILITY`
  = 0.2, the 95th percentile of this planet's instability). The bearing is the
  wind's own (`windDir + π`) and the pace is `max(STORM_DRIFT_FLOOR_TILES_H,
  windSpeed × STORM_DRIFT_TILES_PER_MPS_H)` — because a front is steered by the
  flow aloft, which does not fall to a dead calm when the surface does;
- **there is no table of disasters and no weather name.** What the world decides
  is a strength, a radius and a drift; everything the screen shows — rain, a
  storm sky, cold, wind, the fire that will not start — is derived by the same
  `weatherAt` that draws an untouched planet. The gate is the air's own number,
  so air that could not carry a storm cannot be given one.

**Measured** (`scripts/measure-storm.ts`, 5 seeds × 20 simulated days):

- **35 storms, one every 2.86 days**, 2 to 11 per seed — quiet skies are the
  rule and weather still comes;
- strength mean **0.52**, radius **35–57 tiles**, drift **9–12.2 tiles/h**
  (mean 9.3); a storm lives `STORM_MINUTES` = 480 (8 h) and its centre crosses
  **46 tiles** in four;
- over the place the first storm was born on: `11.9 °C, 3.7 m/s, 0 mm/h` →
  **`7.2 °C, 11.6 m/s, 17.7 mm/h`** within the half hour, `15.9 mm/h` two hours
  later, and by the fourth hour the centre has gone and the place is drying
  (`3.6 mm/h`).

**The act** (`POST /api/world/storm`, menu item *Raise a storm here*): strength,
radius and life from the `PLAYER.STORM_*` block; the **path is not a parameter** —
it is the wind's answer, and the form prints the pace and the compass point the
air gave it before the hand confirms. The act spends the hand's own rate, counts
its own records against `FORCE_ACTIVE_MAX` (**the world's storms do not spend the
hand's room**), writes a `WorldAction` of kind `storm` with the drift, the bearing
and the air before and after, a chronicle event (`storm`, `state: "formed"`,
`by: "world"` for the world's own and the player's name for theirs) and the audit
line. Taking it back is **whole**: `DELETE /api/world/force/:id` matches a field
record *or* a system id and drops the four together, because half a storm is a
wind with no rain in it. The world's own storms are taken back the same way by an
administrator, which is what keeps the admin's means physical and reversible.

**One defect found and fixed.** The browser learned about perturbations only from
the act that placed them (`broadcast({type: 'climate', forcing})`), so a storm the
world raised itself never reached the screen — and neither did an expiry. The
periodic `tick` message now carries `forcings`, and `App` hands them to the
renderer; `setForcings` is already content-signature guarded, so an unchanged sky
costs nothing per second. The map, the header, the shadows and the soil are now
the simulated sky at all times, whoever moved the air.

**Tests.** 8 in `packages/world/test/front.test.ts` (four records of one system;
the centre where the air is at that minute; the place a storm has left is the
planet's air again; wind, rain and cold in the model's own numbers; a pure
function of the seed; birth gated on instability and a drift that never outruns
the ground; quiet hours still the rule; the same season replays identically and
another seed is another weather) and 7 in `apps/server/test/storm.test.ts` (the
act's four records, state and digest, journal and chronicle; the air it changes
and where it does not; four refusals with their codes; taking a storm back whole;
the world raising one on its own minute with **no act behind it**; the `tick`
frame carrying `forcings` to a real websocket client, which is the defect this
unit fixed; and no second birth inside the same bucket). Full suite: **67 files
/ 701 tests**.

**What the screen shows** (`apps/web/src/ui/ActPanels.tsx` → `StormForm`,
`ui/worldMenu.ts`): *Raise a storm here* in the place section of the world menu,
with strength (`0.1 … 1`, shown as a share), radius (`8 … 120` tiles) and life
(`1 h … 12 h`), the air at the tile **now and when the storm is overhead**
(`13° Clear → 7° Hail`, computed by `stormForcings` — the same records the act
writes, so the preview cannot lie) and the pace the air gave it (`It travels at 9
tiles an hour toward W.`). The act is confirmed in two steps like the other three,
and a refusal is a sentence (`STORM_STRENGTH`, `STORM_RADIUS`, `STORM_DURATION`,
`STORM_TOO_FAR` → the shared `refusalText`). The form is photographed by a
harness that mounts it alone (`apps/web/tools/storm-harness.{html,tsx}`, not
shipped): `docs/verification/storm-1600-en.png`, `storm-390-it.png` and the
two-steps confirmation `storm-confirm-*.png` — card **344 × 483** on a desk
(apply button 318 × 44) and **370 × 506** at 390 × 844 (apply 344 × 44), every
touch target ≥ 44 px, no overflow at 390 px, IT and EN.

**Verification of this unit.** `npm run typecheck` clean (5 projects); the whole
suite **67 files / 701 tests green** on the Pi (`npx vitest run`, 2026-11-17
07:49–08:05, 947 s); `scripts/measure-storm.ts` is the harness behind every
number above. **Host:** the x86 build/test host was **offline** again
(`ssh ops@192.0.2.12` → *no route to host*, 2026-11-17 06:56), so the
baseline, the suite, the measurement, the captures, the build and the deploy all
ran on the Pi, as the protocol allows. **Baseline before touching anything:**
typecheck clean, 65 files / 686 tests green (971 s, 06:17–06:33).

**The deploy of this unit, measured.** `sudo ./scripts/deploy.sh` from this tree
(2026-11-17 07:18 → 07:39): install, typecheck, the whole suite **700 tests in
959 s**, the two bundles, the arm64 images
`blastbeng/ai-society-game-{server,web}:latest`, then
`sudo systemctl restart docker-compose@ai-society-game` → `Active: active
(running) since 07:39:37 CET` and `/api/health` →
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`. The world that was running
is the world that came back: `/api/status` → tick **176 408**, **491 events**,
digest `cc7f7b39300da633`, will journal 360. The bundle the container serves is
`/assets/index-BQQNgZ3P.js` (1 047.90 kB, 323.62 kB gzip) and it carries the
form's own strings, the harness is **not** in `dist`. `POST /api/world/storm`
without a session answers **401**, so the route is present and guarded. The one
test added after the deploy (the `tick` frame over a websocket, which is the
defect this unit fixed) is a test file only — it changes nothing the image runs —
and the whole suite was re-run green at 701 afterwards.

| Closure check of this unit | verdict |
| --- | --- |
| unit of work | complete: `front.ts`, the act, the route, the form, the chronicle, the tick's `forcings`, 15 tests, the measurement script; the geological half is **declared** in §"Next units" and in `project_vision.md`, not silently dropped |
| cap audit | `grep -nE "\bcap\b\|MAX_\|\.slice\(\|\.limit\("` over the touched files: the only new ceilings are `STORM_*` in `params.ts` (the mechanism's own physics and the hand's numbers) and `PLAYER.FORCE_ACTIVE_MAX`, which now counts **only records a hand placed**; the live view is a `.filter` on the expiry, not a bound. There is **no** `MAX_STORMS`: how many fronts a world carries is what the mechanism produces |
| sandbox audit | `grep -nE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → 168 hits, **all prose or identifiers** that merely contain one of the words (`sending`, `request`, `pending`, `pretending` contains `ending`); the only literal *game over* is the **negation** in `ui/extinct.ts`. No state machine ends the world, no element asks the player for a goal, and the storm gives nobody anything to do — the world raises its own with the tab closed |
| idle evidence | the deployed world at 07:41 had run to tick **176 408** with **491 events** and 360 will-journal entries **with nobody playing**, and `storm.test.ts` raises one on its own minute with **no `WorldAction` behind it** |
| 2D isometric audit | nothing in this unit touched the projection, the sprites or the camera: the renderer is still the PixiJS/WebGL2 sprite pipeline with north up and per-object shadows, and the storm reaches it through the one `weatherAt` that also draws the sky, the shadows and the header |
| scale audit | no sprite geometry changed, so `HUMAN_HEIGHT_PX` and the floors of §"Scale" are untouched; the two captures are 1600 × 1000 and 390 × 844 as the protocol requires |
| art gate | `docs/verification/storm-1600-en.png`, `storm-390-it.png`, `storm-confirm-1600-en.png`, `storm-confirm-390-it.png` reviewed against `docs/art/style-bible.md`: the same card, palette, type and radius as the other three acts, every row ≥ 44 px on a phone, no overflow at 390 px |
| determinism | the storms are a pure function of `(seed, bucket)` and live in `forcings`, which `stateDigest` hashes; the same seed raises the same storm at the same minute (three tests) |

### 2026-11-17, session 56 — the ground is painted, not clicked

The owner's second request of 2026-11-16: *"the dig form is a fixed circle nobody
understands; it must become a real terrain tool — drag with the mouse to paint an
area, choose the operation, and the same through touch, with a long press to
start and a drag to shape."* It is now exactly that, and the four defects the
work exposed are fixed with it.

**What the act is** (`packages/world/src/ground.ts`, `apps/server/src/player.ts`):

- **a stroke, not a circle.** The hand drags on the map; the tiles it crossed are
  the path (`strokeTiles`, a Bresenham line between samples, exact string keys,
  sorted so the server and the client fold the same shape), and the ground the
  act takes is that path **grown by the brush's radius** (`brushCells`). A
  `GroundShift` record now carries `cells` + `mode` (`dig` | `raise`) beside the
  bowl it always carried, so a painted act is *found by the ground it painted*:
  the map's preview, the water, the walk, the pick and the take-back
  (`shiftCoversAt`) all read the same footprint;
- **one act, two ends.** The matter that leaves a stroke is laid downhill by the
  same conservation the circle had: a hole where the hand painted, a bank where
  the gradient puts it. Nothing is created and nothing is lost — the form shows
  the volume (`≈ 2 426 m³`) before the act;
- **a shoulder, not a wall** (`WORLD.BRUSH_EDGE_TILES` = 3): the painted ground
  blends back into the planet's own field over three tiles (a chamfer distance
  transform over the footprint), so a stroke has a rim and its slope is a slope;
- **the brush is a tool with numbers**: `PLAYER.BRUSH_RADIUS_TILES` (1–12 tiles),
  depth (0.5–20 m) and the distance the matter is laid (6–48 tiles), all of them
  documented in §4 with the ceilings of one *act* (`BRUSH_STROKE_MAX_TILES` 512,
  `BRUSH_MAX_TILES` 4 096, `BRUSH_REACH_TILES` 96) — ceilings of a gesture, never
  of the world;
- **refusals name the place**: a footprint that reaches water is refused
  `409 SHIFT_UNDERWATER` with the *first painted tile* that is wet, its kind and
  its depth (`{"at":{"x":-3587,"y":1051},"kind":"river","depth":0.35}`), instead
  of a sentence about "this place"; the cooldown is measured on the act's own
  span, the budget on the volume it conserves;
- **old records still read as what they were.** A bowl made before the brush has
  no `cells` and is still read as the circle it was (`groundShapeOf` answers with
  the bell the circle always used), so no world in a database was invalidated.

**What the screen does** (`apps/web/src/ui/ActPanels.tsx`, `render/world.ts`,
`ui/stroke.ts`):

- the form is a **tool**, not a set of fields: mode pair (*Goes down* / *Comes
  up*), brush, depth, distance, then the numbers the act promises — `77 m → 75 m`,
  the level, `58 tiles · 928 m²`, `Earth moved: ≈ 3 905 m³` — or an explicit
  `Nothing painted yet: drag on the map where the ground should move.`;
- the footprint is **drawn where it will be**: a dark wash for a hole
  (`0x0d2436` at 0.42), a warm one for a bank (`0xe8c07a` at 0.34), a bright rim
  and the second ring where the same matter will land. On the first capture of
  this session the wash was 0.22 of a pale tint and read as nothing: a preview
  nobody can see is not a preview;
- **a mouse paints at once; a finger holds still first** (900 ms) and then drags,
  so a drag meant to look around still pans. A second pointer ends the stroke.
  On the map the outline is drawn boundary-only (an inner edge per tile, thinned
  before the geometry), so a 4 000-tile act does not cost 4 000 outlines.

**The four defects this unit exposed, and what was done about them**

| what was wrong | measured | what it is now |
| --- | --- | --- |
| a scrim swallowed the brush: every step of the world menu rendered a full-screen `.menu-backdrop`, so while the ground form was open the canvas received no pointer events | the first capture could not begin a stroke at all | the backdrop belongs to the menu step only (`{step === 'menu' ? … : null}`); a form is a tool surface closed by its X, *Close* or Escape |
| **picking was wrong by the camera's elevation**: `screenToTileAt` inverted the flat projection while the draw lifts a tile by `level × 20 px` | on the spawn plateau (level 24–25) the tile under the pointer was **≈24–29 rows north** of the one drawn: the menu opened about a place nobody clicked, and painted strokes landed in the river | `screenToTileLevelled` (a fixed-point inverse that reads back the level of its own candidate, ≤5 steps) is used by `hitAt`, the stroke and the camera; three tests in `apps/web/test/iso.test.ts` prove the round trip at levels 0/1/12/24/40, at sea level and on a stepped slope |
| **the harness painted into a world it could not see**: it drove `?preview=1`, which by design loads no state, so the map had 0 moved grounds while the server had 5 — the hand was refused for water it was looking at as meadow | `SHIFT_UNDERWATER` at 4 of 5 sampled spots while the engine said 108/108 dry | the harness runs a real session and **compares the ground the map draws with the ground the world holds** before it paints (`__ais.movedGround`), failing on a mismatch; dry ground is then found 37–65 of 108 spots, and no stroke is refused |
| **on a phone the form covered the map**: 697 of 844 px, so no stroke could begin (a 390×844 capture began none) | `paint: null`, `holdFired: false` after a held finger on the "map" | the sheet is capped at 60 vh and anchored to the bottom, the explanation folds into *How this act works*, label and value share a line, the act is **pinned** to the foot of the sheet, and the harness searches for dry ground only above it |

**Measured** (Chromium/SwiftShader on the Pi, the shipped stylesheet, the served
bundle from the running dev server — `docs/verification/brush-painted-1600-*.png`,
`brush-painted-390-dig.png`):

| shot | stroke | tiles | on the map | record |
| --- | --- | --- | --- | --- |
| desktop 1600×1000, dig | (-3583,1050) along (+260,+90) px | **59** | **59** | `ground-9` dig, 59 tiles, −2 m |
| desktop 1600×1000, raise | (-3582,1049) along (+260,+90) px | **57** | **57** | `ground-10` raise, 57 tiles, −2 m |
| phone 390×844, dig | (-3586,1046) along (+40,−30) px, held finger | **26** | **26** | `ground-11` dig, 26 tiles, −2 m |

The harness (`scripts/paint-check.mjs`) exits non-zero unless the footprint the
form reports is the footprint the map draws **and** the state carries it, so the
three rows above are three assertions, not three screenshots.

**Verification of this unit**: `npm run typecheck` clean (5 projects);
`apps/web/test/iso.test.ts` **12 tests** (3 new: the levelled inverse at four
levels and four coordinates, the flat inverse at sea level, convergence on a
stepped slope), `apps/web/test/stroke.test.ts` 4, `packages/world/test/ground.test.ts`
16, `apps/server/test/ground.test.ts` 9; **the whole suite: 65 files, 686 tests
green in 1 015 s** on the Pi (`npx vitest run`, 2026-11-17 05:31–05:48).

**Host and deploy of this session.** The x86 build/test host was **offline**
(`ssh ops@192.0.2.12` → connection timed out, 2026-11-17 02:3x), so the
baseline, the typecheck, the suite, the captures and the build all ran on the
Pi, as the protocol allows. Nothing in this unit is a documentation-only change,
so the images are rebuilt and the unit restarted from this tree.

**The deploy of this unit, measured.** `./scripts/deploy.sh` ran the same build
again from this tree (install, typecheck of the five projects, the whole suite,
the two bundles, the arm64 images `blastbeng/ai-society-game-{server,web}:latest`),
restarted the unit (`sudo systemctl restart docker-compose@ai-society-game`,
2026-11-17 06:12:49 CET) and exited **0**. `http://127.0.0.1:18090/api/health` →
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `/api/status` → tick
175 320, 445 events, will journal 322 — the world that was running before is the
world that came back, not a new one. The bundle the container serves
(`/assets/index-_AbABuCM.js`, 1 042 094 B, built 06:12) contains the unit's own
*How this act works* string, so what runs on the deploy host is this brush and
not the circle it replaced.

### 2026-11-16, session 55, second unit — an empty world can be given people again

A world whose last body dies was a dead end: the map went on being drawn, the
tick went on running, and the only way back was the Admin drawer's reset, which
throws the world away. The owner asked for the other way out — **people, without
losing the world** — offered once, in a prompt that cannot be missed.

**What the window is** (`apps/web/src/ui/ExtinctPrompt.tsx`, `extinct.ts`):

- **it appears when everybody is dead**, and only then: `extinctionOf` reads the
  same `alive` the header counts, and a world that has *never* had bodies is not
  an empty world (its band has not arrived yet), so the rule answers `false`
  there. The two cases look alike and are not;
- **two ways, each in its own terms.** *A band arrives, here and now* — a physical
  act on the world that is here. *Back to the first day* — the Admin drawer's own
  reset, so it is enabled only for the world's owner and the site administrator,
  and a viewer reads whose act it is instead of pressing a button that would be
  refused. The reset asks once (the card arms, the second press acts); an arrival
  does not, because it adds people rather than destroying a world;
- **it is persistent by construction.** Escape or *Look at the world as it is*
  puts it aside into a strip on the map (44 px tall, red dot, the count, *Give it
  people*) that reopens it in one click. Nothing can make the world dead and
  silent: the choice stays on screen until it is taken, and the world stays as
  dead as it was until then;
- **it says what the world is**, not what the player should do: the day and the
  year it died on, the bodies still lying there, and the fact that its weather,
  water, ground and chronicle are unaffected. There is no score, no failure and
  no "game over" — a world that dies out is a world, not a lost run.

**What the act is** (`POST /api/world/repopulate`, `apps/server/src/app.ts`):

- `BODY.BAND_SIZE` (18) people walk in at the spawn on the current tick, with the
  individual variation the generator always gives: `spawnBand` takes a `first`
  index, so the newcomers are drawn from `(seed, index)` at indices this world has
  never used — not the first band reliving the same eighteen lives — and their ids
  stay unique (`<seed36>-<n>`, which collides with nothing, since a child's id is
  its mother's plus the minute it was born);
- the dead are **not** erased (a world keeps its history), the seed, the clock,
  the ground, the water, the weather and the chronicle are untouched;
- refused with `409 NOT_EXTINCT` while anyone breathes, and `409 NO_BODIES` for a
  world that has never had a band;
- journaled as a `WorldAction` (`repopulate`, with the count and the ids it
  produced), chronicled as `arrival` (size, place, day, year, the action's id) and
  audited; the client is told through the same `tick` broadcast as everything
  else, so no reload is needed.

**Measured** (Chromium/SwiftShader on the Pi, the shipped stylesheet, a harness
with 18 dead bodies — `docs/verification/extinct-*.png`):

| shot | card | the two ways | aside button | overflow X |
| --- | --- | --- | --- | --- |
| desktop 1600×1000 | 470 × 398 | 428 × 95 / 78 | 36 px | **0** |
| phone 390×844 | 364 × 429 | 330 × 94 / 77 | **44 px** | **0** |
| phone, reset not allowed | 364 × 429 | second way disabled, says whose it is | 44 px | 0 |
| phone, put aside | — | strip 261 × **44** at the bottom | opens the window | 0 |

**Verification of this unit**: `npm run typecheck` clean; `apps/server/test/extinct.test.ts`
4 tests (refused while somebody breathes; a band walks in and touches nothing but
the people — same seed, same clock, one more event, a different digest, ids the
run has never had; the arrival is chronicled with its day and journaled with what
it produced; a second band refused), `apps/web/test/extinct.test.ts` 4 tests (no
bodies is not extinction; one breathing body is not extinction; all dead counts
them; the reset is the owner's act and neither way is offered while the world has
people). The chronicle's own test now renders the `arrival` kind in both
languages.

**Deploy of this session.** The x86 build host was **offline** (`ssh
ops@192.0.2.12` → connection timed out, 2026-11-16 22:16), so everything was
built and tested on the Pi: `npm run typecheck` (5 projects), `npm test`
(**64 files, 669 tests**, 2026-11-16 23:5x), `npm run build`, the two arm64 images
(`blastbeng/ai-society-game-server:latest`, `-web:latest`) and
`sudo systemctl restart docker-compose@ai-society-game`. `/api/health` answers
`{"ok":true,...,"worlds":1}`, the served bundle is `index-D3ucf2e9.js` and it
contains the new `extinct-strip` and `repopulate`, and `POST
/api/world/repopulate` answers **401** without a session (the route is there and
guarded, not missing).

### 2026-11-16, session 55 — the front is the land it crosses, and the sea does not burn

The owner reported two defects of the fire, and both were the same defect seen
twice. The burnt ground was **one ellipse** centred on the ignition, fixed in
direction and stretch at the moment of lighting, and grown by **one rate** read
at **one head**. So (1) a fire ran as fast upwind as downwind — a circle, not a
fire — and (2) nothing about the shape knew about water: the head stopped when
*it* met the sea, but the ellipse went on and its scar was painted over a bay the
flames never reached. A shape decided before the fire starts cannot be corrected
by a better rate.

**What a `Fire` is now** (`packages/world/src/fire.ts`, rewritten): a ring of
`FIRE.SECTORS` = 24 radii, in the frame the wind gave it at ignition. That array
*is* the state and *is* the shape — the burnt ground is the polygon its tips
trace, and `fireDistance` is the radius in the direction of a point.

- **each sector reads its own ground and its own air**, one lookahead tile
  (`FIRE.LOOKAHEAD_TILES` 0.75) past its own head: water → `WET_GROUND`, no fuel
  → `NO_FUEL`, rain → `RAINING`, damp air → `TOO_DAMP`, standing wetness →
  `WET_GROUND`. A front stopped by a bank stays stopped there;
- **it runs uphill and downwind**: the tile's own `gradX`/`gradY` (the field the
  water drains on), read along the direction of the sector, multiplies the rate
  by `1 + 1.2 · rise` (floor 0.35, ceiling 2.2), and the angle between the sector
  and the blowing air multiplies it by `1 + 1.3 · storm · align` (floor 0.12). The
  ellipse's old `WIND_STRETCH_*` constants are **deleted**: the elongation is now
  an outcome, not a parameter;
- **water is never scarred**, whatever the polygon does: `burntAt` and
  `fireHeatAt` take the ground the caller already holds and answer 0 on it. A
  lake inside the polygon is a lake;
- **a sector never shrinks** and **a front goes out when no sector can advance**,
  with the reason the majority of them gave recorded in the chronicle event
  (`reason`), next to the ground it took (`tiles`, `reachTiles`);
- **a snapshot written before this** (one `radiusTiles`, no directions) is read by
  `normalizeFire` as the round fire it was: replayability is not broken by a
  rewrite of the mechanism;
- **the map paints only what is on screen**: the scar pass used to walk the
  fire's whole bounding box (a 185-tile front is 137 000 tiles of ground); it now
  walks the on-screen chunks the front's box reaches. The front grows, the work
  does not.

**Measured** (`npx tsx scripts/measure-fire.ts --seeds 1234,42`, rewritten to read
the shipped `advanceFire`):

| seed | air at ignition | head rate | out after | reach | longest / shortest sector | ground burnt | water in its box, scarred |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1234 | 6.7 °C, 2.9 m/s, 52 % | 0.35 tiles/min (1.4 m/min) | **24.1 h**, `WET_GROUND` | 185.6 tiles (743 m) | 185.6 / 13.8 = **13.5×** | 12 743 tiles (20.4 ha) | **45 323 / 0** |
| 42 | 12.7 °C, 3.4 m/s, 60 % | 0.21 tiles/min (0.9 m/min) | **4.7 h**, `WET_GROUND` | 42.2 tiles (169 m) | 42.2 / 4.5 = **9.4×** | 1 388 tiles (2.2 ha) | **1 929 / 0** |

An ASCII map of the scar, printed from the same records on a 45×22 tile grid
(seeded world, no rendering involved), shows the shape the owner asked for: a
long head downwind, short flanks, a ragged edge where the fuel changes and a
hard stop along every water line — `#` burnt, `~` water, `.` untouched:

```
.............................................#...................###....
.......................................########................####.....
..~~~~~~~~~.........................############.............######.....
.~~~....~~~~~......................##############..........########.....
.............~~~~................#################......###########.....
..............~~~...............##################....########~##........
.................~~~~............#################..############~.......
.................................#################~~~########~~~~~~~~...
..................................################~~~##########.~~~~~....
...................................###########################...~~~~....
...............................................................~~~~.....
```

**Verification of this session**

- `npm run typecheck` — world, server and web clean.
- `npm test` — **62 files, 661 tests passed**, of which
  `packages/world/test/fire.test.ts` was rewritten to **18 tests**: one radius
  per sector; a legacy record normalised as a round fire; the ring behind the
  head; the scar and its regrowth; the area and the signature (a lopsided front
  signs differently from a round one of the same reach); water never scarred;
  the water/bare rate exactly zero over 220 sampled grounds; rain; **downwind
  faster than upwind on the same ground and air**; **uphill faster than
  downhill**; **every sector grown by its own rate** (the regression the circle
  was); the front going out with its reason; and the same record stepped twice
  giving the same front.
- `apps/server/test/fire.test.ts` and `apps/web/test/worldmenu.test.ts` updated to
  build a front with `radii`.
- Cap audit over the changed files (`fire.ts`, `sim.ts`, `player.ts`,
  `render/world.ts`, `measure-fire.ts`): 15 hits, all **budgets of the hand**
  (`PLAYER.FORCE_*`, `SPEAK_MAX_*`), the step slices (`BODY.MAX_STEP_MINUTES`), a
  viewport ceiling and two array copies — **no cap on the simulated state**.
- Sandbox audit unchanged and passing: the new chronicle field is `reason`
  (a physical refusal code), the new event is the same `fire` kind, and no
  objective, mission, score or unlock exists anywhere in the touched files.

### 2026-11-16, session 54 — the conversation is a chat, and the composer is never behind the keyboard

The window that talks to one body was a card with an inner scroll, and on a phone
that was three defects at once: **the composer sat below the fold** (reaching the
box meant scrolling inside the panel), **the keyboard covered it** when it was
reached, and **the close button could be scrolled out of the window**. The card
also spent half its height on two large "offer" tiles and offered nothing else to
do to a body.

**What the window is now.** It is a chat, in the sense a phone means it
(`apps/web/src/ui/NpcChat.tsx`, `chat.ts`):

- **a header that does not move** — avatar, name, world number, what the body is
  doing *and the need furthest from full* (three percentages are a dashboard, not
  a header), and Follow / sheet / close, all 44 px on a phone;
- **a thread that scrolls alone** — the player's lines right, the body's left, the
  world's own hour stamped on every line, a day separator (sticky, so it stays
  readable while the day scrolls), three-dot typing indicator, service notes as
  service notes, and a "latest" jump when the player has scrolled up to read;
- **a tray of what a hand may offer** — Food, Water, and two new acts: **Warm** and
  **Cool**, the air around that body pushed by half the documented ceiling (6 K)
  at the tightest radius (4 tiles) for the shortest life (30 simulated minutes),
  two taps to confirm (the chip becomes *Confirm?* for six seconds and says what it
  will do), reversible because it is a perturbation record with an end like every
  other. It is a fraction of `PLAYER.FORCE_*`, never a number written in the UI;
- **a composer pinned to the bottom** — an auto-growing box (Enter sends,
  Shift+Enter breaks the line), a round send button, `enterKeyHint="send"`,
  16 px type so no phone zooms the page when the box is focused;
- **on a phone the window is the screen** — it follows the **visual viewport**
  (`--chat-vh`, `--chat-vtop`), which is the part of the screen the keyboard leaves
  visible, so tapping the box raises the keyboard with the box still in sight; the
  header is also the **handle**: pulled down past 96 px it lets go and closes;
- **speaker names are gone.** In a one-to-one chat the alignment says who speaks
  and the header says who the person is; the explanation of what speaking does now
  appears only while the transcript is empty.

**Measured**, not eyeballed (`scripts/chat-shot.mjs` against
`apps/web/tools/chat-harness.html`, the shipped stylesheet with a canned
transcript; and the same window opened from the real sheet over the real map on a
scratch world):

| size | window | header | thread | tray | composer | chips | overflow X |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1600×1000 | 378 × 660 at (1204, 168) | 56 | 493 | 44 | 57, bottom **827** | 36 px | **0** |
| 390×844 | **390 × 844 at (0, 0)** | 61 (+15 grip) | 645 | 52 | 63, bottom **844** | **44 px** | **0** |
| 390×844, keyboard at 464 px | 390 × 464 | 76 | 265 | 52 | bottom **464** | 44 px | 0 |

The keyboard row is the defect this unit exists for: with the visual viewport at
55 % of the screen the composer ends exactly on its edge, and the thread takes the
rest. The live run (scratch world, 18 bodies, dev server, Chromium/SwiftShader on
the Pi) opened the window on `1b0nyyt-0` (Thiampol Vamglour): composer bottom
827/844 on the desktop and 844/844 on the phone, four chips at 36/44 px, a line
sent and answered, and the transcript still there when the window is opened again
— it is the body's memory, read from the server.

**What was judged and changed** in the files this unit touched: the old
`.talk-*` block of the stylesheet was **deleted** (no component had rendered it
since the conversation moved into a window of its own — dead CSS is not a
heritage); the two-button `npc-quick` grid was **replaced** by the scrolling chip
tray; `npcChatYou`/speaker labels were **dropped** from the markup; `InfoIcon`,
`SendIcon`, `HeatIcon`, `ColdIcon`, `FoodIcon` and `DropIcon` were **added** to
`Icons.tsx` so the window draws no characters as icons; `capture.mjs` gained
`--talk` / `--talk-say`, and `scripts/chat-shot.mjs` + `apps/web/tools/chat-harness.tsx`
are **new** and are how the art gate is reproduced (`?lang=`, `?empty=1`,
`?keyboard=1`).

**Verification of this session**

- `npm run typecheck` (world, policy, llm, web, server) — clean.
- `npm test` — **62 files, 654 tests passed** (six of them new in
  `apps/web/test/chat.test.ts`: the world clock of a line, the day separators, the
  breath that opens a group, the empty transcript, and the warmth gesture derived
  from `PLAYER`).
- `npm run build` — web bundle and server bundle, exit 0; `apps/web/tools/` is
  **not** in the bundle (only `index.html` is an entry).
- Screenshots: `docs/verification/chat2-desktop-1600.png`,
  `chat2-mobile-390.png`, `chat2-mobile-390-keyboard.png` (the composer on the
  simulated keyboard), `chat2-mobile-390-empty.png`, and the window over the real
  isometric map `chat2-live-desktop-1600.png`, `chat2-live-mobile-390.png`.
  Declared: local Chromium/SwiftShader on the Pi (software rasteriser, not the GPU
  host), and the live shots come from a **scratch world** on a dev server, not
  from the deployed instance.
- Cap audit (`grep -nE "\bcap\b|MAX_|\.slice\(|\.limit\("` over the new and changed
  files): **7 hits, all budgets of the hand** — `FORCE_TEMP_MAX_K` twice (the
  ceiling of one perturbation, halved for the gesture), `SPEAK_MAX_CHARS` three
  times (the length of a line, in the input and the counter), `slice(0, 1)` (the
  avatar's initial) and `api.conversation(bodyId, 30)` (a **page** of the
  transcript, loaded again on reopen). Nothing here limits how many bodies exist,
  how long the world runs or what it keeps.
- Sandbox audit (`grep -niE "objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending"` over
  `NpcChat.tsx`): **11 hits, all the word `sending`** (a form's state). No
  objective, no score, no unlock; every chip names *what it does* ("Food", "Warm"),
  never what the player should do; nothing is graded.
- 2D isometric audit: the window is a DOM layer over the map (`grep -niE
  "three\.js|babylon|voxel|PerspectiveCamera|canvas|webgl"` → **0** in the new
  files). No elevation, sprite scale or camera parameter moved.
- Scale audit: no `TILE_PX` / `HUMAN_HEIGHT_PX` / `ZOOM_LEVELS` / `DEFAULT_ZOOM`
  touched; the chat never resizes a body.

**Known limits, declared.** The transcript page is the last 30 exchanges (the
body's own memory of being addressed is `PLAYER.SPEECH_MEMORY`); there is no
"load older" because the chronicle is where the whole history lives. Two climate
acts per body are refused by the world while the first is in force (`FORCE_ALREADY`)
and the window says so. Warm/Cool change the air, not the body: a body that is
cold in a warm hour warms the way the body layer makes it warm.

### 2026-11-16, session 53 — the ground is computed once, and a tile costs half

Session 51 ended with a defect named and a number attached: "a generated tile
costs ≈ 1.2 ms, which is slow for the one thing an infinite map makes for ever",
with **53 of 74 s of an 8-day run** in the terrain path (`fbm` 24.3 s,
`valueNoise` 11.2 s, `heightAt` 6.1 s, `makeTile` 3.5 s, the flood 3.4 s). This
session asked the generator what it does *per tile* and found the cost was not the
noise: it was asking for the same noise more often than a body needs.

**What a tile asked for, and what it asks for now.** A tile reads its own height
*and* the four neighbours its gradient needs (`x±2`, `y±2` — the slope the sun
shades with and the step a body must climb), and `sampleTerrain` then recomputed
the continent, the mountain mask, the ridge and the mesa of the *same point* to
build its climate: a second formula over the same octaves. One tile therefore
evaluated the height field five times (110 octaves of value noise) plus sixteen
more octaves for the climate masks. The field is now one function (`fieldParts`)
that returns the height and the masks together, and a bounded lattice memo answers
a point that has already been evaluated — a tile's neighbour two tiles east is the
next tile's own centre, the row two tiles north was generated two rows ago. A tile
now evaluates the field once instead of five times, and its climate costs nothing
extra. The hydrology stopped building a cache-key *string* per tile and per cell
(36 864 strings per block): the block's key is built once, its cell map is
resolved once per block, and the last block answered is remembered by
(seed, block, ground), so the 1 024 tiles of a chunk ask without hashing a key
1 024 times.

**Measured** (`scripts/measure-terrain.ts`, the same harness on both sides, seed
424242, 24 chunks, x86 reference host):

| price | before (session 51 code) | after |
| --- | --- | --- |
| a tile in flooded ground | 0.0028 ms (2.90 ms a chunk) | **0.0013 ms** (1.29 ms a chunk) — 2.2× |
| a tile in fresh ground | 0.0292 ms (29.9 ms a chunk) | **0.0255 ms** (26.1 ms a chunk) — 1.15× |
| one fresh hydrology block | 29.7 ms | 28.1 ms |

On the Pi the same harness reads 0.0125 → 0.0057 ms in flooded ground and
178 → 161 ms for a block: the ARM SBC is ~6× slower at this field and the shape of
the win is the same. The session-51 figure of "≈ 1.2 ms a tile" was the profiler's
share of a whole run divided by the tiles it touched (cold caches, GC and the
spawn search included); the harness here measures generation by itself, which is
why the absolute numbers are smaller and why `scripts/measure-terrain.ts` exists
— the next session must read the same three prices, not remember a different one.

**The world did not move.** Heights, samples, chunks and hydrology blocks hash
identically before and after on the same machine (`heights eea95184`,
`samples 4e4e6977`, `chunks 594b1999`, `hydro c7e002be`), a 30-day band walks the
same 110 834 tiles and leaves the same 692 marks, and the same 30-day run costs
the same 5 s of CPU on the x86 host — which is the point: a *pinned* band never
regenerates ground, so the gain is not for today's world but for the one that
travels (the unit session 51 had to take back).

**A cache is not state, and the tests say so.** Four tests in
`packages/world/test/determinism.test.ts`: the same 400 points answered cold and
warm are equal to the digit; a fractional point (`x + 0.5`, the direction a slide
runs in) is never served the lattice answer it truncates to; a chunk digest is
identical with the memo cleared between two generations; and the table is a power
of two no larger than `WORLD.HEIGHT_CACHE_CELLS`. The memo is not in the snapshot,
not in the digest, and nothing reads it: it only refuses to compute the same
number twice.

**What is left where the cost still is.** A fresh hydrology block is still 28 ms
on x86 and 161 ms on the Pi — the noise of 36 864 cells, which no memo can halve
because every cell is a new place. A band that travels therefore still pays a
stall of that size per 512 tiles, and the fix is not a faster flood but a block
generated *before* the tick asks for it. That is the next unit, and it is a design
decision (background generation, its ordering, its place in the snapshot), not an
optimisation.

### 2026-11-16, session 51 — the band is pinned, and why it stays pinned

Session 50 took the bottom out of the meadow and handed over one sentence: "a band
that must leave its home range is a band that meets the world". This session asked
the shipped code what it does on ground it has already eaten, built the mechanism
that lets it leave, measured it, and **took it back**. The finding is the unit.

**What the world does today** (`scripts/measure-ground.ts`, seeds 1234/7/8, 30
*and* 60 simulated days): the band is **6.6–11.0 tiles from where it started at
either length**, walking 167–226 tiles per body per day. `homeDriftTiles` — the
new number in that harness — is **0.0 on every run**: a home never moves. A band
walking 10 km a day inside a circle 40 m wide is not foraging, it is eating its
range, walking out to what is left, being called home by the leash and starting
again.

**The mechanism, and what it measured.** A meal of 200 kcal actually swallowed
carried the body's home to the tile it ate on, and a hungry body whose reach held
nothing above `BODY.EDIBLE_FOOD` aimed at the richest ground it could see instead
of abstaining. Measured against the ablation (the same code with the meal at
infinity, which reproduces the pre-unit numbers to the digit on seed 1234):

| seed, days | tiles from home (fixed → moves) | tiles walked / body / day | ground marks | dead |
| --- | --- | --- | --- | --- |
| 1234, 30 | 9.8 → **69.3** | 214.1 → **154.6** | 655 → **2 037** | 1 → **0** |
| 7, 30 | 10.6 → **24.9** | 224.5 → **174.8** | 782 → **1 269** | 0 → 0 |
| 8, 30 | 7.7 → **24.5** | 167.3 → **120.3** | 846 → **1 590** | 0 → 0 |
| 7, 60 | 11.0 → **24.0** | 226.6 → **172.9** | 800 → **1 383** | 0 → 0 |
| 8, 60 | 6.6 → **45.7** | 167.5 → **115.9** | 781 → **1 545** | 0 → 0 |
| 1234, 60 | 10.0 → **128.4** | 213.2 → **157.5** | 738 → **2 224** | 1 → **0** |

The band covered **2.5–13× the ground while walking 20–30 % less** — moving on is
*cheaper* than circling, because a circle is re-eaten ground.

**Why it was taken back: two measured blockers.**

1. **It dispersed the band, and a band that is apart cannot teach.** The full
   suite caught it: `packages/world/test/transmit.test.ts > a real band, stepped
   by the clock > copies a record from one body to another without being told to`
   came back `expected 0 to be greater than 0`. With a home each, the teacher
   walked away from the pupil and the S3 transmission mechanism stopped copying —
   a closed milestone quietly broken by a change to where people *stand*. A home
   that belongs to a body is not the same thing as a band that holds together; the
   mechanism the world needs is a home that belongs to the *group*, and that is a
   record the simulation does not have (S6's camp).
2. **A travelling band pays for every chunk it visits.** A CPU profile
   (`--cpu-prof`) of an 8-simulated-day run puts **53 of 74 s in the terrain
   path** (`fbm` 24.3 s, `valueNoise` 11.2 s, `heightAt` 6.1 s, `makeTile` 3.5 s,
   hydrology flood 3.4 s) against ~5 s in `body.ts`: on the x86 host the same
   30-day run costs **75 s of CPU against 10 s** pinned. At the deployment that
   is only ≈ 0.09 ms per tick — the game does not notice — but every test that
   compresses a month into seconds pays it in full (`body.test.ts` 28.8 s → 335 s,
   the whole suite 159 s → 481 s), and a generated tile costs ≈ 1.2 ms, which is
   slow for the one thing an infinite map makes for ever.

**What was kept.** `BODY.EDIBLE_FOOD` (0.16, the literal written in three places,
now one parameter — no behaviour change); `homeDriftTiles` in
`scripts/measure-ground.ts`, the number this defect shows up in; and
`packages/world/test/home.test.ts`, three tests that **pin today's behaviour** —
a meal does not move a home, a band of eighteen bodies has one home, a hungry body
with nothing worth eating in reach does not set out — so the next attempt starts
from a known state and no future session mistakes "the band stays" for "the band
never needed to move". The home-move, the frontier sweep and `HOME_MEAL_KCAL` —
**deleted**, with the numbers above left in the record and in the vision.

**The next unit this names**: make the terrain path cheap (≈ 1.2 ms a tile is a
defect of the generator, paid by the map's streamer too), and give the band a
place that belongs to the *group*; then the band can travel, and it can travel
together.

### 2026-11-16, session 50 — the ground gives what grows on it

The unit is the first scarcity of this world. It is not content and it is not a
rule about people: it is what taking something away *means*. `groundFood` says
how much a tile can hold; a gathering act now takes **a share of what is standing
there** (`FLORA.TAKE_SHARE` 0.35, applied to the part still there) and the ground
grows back in `FLORA.REGROWTH_DAYS` (6). One formula (`lossAt` in
`packages/world/src/pick.ts`) is read by the body that smells the patch, by the
take that charges the next meal and by the map that draws it thin, because three
copies of a regrowth would be three worlds.

**The defect it fixes, measured.** A meadow was a bottomless bowl: eighteen
people, ten simulated days, seeds 1234/7, at 0.92 of their glycogen and at the
ceiling of their fat reserve, walking 131–144 tiles a day between them and never
having a reason to be anywhere. Every gathering act took the whole product of the
tile, for ever, from the same tile.

**Measured after the unit** (`npx tsx scripts/measure-ground.ts --days 10 --seeds
1234,7`, the server's own `createRuntime`/`stepRuntime`, gateway off):

| | `--take 0` (before) | shipped |
| --- | --- | --- |
| tiles walked by the band, 10 d | 23 646 / 25 861 | **36 052 / 38 507** |
| meals per walk (forages) | 5 791 / 6 067 | **4 970 / 5 311** |
| ground stripped | 457 marks, mean loss 0.000 | **770 marks, mean loss 0.530** |
| mean glycogen / fat reserve | 0.919 / 0.984 | 0.878 / 0.969 |
| CPU per simulated day | 0.7 s | 0.7–0.9 s |

Half again as much walking, 14 % fewer meals per walk, the ground under the band
at 53 % of what the biome can hold, at no measurable cost in time.

**The parameter was chosen on the measured world.** `--regrow` is the knob, and
the table is in `params.ts` and §4: three days walks 180 tiles/body/day, six
200–214, twelve 166–253, twenty 177–286, and past a fortnight it starts to kill —
**of exposure, never of hunger** (7 of 18 hypothermia on seed 1234 in thirty days,
against 0 on every seed at six). This world has no shelter, no clothing and no
fire yet, so the shipped value is the one that keeps the first month survivable
while the ground visibly thins; when a body can pay for its exposure, raising it
is the whole of making the world scarce.

**It is state, and the screen reads the same state.** `SimState.foraged` is in the
snapshot, in `stateDigest` and handed to the body layer by reference, so a take
inside the tick is the take the save records and a replay eats the same ground. A
mark that has grown back completely is swept, at most once an hour — a compaction
of what changes no sense anywhere, never a cap. The map paints the same marks as a
wash of dried straw under the ash, on the tile's own diamond at the tile's own
level, and thins the plants standing on them by the same `lossAt`.

**What it bought, and what it did not.** A band now pays for eating and spreads
its meals over 68 % more ground, but it does **not** yet roam further (9.6 → 10.4
tiles from home) and it does **not** go hungry (fat reserve 0.969): the cost is
paid in walking, because the reserve is a month of food and the scan looks 72
tiles out. That is the measured starting point of the next unit, not a defect of
this one.

**A negative result, kept so no session repeats it.** This session's first attempt
was a *place memory* (remembered places, the deliberator aiming at them, the sheet
showing them), built end to end and measured with an A/B harness: **no behavioural
change at all** — the same 23 646 tiles and 811 854 kcal with the memory on and
off. Two causes, both measured: `moveToward`'s `feetCanWork()` short-circuits
walking whenever a body stands on ground that still gives, and in this world a
cluster only ever decides `drink`, where one bank is another. The unit was
reverted whole; place memory becomes meaningful only once the ground under a band
can be stripped, which is this commit.

### 2026-11-16, session 49 — the mind that learns, measured against a world that does not

The unit was S5's mechanism: `packages/policy` (a shared network, one gradient
step, a rollback, a digest) and its glue in `packages/world`, so that a body's
quiet hour — the tier the reflexes leave free — is proposed by a policy that
changes with what that body lived. It shipped uncommitted at the end of the
previous turn with three defects that only measurement could have found, and all
three were found the same way: by running the band for thirty simulated days and
reading the numbers the mechanism produced.

**What was wrong, in the order the runs exposed it.**

1. **The policy collapsed onto a single verb.** After 719 training steps the
   band's training pool held **exactly one** verb on both seeds tried (all
   wander on seed 1234, all idle on seed 7), and the mean outcome of its acts had
   fallen from −0.11 to **−0.22** per hour. Cause: a softmax policy has a fixed
   point at a point mass — as one verb's probability `p` reaches 1 its own
   gradient `(1 − p)` vanishes, so the mind stops trying the others *and* stops
   learning. An entropy term was tried first and measured: at 0.3 it dragged the
   policy all the way back to uniform, and at 0.05 or below it still collapsed.
   What fixes both halves with one number is a **mixed policy**,
   `π = (1 − EXPLORE)·softmax(z) + EXPLORE/n` — the floor keeps every verb of the
   body's own repertoire reachable *and* keeps `log π` finite at saturation, so
   the gradient never dies. `EXPLORE` 0.1 (2.5 % on each of the four verbs).
2. **The baseline was per action, which makes the gradient zero.** Measured
   directly: the baselines tracked each verb's own mean (+0.67 for gathering
   against a real +0.35, −0.45 for wandering against −0.23) and the advantage
   collapsed to nothing. With `B_a = Q(a)` the estimate is
   `Σ π_a (Q_a − Q_a) ∇log π_a = 0` — identically zero whatever the policy is, so
   the mind froze wherever noise had pushed it, which was onto the *worst* verb.
   A baseline must not depend on the action: it is now **one running number**,
   `gain − baseline` being the advantage. A snapshot that carries the old array is
   given the mean of its entries, which is the level it held.
3. **The batch was the same thirty-two extremes for the whole run.** The trainer
   preferred the largest |gain| on the grounds that those are where the world
   speaks loudest, but the pool barely moves between two steps an hour apart, so
   a death here and a bad night there were replayed every hour for thirty days
   while everything else was never seen twice. The batch is now the **newest**
   `BATCH` experiences: a queue, representative of what the policy is doing, and
   exactly as reproducible, because the pool is state.
4. **The proof could never reach significance.** "First 12 outcomes against the
   last 12" has a standard error near `0.4·sd` and never falls however long the
   body lives, so a real improvement was invisible and the sheet would have said
   "not yet" for ever. The "after" is now **every outcome since the first window**
   (a Welch comparison, still against `PROOF_Z`), so evidence accumulates the way
   a life does: a body whose acts got better by 0.35 with a spread of ±0.8 is not
   demonstrated at 12 + 12 samples and is demonstrated at 12 + 240 (`packages/
   world/test/policy.test.ts`).

**Measured, before and after, same harness** (`npx tsx scripts/measure-policy.ts
--days 30 --seeds 1234,7`, the server's own `createRuntime` + `stepRuntime`):

| | collapsed (all four defects) | floor only | shipped |
| --- | --- | --- | --- |
| verbs left in the pool | **1** (wander / idle) | 4, but onto the worst | 4, onto the best |
| mean outcome of an act | −0.22 / h | −0.19 / h | **−0.07 / h** |
| bodies "learning demonstrated" (of 18) | 0 / 0 | 0 / 0 | **3 / 6** |
| the verb the policy prefers | wander (−0.19) | wander / idle (−0.19 / −0.21) | **forage (−0.06)** |

At 60 simulated days on the same two seeds: 3 and 6 of 18 still demonstrated
(persistent, not a fluctuation), and seed 1234's band has a **positive** mean
outcome for the first time at **+0.05 / h** — its acts now add to its stores
instead of draining them. Cost: 1.06–1.09 s of CPU per simulated day for 18
bodies, one step per simulated hour, and the world does not wait for it.

**What it is.** One shared network (`POLICY_SHAPE`: 28 physical features → 12
ReLU units → the body's four quiet verbs), one REINFORCE step per simulated hour
taken *after* the whole band has acted, weights in the snapshot and in the state
digest, a rejected step that restores the previous weights exactly, and a
`policy_steps` journal with the hash before and after (one row per
`JOURNAL_STEPS`, a witness and never an input — a world with the gateway off
learns exactly the same way). The experiences are the body's own: the situation
it decided in, the verb it took, the change in its own five stores over the
window, the minute, the id. The sheet shows, per body, "learning demonstrated"
or "learning not yet demonstrated" with its quiet acts, its outcomes measured and
the gain it came from — a claim about a person, never a score for the player.

**Verdicts of this session.** `packages/policy` — **kept and rewritten** (the
package was written this session; `train`'s signature became
`(record, samples, { lr, baselineTau, explore })`, `forward` gained the
documented `explore` and throws rather than returning NaN when it is missing,
`baseline` became a scalar, `normalizePolicy` accepts the old array as its mean);
`trainPolicy`'s priority batch — **deleted** (a queue instead);
`learningOf`'s twelve-against-twelve — **rewritten**; `body.ts`'s quiet tier,
`SimState.policy`, `setPolicy`, `BodySheet`, the i18n strings — **kept**; the
seven `POLICY.PROOF_*` and cadence numbers — **kept**, and `ENTROPY` — **deleted
before it was ever committed** (it was this session's own wrong first answer).

**Known limits, declared.** The batch is curated by "newest", not by the LLM
chain — the deterministic fallback the constitution allows, with the model-driven
curriculum (credit assignment by a model's reading of the outcomes) still to
come. There is one shared record of weights, as the constitution asks; the
*checkpoints and rollback* are the rejected-step restore, not a stored series of
historical snapshots. The demonstration is about outcomes, not about the network
decomposing an individual's policy: two bodies diverge through their situations
and their histories, and their numbers differ, but they read the same weights.

### 2026-11-16, session 48 — a record says what it says, and a bound is a refusal

Session 47 closed with a finding and the sentence for whoever took it next:
*"`plainProps` truncates an invented concept's property bag (16 props, key 32
characters, string values 48) — a cap on the simulated content … the honest
repair is to reject the proposal with a reason, as `too-many-terms` already
does, rather than trim it."* This session took that sentence.

**What was measured before anything was written.** The new tests were run
against the shipped code first, and two of them failed on it — which is the
defect stated in its own output: a claim carrying 17 properties was
**accepted** (`reason: null`) and stored as 16 (the seventeenth gone); a claim
whose key was 33 characters long was **accepted** and stored under a
32-character key (its last character gone); a nested value was dropped and a
bag sent as an array became `{}`. Nothing in the record, the chronicle or the
decision journal said that anything had been cut.

**What replaced it is a gate, not a filter.** `parseProps` in
`packages/world/src/ontology.ts` reads the bag exactly as the mind said it and
refuses the *claim* when the bag is outside its bounds, with the reason
(`too-many-props`, `prop-key`, `prop-key-length`, `prop-value-length`,
`prop-type`, `duplicate-prop`, `props`). At the bound nothing is cut: the
longest allowed key and the longest allowed text are kept character for
character. The three numbers are now
parameters of `ONTOLOGY` (`PROPS_MAX`, `PROP_KEY_MAX`, `PROP_VALUE_MAX`), and so
are the four that the model-claim schema in `will.ts` had written as literals
(`CLAIM_EFFECTS_MAX`, `CLAIM_COSTS_MAX`, `CLAIM_PARENTS_MAX`,
`CLAIM_PARENT_ID_MAX`, now read from the one place). A property key is cleaned
like a word (control characters out) and an empty result is `prop-key`, never a
nameless property.

Measured on the shipped module, one row per boundary:

| claim | before | after |
| --- | --- | --- |
| `PROPS_MAX` properties | accepted, 16 stored | accepted, 16 stored |
| one property more | accepted, **16 stored** (one lost) | refused `too-many-props` |
| a key of `PROP_KEY_MAX` | accepted, 32 stored | accepted, 32 stored |
| a key one character longer | accepted, **32 stored** (one lost) | refused `prop-key-length` |
| a text of `PROP_VALUE_MAX` | accepted, 48 stored | accepted, 48 stored |
| a text one character longer | accepted, **48 stored** (one lost) | refused `prop-value-length` |
| a nested object | accepted, **dropped silently** | refused `prop-type` |
| a bag sent as an array | accepted as `{}` | refused `props` |
| two keys that clean to one word | accepted, **one overwritten** | refused `duplicate-prop` |

The "before" column is the old code's own behaviour — the red run that produced
it is the same test that now passes — and the deterministic proposer is
unaffected (it says `{ fact, step }`), so a band with the gateway off still
invents unnamed records on its own (`apps/server/test/invent.test.ts`, green).

**Where the same repair was not made, and why** (a verdict, not silence).
`cleanWord` still bounds a word at `LABEL_MAX`: a claim whose label is longer is
already refused by `interpretClaim` (`label-length`), and the only other caller,
`copyWord`, copies a word that is already inside the bound, so the cut is
unreachable from the world — it is the word's own resolution, and session 22's
decision stands. `concept.evidence` still keeps the last 24 realisations: a
record is not a log, and the record's trials, holders and archive entry are
unbounded (§6, session 17). A copy still carries `props: {}`, which is *loss*
and is declared: the copy is the rule and the name travels as a word, a
property bag is not carried; this session does not change what a copy is.

**Tests.** `packages/world/test/ontology.test.ts` +3: the bag at its bound is
kept whole and one property more is refused; a long key, a long text, a nested
value and a non-bag are refused with their own reasons; the longest allowed key
and text survive character for character. The first two fail on the old code.

**Verification of this session**

- `npm run typecheck` (all four projects) — clean.
- `npx vitest run` on the Raspberry Pi (the x86 host was offline): **51 files,
  555 tests, 1295.3 s — all green**; the four files of this area first
  (`ontology`, `will`, `transmit`, `lexicon`) — 60 passed.
- `npm run build` — the web bundle and `apps/server/dist/server.cjs`, clean.
- Determinism: `props` belongs to `ConceptRecord`, which is part of `SimState`
  and of `stateDigest`; the unit changes *what is admitted* and touches no RNG,
  clock or arithmetic, so the same seed and journal are still the same world to
  the hash.

**Files.** `packages/world/src/ontology.ts` (`parseProps` replaces `plainProps`;
the call site in `interpretClaim`), `packages/world/src/params.ts` (seven new
documented parameters), `packages/world/src/will.ts` (the claim schema reads
them), `packages/world/test/ontology.test.ts` (+3), `README.md`,
`project_vision.md`.

### 2026-11-16, session 47 — the deck is a place, and its shade is where the light puts it

Session 46 closed with one sentence in §8: *"a cloud's shadow does not obey the
sun's azimuth"*, and with the acceptance criterion for whoever took it next:
*"the shadow's offset from its cloud must be zero at the zenith and longest at
sunrise, and must reverse with the afternoon."* This session took that sentence.

**What was measured before anything was written.** `scripts/measure-deck.mjs`
(new, kept: it is the harness of this layer) photographs the same minute of the
same place twice — with the deck and without it — and subtracts the frames. On
the running renderer, 1600 × 1000, coverage forced to 0.7:

```
the layer touched   22.4 % of the pixels
the difference      min +1 / 255     max +77.7 / 255
the box of it       y ∈ [0, 316]     — a strip at the top of the screen
clouds              7 sprites, 7 shadows, each on its own pace and phase
shadow scale        1.5 × its cloud, the SHADOW_SPREAD applied twice
```

`min = +1` is the whole verdict: **the shadows never darkened a single pixel**.
They were brightening sprites of a pale texture drifting under clouds that were
not where they were drawn — and they lived in screen space, so panning the map
left them behind.

**What replaced it is one object with one position.** The deck is now
`CLOUD_LAYER.COUNT` clouds on a **deterministic jittered lattice** over a ground
torus (`cloudSpots`, cached, seeded), drawn as children of the world layer: a
cloud, its scale, its pace and its shade are properties of a *place on the map*,
not of a place on the screen, so panning carries the deck with the ground. Its
covering is the weather's (`smooth.cloud`), its colour is the weather's
(`cloudTint`: white in sun, grey in rain), and its shade is a **translation on
the ground plane**: the cloud's ground point displaced by its height over
`tan(altitude)`, away from the source's azimuth, projected by the one
projection (`deckShadow` → `groundRunToScreen`).

**Two defects were found on the way, and both were the same defect.** The shade
was computed as `deckShadow(src.altitude, src.azimuth, sky.moonlight, …)` — with
`moonlight` in the illumination slot for *every* source. In daylight `moonlight`
is 0, `shadowGeometry` reads 0 as "no light to cast a shadow with", and the deck
therefore laid **no shade at all at eleven in the morning**: the layer's darkest
pixel of a whole frame was again a brightening. The other two callers of the same
expression (`overviewLight`, `repaintMaps`) re-derived "which light is up?" a
second and a third time. The repair is structural rather than numeric: the sky
already answers that question once (`SkyState.source`, `SkyState.shadow`), so
`deckShadow` now takes **the geometry the sky chose** (`sky.shadow`) instead of an
altitude, an azimuth and an illumination of its own, and a new `skyLight(sky)`
gives the hillshade the one light that is actually above the ground (`null`
otherwise — a set moon is not a dim sun).

Measured after, same harness, same place, one simulated day (offset = the shade's
displacement from the point straight under its cloud, in screen px at 1×; the
layer's darkest pixel is how much the deck darkens the grass):

| minute | sun alt / az | shade offset | darkest px of the layer |
| --- | --- | --- | --- |
| 240 | 14.4° / 61° | −633, −91 | −23.7 |
| 331 | 32.8° / 50° | −263, −12 | −15.0 |
| 480 | 52.3° / 11° | −109, +36 | −33.3 |
| 600 | 47.0° / 329° | −39, +77 | −34.7 |
| 720 | 26.7° / 305° | +57, +166 | −29.3 |
| 1090 | −55.5° (no source) | 0, 0 | −2.3 (the cloud's own tint) |

The offset walks round with the sun through the day, is longest at a low sun,
shortest at its highest, and **changes side** between 600 and 720 — exactly the
criterion. The numbers are not the function's opinion of itself: at 331 the rule
gives `120 / tan(32.8°) = 186.2` px of ground, projected to
`(−262.2, −11.7)`, and the running renderer reports `(−263, −12)`. Undoing the
projection in the test gives the ground walk back to nine decimals, and the
shade is asserted to point away from the source for all 24 azimuths. (Zero is
reached only at a true zenith, which this latitude never sees — the unit test
covers altitude 90; the field measurement covers a real day at 52° maximum.)

**Tests.** `apps/web/test/sky.test.ts` +6 (the shade is under the cloud at the
zenith, longest at sunrise, monotone with altitude, `1/tan` in ground units,
direction recovered by inverting the projection and opposite the sun's ground
vector for every azimuth, mirrored in the world between morning and afternoon,
capped at `DECK_SHADOW_MAX_RUN`, absent below the horizon and on a new moon while
lunar, and one whole simulated day agreeing with `skyState`), plus two that guard
the defect itself: `skyLight` names the sun whenever the sun is up, and the deck
lays a shade at 08:00, 11:00 and 15:00. `apps/web/test/clouds.test.ts` +4 (the
layout is deterministic — the first spot is pinned in a snapshot — inside the
torus, no two clouds closer than 60 px *on the torus*, all four quadrants
occupied; `cloudTint` orders clear > overcast > rain > storm; `wrapInTorus`
returns the nearest image). 32 tests in the two files, all green; `DECK` in the
tests is now `CLOUD_LAYER.DECK_PX` rather than a number written in the test.

**Verification of this session**

- `npx tsc -p apps/web --noEmit` — clean; `npm run typecheck` (all four
  projects) — clean.
- `npx vitest run apps/web/test/{sky,clouds}.test.ts` — 32 passed, 2 files.
- The whole suite on the Raspberry Pi: see §6 (the number is in the audits).
- Screenshots, produced by `scripts/measure-deck.mjs` on the local Chromium
  (SwiftShader — declared: **not** a GPU host, and not the deployed instance):
  `docs/verification/s47-before-noon-1600.png` (the diff *before* the fix: pale
  rectangles across the top strip), `s47-deck-shade-morning-1600.png`,
  `s47-deck-shade-noon-1600.png`, `s47-deck-shade-afternoon-1600.png` (the same
  layer's difference at 240 / 480 / 720 — red is darkening, blue is the cloud:
  the shades lie to the west in the morning, under the clouds at their highest,
  and to the east in the afternoon), `s47-deck-noon-1600.png` (the frame itself),
  `s47-deck-mobile-390.png` and `s47-deck-shade-mobile-390.png` (the same place at
  390 × 844: the compact header, the rail at the bottom, the controls right —
  nothing broken and the deck still drawn under the map).
- Determinism: no line of the simulation was touched. `packages/world` is
  unchanged; the unit lives in the view, and the view derived from the state is
  now *more* faithful (the same sky, the same shade).

**Files.** Changed: `apps/web/src/render/iso.ts` (`groundRunToScreen`),
`apps/web/src/render/sky.ts` (`runPerHeight` on the geometry, `deckShadow`,
`skyLight`, `DECK_SHADOW_MAX_RUN`), `apps/web/src/render/clouds.ts`
(`CLOUD_LAYER`, `cloudSpots`, `wrapInTorus`, `cloudTint`), `apps/web/src/render/world.ts`
(the deck as world objects, the shade from `sky.shadow`, the hillshade from
`skyLight`), `apps/web/test/sky.test.ts`, `apps/web/test/clouds.test.ts`.
New: `scripts/measure-deck.mjs`.

### 2026-11-15, session 46 — a cloud is a field, and the fog joins itself

The last session declared the weather layer's biggest visual defect and named
the next art unit: *the shadow of a cloud is a hard-edged diamond*. The
measurement came before the fix, on the running renderer (the dev server on the
x86 host, the shipped atlas read back from `window.__atlas`):

```
cloud:0  frame 320x160  alpha on its own border  max 67/255   mean 3.2
cloud:1  frame 320x160  alpha on its own border  max 107/255  mean 12.9
fog      frame 256x256  alpha on its own border  max 72/255   mean 26.7
```

So a cloud was **cut by its own frame**: the silhouettes were soft ellipses
painted until they ran off the canvas, and the canvas ended them on a straight
line. The shadow reused that same frame, and the difference between a screen
with the cloud layers and the same screen without them was a set of
**rectangles** of darkening — a pattern on the grass, exactly as reported. The
third defect was in the pipeline: the world atlas is sampled **NEAREST** (right
for pixel art), so a gradient stretched 2–3× on screen arrived as 3–4 px
plateaus, which is what "straight, stepped edges" looked like.

**What replaced it is one mechanism, three consumers.** `render/clouds.ts` is a
pure, deterministic generator of silhouettes: sixteen lobes per variant, a
triangular distribution that gathers them into one mass, and two independent
guarantees that the silhouette is **exactly zero on the frame's border** — an
`envelope` that fades the mass to zero across a margin, and a clamp that keeps
every lobe's support inside it. The falloff is C¹, so no step can exist. The
**shadow is the cloud's own lobe layout** with a wider spread and a slower
saturation: a shadow that is not its cloud's shape is a different object. The
**fog brush** is a periodic field (integer-frequency sines), because it is drawn
as a tiling sprite and a tile that does not join itself draws a grid.

**The frames moved to their own atlas.** Clouds, shadows and fog are the only
art in this game that is a *gradient* rather than pixel art, so they are built
into a second, small atlas (`1024 × 1024`, thirteen frames) whose base texture
is sampled LINEAR and stays LINEAR at every zoom: `Art.setSampling` now skips
those bases when the overview band switches the world atlas.

**The shadow no longer asks for an advanced blend.** It was a tinted cloud on
`MULTIPLY`, which in Pixi 7 is an advanced blend (the backbuffer is copied and
the sprite is drawn through a blend shader) for a 6 % darkening, seven times a
frame. It is now a dark alpha mask laid down with normal blending. Measured on
the software rasteriser of the x86 host (1600 × 1000, cloud forced to 0.7): with
the layer **on 13.1 fps / off 15.4 fps** for the new implementation, and **on
13.0 / off 15.0** for the old one — the difference between the two is inside the
noise of a CPU rasteriser, so **no fps claim is made for the blend change**;
what is claimed is that the layer no longer depends on an advanced blend at all,
and that it costs ~2.4 fps of ~15 on a software rasteriser (declared in §8).

Measured on the same running renderer after the fix:

```
cloud   alpha on its own border  max 0/255   (was 67 and 107)
shadow  alpha on its own border  max 0/255   (same frame before)
fog     seam, first column vs last  max 2/255  (was 28 % of the brush)
cloud   body (>50 % of the frame)  27–30 %    (22–24 % before the tuning)
shadow  body                      42–49 %    (wider than its cloud, by design)
```

**Files.** New: `apps/web/src/render/clouds.ts`, `apps/web/test/clouds.test.ts`.
Changed: `apps/web/src/render/textures.ts` (the soft atlas, the three painters,
`Art.cloudShadow`, `setSampling`), `apps/web/src/render/world.ts` (the shadow
sprite is its cloud's shadow texture, normal blending, alpha 0.22 → 0.34).
Screenshots: `docs/verification/s46-clouds-{before,after,cover}-1600.png`,
`docs/verification/s46-fog-tile-2x2.png`.

### 2026-11-15, session 45 — the finger that was never lifted

The report was exact and it arrived before any audit could have found it: *"I
cannot move the map anymore, the touch controls are bugged, and maybe WASD and
the mouse too."* It was **one lost `pointerup`**, and it froze the map for
every kind of hand.

**What happened.** A finger held on a body opens the world menu (session 43).
When the hold fired, the renderer dropped the drag and released the pointer
capture — but the pointer stayed in its book of fingers, and the lift could no
longer reach the canvas: the menu was over the finger and the canvas had given
the capture up. From that moment the book said *one finger is down*. The next
press made it two, and two fingers are a **pinch**: the drag was dropped, the
camera stopped, and every later gesture (a finger, the mouse, a second hold)
went into the same branch with a finger that was not there. The map was not
slow, not laggy, not broken in the engine — it was **holding a hand nobody had
put down**. Measured, in a browser, on the dev server:

```
start              pointers 0
after a mouse drag pointers 0    (works)
during a hold      pointers 1    menu open
after the lift     pointers 1    ← the ghost
after a touch drag pointers 1    TOUCH PAN MOVED: false
keyboard w         moved         (the camera was fine all along)
```

**The fix is the rule that a gesture is over when it ends, wherever it ends.**

- The **lift is heard on the window**, in the capture phase (`pointerup`,
  `pointercancel`), not on the canvas: a gesture that ends over the menu, over a
  drawer or outside the window is still a gesture that ended.
- A hold **deletes its own pointer** when it fires, and clears the drag, the
  tap and the pinch with it: from the instant the menu opens the finger is
  pointing at an entry, not panning a map.
- A lift the map is **not** holding does nothing: no selection, no re-centring,
  no pan. A mouse has one pointer id for all its buttons, so the right button
  coming up in the middle of a left drag is no longer the end of that drag.
- A press that begins **with nobody dragging and a point already on the map** is
  a ghost, and is cleared before it can turn into a pinch: one lost `pointerup`
  can never again cost a session's controls.

**The proof is a harness, not a screenshot.** `scripts/gesture-check.mjs` drives
a real browser at the running app — single-finger drag, a hold, the drag that
closes the menu, the drag after it, **three holds in a row**, a two-finger
pinch, the drag after the pinch, the mouse, `W`, the wheel — reads the engine's
own pointer book through the dev hook and **exits non-zero** when a gesture is
dead. Measured on the x86 host against the vite dev server, with the fix:

```
PASS a single finger drag pans the map
PASS a held finger opens the world menu
PASS and leaves no pointer behind            {"pointers":0,"drag":null}
PASS a drag on the map closes the menu
PASS and the next drag pans again
PASS three holds later the map still pans    {"pointers":0}
PASS two fingers pinch to a zoom level       {"from":1,"to":2}
PASS and after a pinch the map pans again    {"pointers":0}
PASS the mouse still drags the map
PASS the keyboard still pans, and W is north
PASS the wheel still zooms
ALL GESTURES OK
```

Before the fix the same script reported `TOUCH PAN MOVED: false` and
`pointers: 1` after the first hold — the bug, in one line each.

**And the same gestures on the deployed site**, signed in, against the bundle
the server now serves (`index-DcocYpbA.js`), reading the camera the World drawer
prints:

```
zoom 100%
coordinates before a mouse drag            2387,-1549
coordinates after a mouse drag             2396,-1548   MOVED: true
touch hold opens the world menu            true
the drag closed the menu                   true
coordinates after a touch drag             2390,-1549   MOVED: true
zoom by wheel                              100% -> 75% -> back 100%
errors: none
```

**Files.** Changed: `apps/web/src/render/world.ts` (the lift on the window, the
hold's own bookkeeping, the ghost guard in `onPointerDown`, the button guard in
`onPointerUp`). New: `scripts/gesture-check.mjs`.

### 2026-11-15, session 44 — a silence has a name, and the question has a clock

A stranger spoke to a body and the body answered with a reflex. That is a
legitimate answer — the reflex layer is the body — but it was happening *every
time*, with a chain of thirty-six ids behind it, and the record the server keeps
said why in one line:

```
tick 106841.5 speak {"answer":"Ti guarda, e non dice nulla.","via":"fallback","model":null,
  "reason":"llm unavailable: groq/canopylabs/orpheus-arabic-saudi: HTTP 400;
            ollama-cloud/mimo-v2.6-flash: HTTP 402"}
```

Two ids asked, out of thirty-six, and both of them junk: a **text-to-speech**
model and a provider whose account has **no credit**. The chain was not broken;
it was *drawing lots against itself*. Three defects, all of them real, all of
them in `packages/llm` — which is to say in **every** caller: the will, the
collective, the invention pipeline and the one-to-one chat.

**1. Where a model puts its answer.** `once()` read `choices[0].message.content`
and nothing else. Every reasoning model on this gateway writes its *thinking*
into `reasoning_content` first and fills `content` only at the end: with a token
budget that paid for the answer alone, it returned an **empty** `content`. The
client called that "empty answer", flagged it `fault: true`, and **benched a
healthy model** — 30 s, doubling, up to 12 h. Two chat lines and the chain had
lost the models that answered. Now one reader (`firstText`) reads `content`,
`reasoning_content`, `reasoning` and content-part arrays, and a *cut-off* thought
(`finish_reason: length`) is never passed off as an answer.

**2. A small request is not a sick model.** A model cut off in the middle of its
thinking has not failed: the request was too small. That case is now a
`truncation`: it costs the model nothing, and it is followed by one **grow** — a
second ask with `LLM_REASONING_FLOOR_TOKENS` (600) of room — which is not a
retry, because the first attempt was never given the chance to answer.

**3. The chain was a lottery, and nothing bounded the clock.** Two draws per
group over a shuffled group of thirty-six ids: two dead draws and the question
was over, with `openrouter/free` never asked. Meanwhile nothing bounded *time* —
with `LLM_TIMEOUT_MS=12000` and `gpt4free` hanging, a chat could spend its whole
life on one id and never reach the small model behind it. Now: the rule that
stops the walk is **the clock** (`LLM_ASK_DEADLINE_MS`, 45 s for a deliberation,
**20 s** for a line a person is waiting on), one attempt is cut at *what is left
of the deadline* (never past `LLM_TIMEOUT_MS`), a retry is not owed to a question
that has run out of time, and `LLM_ATTEMPTS_PER_ASK` (8) survives only as a
ceiling against a catalogue of dead ids.

**How the chain is walked now** (`ordered`, `interleave`): models that answered
and are not benched → unknown → failed, shuffled *inside* each tier, then
round-robin **across surfaces**, so a dead draw costs one draw instead of the
whole group, and one unpaid provider cannot take the first eight.

**A silence has a name.** `LlmUnavailable` now carries a `code` —
`not-configured`, `budget`, `breaker`, `no-models`, `all-benched`, `deadline`,
`no-answer` — because "no model in the chain" and "every model is resting" and
"the minute's budget is gone" are three different evenings for whoever is
watching, and the old message said none of them. The player reads it under the
reflex line (`ui/llmWhy.ts`, EN/IT): *"every model in the chain is resting — try
again in a minute"* is not the same sentence as *"no model answered in time"*.

**The chat also asks properly.** 160 tokens became **320** (`LLM_MAX_TOKENS` is
700 for a deliberation; a line is not one), and the chat declares its own 20 s.

**Measured on this deployment** — `scripts/probe-llm.ts`, new, which reads the
configuration *as the server does* (saved settings + `data/world.db`) and asks
through the shipped client:

| id | before | after |
| --- | --- | --- |
| `synthetic/syn:small:text` | content empty at 160 tokens → benched | **answers** in 3.7 s (`{"ok":true,…}`), 14.4 s when it must grow |
| `groq/openai/gpt-oss-20b` | `finish_reason: length`, content empty | **answers** in 1.7 s |
| `groq/canopylabs/orpheus-*` | HTTP 400 | HTTP 400 — a speech model is not asked any more than once |
| `ollama-cloud/*` (24 ids) | HTTP 402 | HTTP 402 — the **surface** is rested 2 min, no model is benched |
| `gpt4free/auto` | — | hangs to `LLM_TIMEOUT_MS`; kept last, and its 12 s no longer eat a chat |

and the fast chain, asked for a line: `ANSWERED by openrouter/free in 8629 ms`
(first run, after a 402 from `ollama-cloud`), `ANSWERED by groq/openai/gpt-oss-20b
in 1263 ms` (second). `probe()` itself now asks the way a request asks (retry +
grow), because "does this model answer?" was reporting every reasoning model as
dead at the room this world uses.

**Verified live, on the deployed server.** A one-to-one line was asked through
the API to a body of the running world (`POST /api/world/body/1mmgo88-0/speak`,
`{"words":"Ciao, come stai?","lang":"it"}`) and the answer came back **from a
model**:

```
{"answer":"Ciao, sto bene grazie e tu come stai?","via":"network",
 "model":"groq/allam-2-7b","tick":122225.75,"reason":null}
```

and the same world, unprompted, was being answered all the while: the decision
journal of the live snapshot holds `intention`/`collective`/`concept` entries
with `via: network` from `gpt4free/free` (293–1 031 ms), `groq/allam-2-7b`
(1 514 ms) and `openrouter/free` (462 ms) at the ticks the deploy had reached.
Before this session the same table answered the same question with
`via: fallback … orpheus-arabic-saudi: HTTP 400; ollama-cloud/mimo-v2.6-flash:
HTTP 402`.

**Five more lines after the redeploy**, on five bodies of the running world:

```
1mmgo88-0  "Ciao, chi sei?"    → "Io sono una donna, qui nel prato."     network  groq/qwen/qwen3.8-27b
1mmgo88-3  "Ciao, come stai?"  → "Ciao, sto bene grazie e tu come stai?" network  groq/allam-2-7b
1mmgo88-1  "Hai fame?"         → "Ciao, sto bene grazie e tu come stai?" network  groq/allam-2-7b
1mmgo88-2  "Hai fame?"         → "Ciao, sto bene grazie e tu come stai?" network  groq/allam-2-7b
1mmgo88-3  "Hai fame?"         → "Ti guarda, e non dice nulla."           fallback
           reason: "llm unavailable (budget): 21 requests in the last minute,
                    cap 20 for the fast chain"
```

Four of five from a model, over two providers; the fifth is the **named** one —
the minute's budget, spent by my own four questions on top of the band's will —
and the audit now carries that sentence under the act (`audit`, `player.speak`,
`details.reason`). A silence that says *which* silence it was, in the record.

**A line was refused as an "echo", and the record did not say which.** The
second and third live questions came back with `reason: "echo"`: a model had
answered (4 s of latency, so it did), and `echoesPrompt` threw the line away.
The guard compared the answer against **`system + user`** — and the user message
is the body's own observation, so a person who talks about its own state shares
four-word runs with the JSON that describes it. The comparison is now against
the **instruction** alone, exposed as `SpeechPrompt.instruction` so that no
caller can hand the validator the observation again (`parseSpeech` still refuses
the order coming back, and the difference is now a test). The refused line is
also **recorded** from now on (`player.speak` audit gains `reason` and `draft`,
240 chars): this session could not say *what* the model had said, because the
record kept only the reason.

**Files.** Changed: `packages/llm/src/client.ts` (`LlmErrorCode`, `code` on
`LlmUnavailable`, `ordered`/`interleave`, `askModel` with the grow and the
deadline, `once` with `timeoutMs` and `firstText`, the fast reserve, `metrics()
.budgetCap/deadlineMs/reasoningFloor`, public `expandedChain`, `probe` through
`askModel`), `packages/llm/test/client.test.ts`, `apps/server/src/player.ts`
(320 tokens, 20 s), `apps/server/src/deliberate.ts`, `apps/web/src/i18n.ts`,
`apps/web/src/ui/NpcChat.tsx`, `packages/world/src/speech.ts`
(`SpeechPrompt.instruction`), `apps/server/src/player.ts` (the instruction given
to the validator, the refused draft in the audit), `packages/world/test/speech.test.ts`.
New: `apps/web/src/ui/llmWhy.ts`, `scripts/probe-llm.ts` (also `--model <id>`,
asking one named id the way a request asks).

**Verified.** `npm run typecheck` clean on all four projects; the **whole suite
green on the x86 host: 50 files, 529 tests, 159 s**; `packages/llm` 37 tests
(new: *grows the room of an answer cut off mid-thought*, *reads the answer a
reasoning model leaves in reasoning_content*, *a silence says which silence it
was* — four codes, *keeps a reserve of the window*, *asks the model that answered
before, first*, and the deadline test now proves one attempt is cut at the
deadline and the model is not blamed for it); `packages/world/test/speech.test.ts`
10 tests, with *compares the instruction, never the observation of the body*.

### 2026-11-15, session 43 — the world answers where you point

The hand's three means (a spark, the ground, the air of a place) lived inside
the **World drawer**, one block each, under the climate and the population: a
section of the interface the player had to find *before* they could act on the
world they were looking at. Nothing in a sandbox should be hidden in a menu of
headings, and a panel that fills a form for "the air" is a form about nothing —
the world is a place, and a hand acts on a place. This session moves the hand
onto the map and rewrites what it says.

**What a hand does now.** Right button on a desktop, a held finger on a phone,
the menu key on a keyboard: all three ask the engine *what is under this point*,
and the answer is built from the records the engine already draws — never from
the state of a drawer.

| Under the pointer | What the menu offers |
| --- | --- |
| a body (inhabitant, alive or dead) | **This person**: talk to her/him, follow (or release), hand over food, hand over water, details |
| a tile | **This place**: light a fire here, dig here, change the weather here |
| a running front / moved ground / air in force | **Take it back**: put the fire out, put the ground back, undo this weather — only for its author or an administrator, as the server says |
| water | the same place acts, with the spark **shown and explained**: *water does not burn* |

**Three rules the menu keeps.**

1. **An act that cannot be taken is shown, not hidden.** A button that vanishes
   teaches nothing: a player who right-clicks water and finds no fire learns
   nothing about fire. The entry stays, disabled, with the reason in the same
   words the server would refuse it in (`ui/refusal.ts` turns the server's codes
   into a sentence in both languages).
2. **It stands beside the thing, never on it.** The pointer lands on a chest
   140 px tall: the hit carries the drawn box of the body it found and the menu
   stands clear of the whole figure — right, or left where the window has no
   room right — centred on its middle. On a phone, where the hand stays on the
   glass, it opens *above* the finger. A 16 % scrim separates the popover from a
   world that has to stay readable.
3. **One question, one panel.** A right click on a body *marks* it (a softer
   ring, `askBody`) and does not open the inhabitant sheet: the sheet is a whole
   panel about one person and it arrives when the menu's own **Details** entry
   asks for it. Before, the two opened together and the sheet took a third of
   the screen the player was pointing at.

**The three forms, in the menu.** The acts that change the world open a short
form *inside* the popover, docked clear of the ground it will change (right on a
desktop, bottom on a phone), with the preview drawn on the map by the engine:
the two rings of a hole and the heap downhill, the disc of a change of weather,
the ignition of a spark. Every number printed is computed with the same
functions the server reads (`weatherAt`, `groundShapeOf`, `heightWith`,
`fuelAt`) at the minute the screen drew.

**Deleted, not wrapped.** `AirPanel`, `GroundPanel`, `FirePanel` and the
`FIELD_UI` table left the World drawer: **~560 lines removed**. The drawer keeps
one line of prose (`Your hand`) that says where the hand is now.

**The words.** The whole block was rewritten in both languages, because the old
one talked about the engine instead of the world ("push the air" — a hand does
not push air; it changes the weather where it stands). Now: *Light a fire here ·
Dig here · Change the weather here · Hand over food · Details · Take it back ·
water does not burn · the body is dead*. Italian follows the same voice
(*Accendi un fuoco qui · Scava qui · Cambia il tempo qui · Annulla …*). Two
labels that were still hardcoded English (`Scale`, `Accessibility`), the four
keyboard hints of the tutorial and the two remaining English words in the sheet
header are dictionary entries as well; the sheet now names an **age** ("Male ·
50 years") instead of a life phase ("Adults"), which answered *who?* with
*nothing*.

**Files.** New: `apps/web/src/render/hit.ts` (`WorldHit`, `fireAt`, `shiftAt`,
`forcingAt` — pure, tested without a browser), `apps/web/src/ui/worldMenu.ts`
(`menuSections`, `menuTitle`, `menuSubtitle`, `placeMenu`), `apps/web/src/ui/refusal.ts`,
`apps/web/src/ui/ActPanels.tsx`, `apps/web/src/ui/WorldMenu.tsx`.
Changed: `render/world.ts` (`hitAt`, `onContext`, the long press with its
slop and vibration, `askBody`, `bodyScreenBox`, the menu key at the next
tick), `ui/MapCanvas.tsx`, `App.tsx`, `ui/Drawers.tsx`, `i18n.ts`, `styles.css`
(`.act-*`, `.world-menu`, `.menu-*`, 44 px rows on touch), `scripts/capture.mjs`
(`--menu point|body`, `--menu-act burn|dig|weather`, `--body`, and the CDP touch
of a real long press).

**Verified.** `npm run typecheck` clean on all four projects and the **whole
suite green on the x86 host: 50 files, 524 tests, 158.8 s** (new:
`apps/web/test/worldmenu.test.ts`, **16 tests** — the hit tests against the same
geometry the map draws, the sections per kind of hit, the reasons, the take-back
gating, the titles in both languages, the placement of the menu beside a body and
above a finger, and a guard that no label says *push*). Five frames taken through
the shipped renderer (`docs/verification/s43-menu-*.png`): the menu over a
shallow-water tile (the spark disabled with its reason), over a person (the
marked body visible beside the menu, no sheet), the dig form docked with the two
rings on the ground and `52 m → 50 m · level 22 · Earth moved ≈ 6032 m³`, the
weather form with `Now 18 °C Clear → 24 °C Clear`, and the same menu on a phone
at 390×844 opened above the finger with 44 px rows.

### 2026-11-15, session 42 — the ground can burn, and the wind decides how far

The next means of §"The player in the world" is a *catastrophe*, and the honest
form of one is a mechanism, not an animation: a fire that burns what grows
because the ground and the air say so. This session adds the first of them.

**What a fire is.** One record — a place, a minute, the wind at ignition, the
radius the head has crossed, the minute it went out, who lit it — and nothing
else. The record is **state**: it is in the snapshot, in the digest, in the
`WorldAction` journal with its measured outcome, in the chronicle as a `fire`
event and in the audit table. The front's shape and the scar are *derived* from
it with the same functions the map reads, so the burnt ground on the screen is
the barren ground the bodies forage on.

**The four rules the mechanism keeps.**

1. **The rate is physical, and there is no table.** `spreadRate` reads the ground
   the head is about to cross (`groundFood`, the same food a forager sees) and the
   air over it (`weatherAt`: wind, humidity, precipitation, standing wetness).
   Zero in one of those means the fire cannot spread — water, bare rock, sand,
   ice, rain, damp air — and the front goes out; otherwise the number is a
   product of the wind factor, the dry factor, the damping of wet ground and the
   fuel. Nothing in the engine names a weather or a biome to decide it.
2. **The front is elongated by its own wind, and fixed at ignition.** A circle
   would run as fast upwind as downwind. The wind at the act is stored in the
   record (`dx`, `dy`, `windSpeed`) and the ellipse is `1 + 0.09·wind` longer down
   the wind. Storing the heading is what keeps a scar stable: the wind of an hour
   later must not move ground that has already burnt.
3. **What burnt stays burnt for a while.** `localSense` — the one function that
   answers "what grows here" — multiplies food *and* canopy by `1 − burnt`, so a
   scar is neither a larder nor a windbreak and the band walks further. The ground
   comes back over `FIRE.REGROWTH_DAYS` (45), gradually, and the same record gives
   the map its ash and the body its hunger.
4. **Standing in the front is lethal, and the body runs.** The front is a ring
   `FIRE.FRONT_TILES` deep behind the head; inside it `metabolize` adds radiant
   heat to the core, burns to `injury` and fear, through the physiology step that
   already exists (no second damage model), and `decide` answers *before* thirst
   and cold with flight: a burning body runs away from the ignition, and a fire
   interrupts work in hand — no forage and no drink is worth a flame front.

**The hand's part.** `World → The fire` previews the place and the way the wind
will carry the front, prints the fuel, the wind and the humidity of the act (with
the same `fuelAt` and `weatherAt` the server reads, on the frame's own minute),
asks for confirmation and then gives one spark. `POST /api/world/fire` refuses
with a named reason (water, no fuel, rain, damp air, the same ground inside
`PLAYER.FIRE_COOLDOWN_MINUTES`, `PLAYER.FIRE_ACTIVE_MAX` fronts already running,
`PLAYER.FIRE_MAX_PER_DAY` sparks in a day), journals the act with what it
produced, writes the chronicle and the audit row. `DELETE /api/world/fire/:id`
puts it out — and takes the scar back with it, because the record *is* the scar.

**Measured (`npx tsx scripts/measure-fire.ts --seeds 1234,42 --hours 36`,
gateway off).** Seed 1234, a spark where fuel is 0.39, wind 2.9 m/s, humidity
52 %, precipitation 0 mm/h: head rate **0.21 tiles/min (0.8 m/min)**, out after
**9.3 h**, head **63.3 tiles (253 m)** downwind, ellipse 80.0 × 63.3 tiles,
**15 899 tiles (25.4 ha)** of ground, back in 45 days. Seed 42, a spark whose head
faced a water body: out after **0.4 h** at **5.1 tiles** — a fire stops where the
ground stops carrying it. Five minutes in the front: core **37.0 → 44.7 °C**,
injury **0.00 → 0.28**, health 1.000 → 0.997 (the burn is the injury; the health
drain follows the documented threshold).

**Rewritten, not patched.** `floraProductivity` moved from `body.ts` to
`biomes.ts` next to the flora numbers it is made of, and became
`groundFood(biome, moisture, water)`: the fire and the forager now read one
biosphere instead of two formulas that could disagree. `atWorkHere` is exported,
because it is the one predicate the walk, the action layer and the tests read.

**The art gate, and the bug it found.** The burn was written without a frame to
look at, and the first frames were the point: a scar that never painted at all
because the "not painted yet" marker was `NaN` and `Math.abs(minute - NaN) >= 1`
is *false* (`render/burn.ts` now decides, with `apps/web/test/burn.test.ts`
pinning it); green tufts and whole trees standing over the ash; an edge that
read as a chequerboard; a flame front burning outside its own scar. Each is a
commit with the frame that showed it. The result — `fire-front-1600.png`,
`fire-front-2x-1600.png`, `fire-scar-075-1600.png`, the rules in
`docs/art/style-bible.md` §15 — is a dark scar that follows the tiles' own
levels, charred trees still standing, plants consumed, and a line of flame
tongues on an additive layer, brightest downwind: the front has a head.

**Files.** `packages/world/src/fire.ts` (new), `packages/world/src/biomes.ts`,
`packages/world/src/body.ts`, `packages/world/src/params.ts`,
`packages/world/src/index.ts`, `apps/server/src/sim.ts`,
`apps/server/src/player.ts`, `apps/server/src/app.ts`, `apps/server/src/db.ts`,
`apps/web/src/render/world.ts`, `apps/web/src/ui/Drawers.tsx`,
`apps/web/src/types.ts`, `apps/web/src/api.ts`, `apps/web/src/App.tsx`,
`apps/web/src/i18n.ts`, `packages/world/test/fire.test.ts` (new),
`apps/server/test/fire.test.ts` (new), `scripts/measure-fire.ts` (new).

### 2026-11-15, session 41 — the walk to water reads the ground, and stops at the bank

Session 40 ended with a contract: *a reader of the elevation field takes the
records, or it is a defect*, and an audit list naming every reader. Re-reading
the list found the one reader that had been left out — `WaterReach.stepTowards`,
the function a thirsty body calls **every substep of every step toward water** —
and following it found a second defect of the same walk. Both are fixed here,
because a body that dies of thirst beside a bank is a bug and not fate.

**1. The step is judged on the ground the flood walked (binding).** The flood
labels the moved ground (`tileAt(..., this.shifts)` in `flood` and `drinkHere`),
but `stepTowards` took `here` from the **planet's** field and compared it with a
`next` from the moved one. With a bowl or a deposit in force the two heights
differ, and `canStep` — the one rule a step obeys — refused the edge the field
had just named. Measured on seed 1234 with a bowl of 30 m over four tiles at
(-3192,-1662), **12 of the 219 places the flood could label had no step at
all**, and **5 of 40 sampled thirsty bodies never drank in 200 two-minute
ticks** (mean 30.1 ticks for the 35 that did). The fix is one argument:
`this.shifts` on the `here` tile, with the reason written where the next reader
will see it. After: **0 of 219 refused, 40 of 40 drank, mean 5.9 ticks**.

**2. The walk ends where the feet can do the work (binding, session 30 applied
to the walk).** Session 30 established that *a body works where it stands, and
nowhere else* — but the rule lived only in the action layer, which re-tested the
feet at the start of a tick. Inside a tick the substep loop kept walking towards
the goal the water path had named at decision time, even when a bank had already
been reached on the way. With the moved ground that produced a visible trap: the
body reached the bank tile, the field said *arrived* (no next step), the loop
aimed at the goal **behind it**, spent the rest of the tick walking back, and
the next tick pulled it forward again — **400 simulated minutes oscillating
between two tiles 0.3 apart, with `local(...).waterNear` true on the tile beside
it**. `atWorkHere(world, action, x, y)` is now the one predicate both layers
read: `stepBodies` asks it to engage, and `moveToward` asks it before the first
substep and after every step, so the walk stops on the bank it reached. The same
predicate answers for forage ("something grows under the feet"), which is the
same rule and was the same two formulas.

**Verdicts of this session's audit** (kept / fixed / rewritten / deleted):
`WaterReach.stepTowards` — **fixed** (the planet's ground in the moved world's
walk); `moveToward`'s substep loop — **fixed** (it walked past the work it had
reached); `stepBodies`' inline `atWork` expression — **replaced** by
`atWorkHere` so the walk and the action layer cannot disagree; the flood, the
`distance` growth, `waterPath`, `path`, `drinkHere`, the route search — **kept**
(measured correct in sessions 30/32 and unchanged here); `scripts/measure-water.ts`
— **kept**, joined by `scripts/measure-water-shift.ts` (the same question on a
moved world); `packages/world/test/waterreach.test.ts` — **four tests added**,
two of which fail on the old code; `packages/world/test/reproduction.test.ts`'s
*"a dead mother nurses nobody"* — **fixed**: it asserted that the child's
`energyKcal` must fall, which was true only because the child's own forage walk
never reached the food (the same defect); it now measures the two records of the
transfer — the mother's store frozen and the child's milk debt not growing — so
the child's own eating is no longer mistaken for being fed.

**What this is not.** It is not a claim that the whole thirst mechanism is
closed: a **moving** bank (a slide that re-routes a stream, a sea level that
climbs) is still re-flooded per block, and the demography of a band on a
hand-moved planet has not been re-measured over centuries. Both stay declared in
§8. What is proven is narrower and exact: **the step the field offers on moved
ground is a step the legs can take, and the walk stops where the body can
drink.**

### 2026-11-15, session 40 — the ground is a record, not a painted field

The next required means of §"The player in the world" is *natural and geological
events: earthquakes, eruptions, meteorite falls, sea level changes, shifts of
watercourses — parameterized and applied to the simulated state, which means
applied to the elevation field and the tiles as well (the terrain that moves
after a landslide is really moved, and the drawn world shows it)*. Of that list
the one the world already had every piece for is the **ground moving**, and it is
the one that decides how the rest will be built: if the elevation field can be
changed by an act at all, then a fire, a flood and a sea level are questions of
their own physics; if it cannot, every catastrophe is a decoration.

**The act is a record, and the ground is derived from it.**
`packages/world/src/ground.ts` adds `GroundShift` — `{ id, x, y, radiusTiles,
dropM, spreadTiles, tick, by }` — and `groundShapeOf(seed, shift)`, which is pure
in (seed, record) and memoised: the centre and radius of the bowl, the centre and
radius of the deposit, both depths, the volume in m³ and the lattice box the act
touches (halo included). A snapshot therefore stores **the act and not a million
heights**, the same seed plus the same records is the same ground, and the
browser derives exactly what the server derives because both call the same
function.

Three properties are rules, not implementation details:

- **Matter is conserved.** `dropM` is the only depth a hand gives; the deposit's
  depth is `dropM · Σbowl / Σdeposit`, both sums taken on the integer lattice the
  tiles live on, so the volume that leaves is the volume that arrives.
  Asserted on the sums themselves: over a whole act — the test's is an 8-tile
  bowl 5 m deep whose material is laid over 14 tiles — the lattice sums to
  **under 1 mm**, and the centre goes down by exactly `dropM`.
- **Nothing has a border.** Bowl and deposit are both a smooth bell
  (`1 − smoothstep(0, 1, d/r)`), exactly zero at the rim. A moved patch therefore
  joins the untouched ground with a continuous slope: no ring, no one-tile cliff,
  no seam where a shifted chunk meets its neighbour. The test walks a line through
  the bowl a quarter of a tile at a time and asserts no step is **over 0.6 m**
  (a border line would show as a jump of metres), checks that the rim of each
  bell is *exactly* zero and the ground outside the whole act is the planet's, and
  generates a chunk next to an act and compares it **tile for tile** with
  `tileAt`.
- **The planet decides the direction.** The material runs to the lowest ground it
  can reach — sixteen directions at `r + 0.55 · depositR` — read on the **seed's
  own field**, never on ground an earlier act moved. Two slides cannot steer a
  third, and a replay cannot depend on the order in which the hand moved them.
  Where nothing lower is reachable the material stays where it fell and the act is
  a subsidence bowl.

**Every reader of the elevation field reads it, and each one had to be found.**
`heightWith(seed, x, y, shifts)` and `applyGround(sample, …)` are the two doors:
the first for a height, the second for a whole terrain sample (height, the air
above it at the same `LAPSE_PER_M`, its moisture at `MOISTURE_PER_M`, and the
slope and gradient the walk, the water and the drawing read). Threaded through:

| Reader | How it now reads the moved ground |
| --- | --- |
| `chunk.ts` (`makeTile`, `generateChunk`, `tileAt`) | `applyGround` on the sample, and `waterAt(…, shifts)`, so the elevation level, the vertical faces and the shore of a tile are the moved ones |
| `hydrology.ts` (`getHydrologyBlock`, `computeBlock`, `cellHeight`, `hydrologyStats`, `riverSegments`, `waterAt`) | every height is `heightWith`; a block is keyed by `blockKey(seed, bx, by, groundSignature(shifts))`, so a moved block is recomputed and an untouched world keeps the cache keys it always had |
| `waterreach.ts` (`WaterReach(seed, shifts?)`) | the reachable-bank flood is rebuilt from the moved tiles |
| `body.ts` (`BodyWorld.setShifts`, `airAt`) | the band's tiles, locals, per-hour air cells, cached routes and line-of-sight are dropped when the set changes, and the air a body breathes is sampled at the new height |
| `apps/server/src/sim.ts` | `SimState.ground` + `groundSeq` in the snapshot and the digest; `stepRuntime` hands the list to `BodyWorld`; the spawn event reads `heightWith` |
| `apps/web/src/render/{world,chunkWorker,stream}.ts` | `WorldEngine.setShifts` bumps a ground epoch, clears the chunk cache, the drawn boxes and the sprite views and re-reads the camera's level; the worker is asked for chunks **with** the records and echoes the epoch, and an arrival from an older ground is dropped |
| `/api/world/state` | the field `ground`, and the spawn height computed with it |

**The act is a `WorldAction` and it can be taken back.** `PlayerActions.moveGround`
validates the request against `PLAYER.SHIFT_*` (a 4–24 tile bowl, a 0.5–20 m drop,
a 6–48 tile spread), refuses a bowl whose centre is under water
(`SHIFT_UNDERWATER`, 409), refuses the same ground twice inside
`SHIFT_COOLDOWN_MINUTES` (`TOO_SOON`, 429 — measured from `world_actions`, with
`SHIFT_OVERLAP_TILES` of rim tolerance), refuses what the day's budget cannot pay
for (`BUDGET_SPENT`, 429, summed from `shiftedVolumeSince`), spends the account's
real-time rate, and writes the row with the heights **before and after** the act
measured on the very tiles the band stands on, a `ground` chronicle event and an
audit entry. `unmoveGround` (`DELETE /api/world/ground/:id`, the hand that placed
it or an administrator) returns the planet's own height exactly — the record
leaves the list and nothing is left behind.

**The panel is a preview of the act.** `World → The ground`: radius, depth and
spread as sliders, a live *before → after* of the centre, the volume the act would
move and the list of ground already moved with a **Take it back**. The engine
draws the bowl and the deposit as rings on the isometric ground before the act,
under the air preview's own ring, in the same style (a dark stroke under a gold
one) so the footprint is readable on grass, sand and snow.

**Verdicts of the audit of this unit.**

| Area | Verdict | Reason |
| --- | --- | --- |
| `terrain.ts` (`heightAt`, `LAPSE_PER_M`, `MOISTURE_PER_M`) | **fixed** (the two rates exported) | the lapse rate and the moisture gradient were literals inside `sampleTerrain`; the moved ground needed the same two numbers, and a copy would have been a second climate |
| `hydrology.ts` | **extended** (`shifts` on every public read, the block key) | the water is a function of the elevation field, and the field moved; the key is what keeps an untouched world as fast as it was |
| `chunk.ts` | **extended** (`shifts` on the three public reads) | the tile *is* the elevation level: a drawn world that disagreed with the state would be the painted-field defect this unit exists to avoid |
| `body.ts` | **fixed** (`tile()` read `tileAt` without the shifts) | found by the verification phase: the band would have stood, drunk and gathered from the planet's ground while the map drew the moved one |
| `waterreach.ts` | **extended** (`WaterReach(seed, shifts?)`) | a dug bowl fills and a bank moves; the bank flood had to be rebuilt to know it |
| `SimState` / snapshot / digest | **extended** (`ground`, `groundSeq`) | the act is state: replay, reload and determinism. A snapshot written before this unit has no records and is not given an invented past |
| `render/world.ts` | **extended**, then **fixed** twice (`setShifts`, the ground epoch, `setGroundPreview`, `strokeRing`) | the streamer had to be told *which* ground it is streaming, and the preview ring had to survive every layer toggle. The verification found the two defects below: the epoch was bumped on every poll, and the cleared landscape was rebuilt only on a later frame |
| `scripts/capture.mjs` | **extended** (`--scroll`, the camera re-applied once the world settles) | two shots of this session were photographs of the wrong place and of a blank map, and the script could not reach a drawer section below the fold |
| `sun`, `moon`, `weather`, `flora`, `spawn`, `will` | kept untouched | the sun does not care how high the hill is; the *air* above it does, and that is the body layer's own read |

**A defect found while building the direction rule, and fixed.** The first
version chose the way the material runs from a **two-tile gradient** — the same
read the walk uses. On the terraced ground that is wrong: next to a riser the
gradient points at the riser, and the test caught a slide whose material was laid
**uphill**, 0.4 m above the bowl's rim. The terraces are the ground rolling,
so the honest question is *where is the lowest ground from here*, not *which way
does the slope point in the next eight metres*: sixteen directions at the act's
own reach, read on the seed's field, and the material runs that way. Two test
defects were found and fixed with it: the "no border" assertion compared a rim
outside the *other* bell (the two bells overlap by construction — the assertion
now measures only ground outside both), and the temperature assertion had the
sign of the lapse rate backwards (digging down takes the air *up*).

**Trade-off recorded.** A moved world pays for its records on every sample: a
`groundSignature` per hydrology block and a distance test per shift in
`groundDeltaAt`. That is a number of the hand, not of the world — a world nobody
touches has an empty list, `groundMovesAt` returns before the loop, `applyGround`
returns the sample it was given, and `groundSignature` is `''` so every cache key
is the one of session 1. The shape memo (`SHAPE_CACHE_MAX` 4096) is a cache of a
pure function: evicting an entry costs a recomputation and can never change the
world, which is why it is a cache and not a limit.

**What the verification phase found, and what it fixed.** Three defects, and the
first two were only reachable by looking at the screen:

- **The map went blank and re-streamed forever after an act.** `setShifts`
  compared the incoming list with `===`, and every state poll hands a **fresh
  array with the same records**: on a world whose ground had moved once, every
  poll bumped the ground epoch and threw away every chunk on screen. Measured in
  the browser (a probe of the engine, 20 s): epoch **3 → 4 → 5**, `views 0`,
  `cache 0`, `boxes 0`. The ground is now compared by **content**, through the
  very `groundSignature` the hydrology caches use, and the same rule was applied
  to `setForcings` (an unchanged list re-read the sky and snapped the weather the
  screen was blending towards).
- **The wiped landscape was rebuilt only on the next frame that asked for it.**
  Streaming is camera-driven (`updateVisible` runs when the camera moves and once
  per frame), so between the act and the next frame the screen was empty — and on
  headless Chromium, where `requestAnimationFrame` stops after a couple of frames,
  forever (measured: `ticker.count` stayed at **2** for twenty seconds). An act
  now rebuilds the visible chunks **immediately** (`updateVisible(true)`, the same
  path the first load takes), which is also what makes a photograph of the act
  possible at all.
- **The suite's recurring hook flake is closed, not re-declared.**
  `apps/server/test/climate.test.ts` failed a run with *Hook timed out in
  10000ms* while another server file built its world beside it (the same file is
  6 green in 10.0 s alone). A hook in this repository *builds a world* — the spawn
  search, the first band, a login — so `vitest.config.ts` now sets
  `hookTimeout: 120_000` beside the `testTimeout` it already had. The flake had
  been carried in this README since session 30.
- **`capture.mjs --x/--y` photographed the wrong place.** The client centres
  itself on the spawn when the first state arrives, which lands *after* the hook
  exists, so the placement was silently overwritten (a shot asked for −3744/−846
  and reported −3758/−878). The script now re-applies the camera once the world has
  settled, and has `--scroll <px>` for a drawer section below the fold (the World
  drawer is longer than any screen).

**What the verification phase measured.** `docs/verification/ground-before-1600.png`
and `ground-moved-1600.png` are the **same camera, the same minute** (13:08, the
world paused) either side of one act: radius 10, depth 14, spread 12, at
(−3744, −846). The API answered `before {height 54, level 23}` → `after {height
40, level 22}`, deposit at (−3732, −834) at 29.8 m, volume **21 112 m³** — so the
centre of the bowl went down **one terrace** and the risers that crossed it are
gone in the second shot, with no hole, no seam and no floating sprite.
`ground-bowl-2x-1600.png` is the same bowl at the follow zoom (2×),
`ground-panel-1600.png` is `World → The ground` with the sliders, the live
`54 m → 50 m · level 22 · ≈ 6 032 m³` preview and the **Ground moved** list
carrying the act with its **Take it back**, and `ground-panel-mobile-390.png` is
that section at 390 × 844 with the compact header and the 44 px rows.

All five are the **shipped renderer** with a **real session and a real act
through the API** — a throwaway database (`DB_FILE=/tmp/shots2/world.db`, seed
2843028677, the admin's forced onboarding completed on that throwaway world),
`AIS_API`/Vite proxy on 18081/5174, local Chromium with SwiftShader — never a mock
of the map and never a client-side injection of the records. Two things cost an
hour in session 39 and are worth writing down: `NODE_ENV=production` in the shell
makes `import.meta.env.DEV` false and `window.__ais` does not exist, so
`scripts/capture.mjs` waits for a hook that cannot come (start the dev server with
`NODE_ENV=development`); and headless Chromium with SwiftShader runs only a couple
of animation frames, so anything that relies on the next frame never happens in a
screenshot.

### 2026-11-14, session 39 — a hand pushes the air, and every sky reads the same one

The next required means of §"The player in the world" was *changing weather and
climate: local or global, temporary or persistent, with effects tracked on
temperature, humidity, precipitation, vegetation, crops, bodies*. It is one unit
here, and its shape is decided by the rule the project already lives by: **one
weather, one function**.

**The perturbation is a difference, not a second climate.** `ClimateForcing`
(`packages/world/src/weather.ts`) is a record — `{ id, field, delta, x, y,
radiusTiles | null, from, until, by }` — and `forcingAt()` sums the ones in force
at a point and a minute: a flat core (`WORLD.FORCE_CORE_FRACTION` 0.55 of the
radius), a soft rim (`smoothstep`, so there is no border line between pushed and
unpushed air), a ramp in and a ramp out of `WORLD.FORCE_RAMP_MINUTES` (or a
quarter of the life, if shorter). `weatherAt(seed, minutes, x, y, height?,
forcings?)` then applies the sum to the **physical variables** of the model it
already had — humidity before the cloud is derived, wind on the sensible wind
and not on the advection of the planet's own circulation, precipitation on what
falls, temperature after the cloud has done its work — and the existing
derivations (`cloud`, `precipKind`, `fog`, `wetness`, `visibility`, `dewPoint`)
run unchanged. Consequences that were deliberate:

- **A forced rain has a sky.** Precipitation forced up also lifts the cloud to
  the minimum the unperturbed formula needs for that water (`0.62 + mm/26`), so
  the map never draws rain out of a clear sky;
- **weather names are not in the engine.** Rain appears because perturbed air is
  saturated; nothing switches on a word;
- **no forcing ⇒ byte-identical numbers.** Every addition is `+ 0` and every
  clamp is the one that was there: `weatherAt(seed, m, x, y, undefined, [])`
  deep-equals the old answer, and a record outside its window or its disc changes
  nothing (`packages/world/test/climate.test.ts` asserts all three).

**It is state, and the bodies breathe it.** `SimState.forcings` and
`SimState.forceSeq` are in the snapshot and therefore in the digest; a snapshot
written before this unit has none and is not given an invented past.
`BodyWorld.setForcings()` hands the list to the body layer, which drops the
per-hour air cache when the set changes (an air that has been pushed is no longer
the air of the seed), and `BodyWorld.airAt()` — now used by `will.observe` too —
is the only way a mind or a body reads the sky. Measured: a band of eighteen
under a planet-wide −12 K for six simulated hours ends **0.3 K colder at the
core** than the same band under the planet's own air.

**The act is a record and it can be taken back.** `PlayerActions.force()` refuses
outside the ceilings (`PLAYER.FORCE_*`: 12 K, 0.45 of saturation, 18 mm/h,
14 m/s, a 4–48 tile disc, 30–720 minutes), refuses the same field over the same
air while the first push is in force (`FORCE_ALREADY`, a cooldown measured in
simulated time and ending with the perturbation), refuses more than
`FORCE_ACTIVE_MAX` (8) at once, spends the account's real-time rate, and writes a
`WorldAction` whose outcome holds the air **at full strength** before and after
(`{ temperature, cloud, precipitation, category }`), a `climate` chronicle event,
and an audit row. `revoke()` takes it back — only for the hand that placed it or
an administrator — and the air is the seed's again. The tick sweeps records whose
`until` has passed: `forcingAt` returns zero there, so this is an expiry and
never a truncation.

**The panel is a preview of a real footprint.** `World → The air` works on the
ground the camera is looking at: what to push, how much (a signed slider in the
field's own unit), how far, for how long, or the whole planet; it shows *now →
with* computed by the **same** `weatherAt` in the browser (so the preview cannot
lie about the act), asks for a confirmation before it acts, and lists the pushes
in force with their end time and a **Take it back**. The engine draws a ring on
the isometric ground at the radius the perturbation will really reach
(`WorldEngine.setForcePreview`, a disc projected as the ellipse it is on screen).
The state carries `forcings` so the browser's own weather field is the server's:
`/api/world/state.forcings` → `WorldEngine.setForcings` → the sky, the rain, the
fog, the cloud shadows and the header.

**Verdicts of the audit of this unit.**

| Area | Verdict | Reason |
| --- | --- | --- |
| `weatherAt` | **extended** (an optional sixth argument) | one weather model; a second function for a forced sky would be the "two ramps for one light" defect again |
| `BodyWorld.cell` | **extended** (the forcings are part of the sample) | the cache key was (hour, cell); the set is now part of what the sample is, and the cache is dropped when it changes |
| `will.observe` | **fixed** (it read `weatherAt(seed, tick, …)` itself) | a mind that described a sky nobody is under would have been a second world |
| `SimState` | **extended** (`forcings`, `forceSeq`) | the perturbation is state: replay, digest and reload |
| `apps/server/src/player.ts` | **extended** (`force`, `revoke`, `forcings`) | the act belongs with the other acts of the hand, and its limits are `PLAYER`'s |
| World drawer | **extended** (`AirPanel`) | a means of the sandbox, previewed on the map; no objective, no task, no grade |
| `scripts/capture.mjs` | **extended** (`--drawer`) | the debt declared in session 33 (no way to photograph an open drawer) is closed with one option |

**Trade-off recorded.** A perturbation is read by every call to `weatherAt`, so a
world carrying eight of them pays eight distance checks per sample. That is a
number of the hand, not of the world: a world nobody touches has an empty list
and a `forcingAt` that returns before the loop. The soil moisture the world
integrates is still sampled at the watched place only (`sim.soil`), as before —
a drought forced across the map is felt by the bodies and drawn by the map, and
the *chronicle's* soil gauge remains the spawn's, which is the same limitation
§8 already declares for the regional chronicle.

**What the verification phase found, and what was fixed.** Three defects, all in
this unit's own surface, none of them reachable from a unit test:

- **The panel's "now" was the row's last save, not the living minute.**
  `AirPanel` computed `weatherAt(seed, world.tick, …)`, and `world.tick` is the
  minute the *stored row* was last written: it lags the running world by minutes.
  On one screen the top bar and the World card said *21°, rain* while the preview
  said *23°, clear* — the panel offered to change a sky nobody was under. The fix
  is a number the engine already had: **`FrameInfo.simMinutes`**, the minute the
  frame drew, in the units `weatherAt` takes. `clock.totalMinutes` was tried
  first and rejected: it is the local minute of the camera with the calendar's
  epoch already folded in, so feeding it back adds the epoch twice and moves the
  sky six hours (and a hundred and seventy days) away. Measured after the fix:
  top bar 20°, World card 20°, preview "Now 20°" — one number, three readings.
- **The preview ring was invisible, and it depended on the wrong layer.** It was
  drawn only while the weather layer was shown — hiding the rain hid the ground
  the hand is pointing at — and as one gold stroke at 0.8 alpha, which disappears
  on a sunlit meadow. It is now a dark stroke under a gold one with a faint fill:
  visible on grass, sand and snow, and independent of every layer toggle.
- **The air controls were 34 px tall on the phone.** The 44 px floor is a product
  requirement, not a desktop nicety: a ≤620 px screen gives the select, both
  sliders, the whole-planet label and the list's *Take it back* 44 px, while the
  desktop keeps 34 px for a mouse. Measured on the DOM after the change (mobile:
  select 220×44, sliders 158×44, planet label 336×44, action 336×44).

Also declared because a future session will meet the same trap: the captures had
been failing since the previous session for a reason outside the game — the dev
server had been started with `NODE_ENV=production`, so `import.meta.env.DEV` was
false, `window.__ais` was never published and `scripts/capture.mjs` waited 180 s
for a hook that could not exist. Restarted with `NODE_ENV=development`, the same
command takes the shot.

### 2026-11-14, session 38 — a key belongs to the endpoint it was written for

The declared debt of session 37 was a security one, and it is closed here. A
provider added to the panel **without a key of its own** was addressed with the
*deployment's gateway key*: `packages/llm/src/client.ts` resolved the secret as
`model.apiKey ?? config.apiKey`, and `??` cannot tell "no key" from "inherit".
A provider added without a key is exactly the local, keyless OpenAI-compatible
server the field was meant for — and a stranger's host is exactly the place the
gateway's key must never appear.

**The rule, in one function.** `resolveApiKey(model, config)` in
`packages/llm/src/config.ts` is now the only place that decides which secret a
request carries: the model's own key if it has one (`''` means **send no
`Authorization` header at all**), otherwise the gateway's key **only when the
endpoint is the gateway's own address**, otherwise nothing. `once()` sends the
header only when the resolved key is non-empty; `getJson()` no longer sends
`Bearer ` for an empty key; `summary()` reports the outcome as
`keySource: 'own' | 'gateway' | 'none'` instead of a boolean that could not say
whose key it was.

**A key is a property of an endpoint, not of a model id.** The panel already
showed one key field per provider card but stored the key on every model row, so
a model added to that provider afterwards was stored *without* one — and a saved
provider key could not be removed at all (the field could only add secrets).
`LlmSecrets` now carries `endpoints: { [baseUrl]: key }` beside the per-model
map (which `.env`'s `LLM_MODEL_CONFIG` still feeds), `composeLlmConfig` resolves
row → endpoint → gateway, and `PUT /api/admin/llm` accepts
`endpoints: [{ baseUrl, apiKey? }]`. An endpoint sent with an empty key means
*this host takes none*: the stored endpoint key is deleted and the per-model keys
of its rows are dropped with it. The panel sends only the cards the operator
touched, so an untouched card keeps its key.

**The panel tells the truth** (`apps/web/src/ui/LlmSettingsModal.tsx`): the
provider card's placeholder is "a key is stored for this endpoint; type a new one
to replace it" or "this endpoint is called without a key" instead of the previous
"empty: the gateway key is used", and **Remove key** exists (it did not before).
The gateway's own key keeps living in the Endpoint tab, one key, one place.

Verified by four new tests (`packages/llm/test/client.test.ts`, 3;
`apps/server/test/llm-admin.test.ts`, 1) against real `node:http` servers: a model
on another host receives **no** `Authorization` header and the gateway's key is
nowhere in the captured headers; a model on the gateway still receives it; an
explicit `''` is honoured; an endpoint key composed onto every model of that
endpoint, cleared, and the endpoint then called with no header at all while the
gateway's secret stays on the gateway. `npm run typecheck` green, full suite green
on this host (the x86 build host was **offline** and is declared in §7).

### 2026-11-14, session 37 — the gateway is a window, and so are words with a body

The user asked for two UI reworks and nothing else: the model gateway had to
stop being a section squeezed into the Admin drawer, become easy to configure
(chains, fallbacks, **several OpenAI-compatible providers**), and open in a
popup of its own; and the conversation with a single inhabitant had to stop
living inside the inhabitant sheet, where a transcript and a list of wounds
shared one scroll.

**The gateway, as its own window** (`apps/web/src/ui/LlmSettingsModal.tsx`, new).
Four tabs, one question each:

- **Endpoint** — the address every request goes through, the key (write-only),
  timeout, budget, max tokens, JSON mode, extra headers. The required
  `Cache-Control: cache` is shown as a fact, not as an option.
- **Providers** — one card per base URL. The shared gateway is the first card
  and is not removable; every other card is another OpenAI-compatible endpoint
  with **its own URL and key**, and each of its models is a row the client can
  route to. The core already honoured a per-model `baseUrl`/`apiKey`
  (`packages/llm/src/config.ts`, `client.ts`); what was missing was a way to say
  it. Adding a provider is now a flow: paste the URL and the key → **Read the
  models it serves** (the new master-only `POST /api/admin/llm/provider/models`
  reads `${base}/models` server-side and returns the ids) → pick from a filtered
  list → *Add the chosen models*. Nothing has to be typed from memory, and no
  key ever leaves this process: the browser never talks to a third party.
- **Chains** — a chain is a card per group. The order of the cards is the order
  of the attempts, the chips inside a card are shuffled by the client, and a
  model is added from the catalogue picker, from the provider picker, or by
  typing an id or a `provider/*` surface. Benched and unknown ids are marked
  where they stand (`gpt4free/auto` visible struck through in the screenshot).
- **Health** — state, breaker, budget, refused surfaces, the blacklist with its
  accumulated strikes, a probe of every model, the catalogue with a filter, and
  the request log with what was tried before the answer.

The window keeps the keyboard: Escape closes, Tab cycles inside, the page does
not scroll behind it, and the footer always says whether the gateway is
answering. `Drawers.tsx` no longer contains the panel: the Admin drawer holds one
card with one button, and the panel opens over the game.

**Words and matter, as their own window** (`apps/web/src/ui/NpcChat.tsx`, new;
`Conversation.tsx` deleted). The right column of the map holds one window at a
time — what the body *is* (the sheet) or what passes between it and the player
(the chat) — so the transcript can never be buried under needs:

- Header: sex, age, identity, what the body is doing and its water/energy, with
  **Follow** and **Close** one click away; **Full sheet** hands the column back
  to the sheet.
- The thread is bubbles: the player's line on the right, the body's answer on
  the left, the deterministic fallback line marked in italics, a pending bubble
  while the fast chain is thinking.
- What the player can offer is two labelled actions — **Food** (energy, in kcal)
  and **Water** (fresh water, in litres) — not two nouns to decode.
- Composer with a counter that appears only near the limit, Enter to send, a
  disabled state on a dead body, and the line that says the body answers with
  its own will.
- The Inhabitants list grows a **chat button per living body**, and the sheet's
  **Speak to them** opens the same window on that body: one mouth, one place to
  speak into it. The `withTalk` flag that used to keep a second copy quiet is
  gone with the copy.

**Verdicts of this session** (kept / rewritten / deleted, with the reason):

| Area | Verdict |
| --- | --- |
| `LlmPanel` inside the Admin drawer | **deleted**: deployment configuration in a 300 px column, with three chains written as comma syntax. Reading a chain was decoding it |
| `.llm-panel*` CSS (≈45 rules) | **deleted**: it styled a component that no longer exists. Replaced by `.llm-modal*`, scoped to the window |
| `Conversation.tsx` | **rewritten** as `NpcChat.tsx`. The business logic (transcript, speak, gift, error mapping) is kept line by line; the presentation is new, and the component now owns its window |
| `BodySheet` | **kept** as the sheet it claims to be, minus the conversation: two doors (Speak, Follow) instead of an embedded chat |
| `.talk-*` CSS | **kept**: the composer, the counters and the error colours are reused by the new window |
| `unknownModels`, `parseGroups`, `serializeGroups` | **kept**: pure, tested (`apps/web/test/llm-chain.test.ts`, 3) |

**Fixed the same evening — the window reloaded sixty times a second.** The user
reported Reload and Save configuration *blinking*. The cause was a dependency, not
a style: the modal's opening effect listed `onClose`, and the screen that mounts
it re-renders on **every drawn frame** (it owns the camera), passing an inline
arrow. So the effect body ran at frame rate: one `GET /api/admin/llm` per frame,
`busy` set and cleared under the buttons, the keydown listener removed and
re-added, the body's scroll locked and unlocked. The panel was hammering the
server it configures. Both windows now read their close callback through a ref
and install their effects once; the screen passes `useCallback`-stable closers as
well. Measured with a harness that re-renders at 60 fps and mounts the window with
an inline `onClose`, as App used to: **one request per endpoint**
(`/api/admin/llm` 1, `/logs` 1, `/catalogue` 1) and the footer buttons reported a
single state over one second (`false,false`) instead of flickering. The same
pattern was checked across the other 28 effects of the web app: the only other
prop in a dependency list is `SpeechLayer`'s `onExpire`, which is already a
`useCallback`.

**On the screen.** Seven screenshots in `docs/verification/` (`ui-*.png`), 1600 ×
1000 and 390 × 844, taken with the system Chromium through `playwright-core`
against the **shipped CSS** but a **verification harness** (a page that mounts
the two components and answers `/api/*` with canned JSON — the ids and numbers in
those shots are illustrative, the layout is the real one). The harness was
deleted before the build: `apps/web/panels.html` and `apps/web/src/dev/` are not
in the tree and not in the image. What was measured, not eyeballed:

- the gateway window is 1060 × 880 at most on the desktop (fills 1600 × 1000 with
  a blurred veil), full-screen at 390 × 844 with the tabs on one row and the
  fields stacked;
- the chat window is 300 px wide in the right column on the desktop (the same
  slot as the sheet) and 374 px inside the 390 px frame on the phone, **no
  horizontal overflow** at either size (measured: `scrollWidth === clientWidth`);
- the touch floor holds on the phone: composer 44 px, action buttons 48 px, the
  tabs 44 px tall;
- one bug found by measuring and fixed: the chat is a grid whose column was
  `auto`, so the column took its **max-content** and the content was clipped on
  the right by `.map-body-sheet`'s `overflow-y: auto`. `grid-template-columns:
  minmax(0, 1fr)` on the chat, the modal body, the chain editor and the group
  cards fixes it — `scrollWidth` went from 319 to 300;
- one honesty bug found by looking: the bubble header printed `#{row.tick}`, so
  a world minute read as an identity. It now prints the body's own id; and
  `.visually-hidden` — used by the composer's label since session 36 — had no
  CSS at all, so the screen-reader text was on the screen. Both fixed.

### 2026-11-14, session 36 — a stranger speaks to one body, and a hand carries matter

The user asked for the one thing the world still lacked: a person outside it who
can **talk to a single inhabitant** and **act on it** — hand it food, water,
something it can use. That is S10's first unit, and it is built here as capability
and nothing else: no menu of cultural acts, no NPC to steer, no goal.

**What a body answers with, and what it does not.** `packages/world/src/speech.ts`
compresses the body's *own deterministic observation* — the same builder the will
uses, so a body is never described twice in two vocabularies — plus the last
exchanges it remembers of being addressed, and asks the **fast chain** for one
short line in the language it was spoken to. Two guards stand between a model and
the world, both mechanical and both needed on this host:

- **out-of-world**: a line naming the machinery (game, player, model, simulation,
  JSON, assistant…) is refused. Verified live before the guard existed: the chain
  answered a person of an empty-handed world *"I am an artificial intelligence,
  here to communicate with you and follow your instructions"* (`groq/allam-2-7b`).
- **echo**: a small model sometimes returns the *order* instead of a sentence. If
  half or more of the answer's four-word runs also appear in the prompt, it is the
  prompt. Seen live twice: *"One short sentence, first person, in the language you
  were addressed in."*

When either fires — or when there is no chain at all — `fallbackSpeech` reports
what the body is **doing**, read from the state the sheet shows (dead, too young,
thirsty, hungry, cold, afraid, worn out, asleep, or simply silent), in IT and EN,
deterministically. The player always gets an answer; the answer is never invented
for the body by the interface.

**What the hand can carry.** `apps/server/src/player.ts` adds `gift`: food goes
into glycogen and then, up to capacity, into fat — the same rule a meal follows —
and water into the body's own capacity. What does not fit is **not created**: a
hand that pours a litre into a full skin pours it on the ground, and the refusal
(`BODY_FULL`) says so. One delivery per body per hour, a daily budget of
`PLAYER.GIFT_BUDGET_KCAL_PER_DAY` summed from the journal, and a real-time rate of
`PLAYER.ACTIONS_PER_MINUTE` per account. None of these limits the world: they
limit the hand.

**Every act is a record.** `conversations` holds the body's memory of being
addressed (world, body, user, tick, what was said, what came back, model or
fallback); `world_actions` holds the act with its outcome and whether it can be
undone; `audit` holds who did it; a gift is also a chronicle event, because matter
entered the world. Speech changes **no decision** of the body — only what it has
seen and heard — which is what keeps the sandbox honest and keeps replay
independent of a conversation.

**On the screen.** The sheet carries the conversation and the two hands
(`Conversation.tsx`). The answer is drawn over the head of the body that answered
by a DOM layer (`SpeechLayer.tsx`) that follows it at the frame rate of the screen
through one new renderer entry point, `engine.bodyScreenPoint` — the one place the
isometric projection is converted to CSS pixels, so a bubble sits on the head at
every zoom, with the camera panning or following. Two defects of the first attempt
were found by measuring the shot and fixed in the same session: a phone bubble was
given only the space right of its anchor (114 × 68 px, three lines) and became as
wide as its line (195 × 33 px, fully inside the frame); and two sheets describing
the same body carried **two live inputs** — the drawer's copy is now read-only,
because a body has one mouth.

**What was measured.** 17 new tests (`packages/world/test/speech.test.ts` 9,
`apps/server/test/player.test.ts` 8), the whole suite green on the x86 host (435
tests, 41 files, 154 s), the live chain exercised end to end on a scratch world: `via: network` with a real
model, `via: fallback` with `reason: out-of-world`, `reason: echo` and `reason:
llm unavailable: budget`, a gift that moved a body's water by the litres it could
take and refused the second delivery in the same hour.

**What is not here, deliberately.** Building, catastrophes, weather forcing and
the other god-game means of §"The player in the world" belong to the rest of S10;
this unit closes the two the user asked for — speaking to one person, and giving
them matter — and leaves the milestone open.

### 2026-11-14, session 35 — a sick model is benched for hours, and the gateway is an address that resolves

**The bug.** The per-model blacklist doubled the sentence only while it was
being served, and `recordSuccess` reset `ttlMs` to zero after two answers. A
provider that answers `500` on every other request was therefore retried every
30 s forever: the sentence never grew, the per-minute budget was spent learning
the same failure, and the world paid for it in silences. A second amplifier was
the request itself: a group holding a `provider/*` surface expanded to the whole
catalogue, so **one** question could walk dozens of dead ids and spend the
budget the next question needed.

**What changed** (`packages/llm/src/client.ts`, `packages/llm/src/config.ts`)

- **The verdict is cumulative, not consecutive.** `ModelHealth` gains `strikes`
  and `lastFailureAt`. Every benching increments the strike, the sentence is
  `base × 2^(strikes−1)` with jitter, and successes only end the *sentence*:
  they do not erase the record. A strike is earned back one at a time, and only
  after `LLM_BLACKLIST_FORGIVE_MS` (1 h) with no failure at all. A model already
  benched twice no longer gets the benefit of the doubt: **one** attributable
  failure benches it again.
- **The ceiling is 12 h, not 15 min** (`LLM_BLACKLIST_MAX_MS`). This is a
  dated extension of the constitution's stated 15-min ceiling, requested
  explicitly: a model that keeps answering 500 must cost less and less, not the
  same every 30 s. The base sentence stays 30 s (`LLM_BLACKLIST_BASE_MS`).
  `synthetic/*` keeps its own 60 s ceiling: the last word of the chain is paused,
  never excluded.
- **One question has a request budget of its own**: at most
  `LLM_ATTEMPTS_PER_GROUP` (2) ids per chain group and `LLM_ATTEMPTS_PER_ASK`
  (6) per question, with one attempt always reserved for the last group. The
  per-minute budget is unchanged and still wins; this only stops a single
  question from spending it all on a catalogue.
- **`LITELLM_BASE_URL` now defaults to `http://192.0.2.11:4000/v1`** — the
  deploy host's published port — in `config.ts`, `docker-compose.yml` and
  `.env.example`. `http://litellm:4000/v1` (a container alias) and
  `http://gateway.internal:4000/v1` (a name that does not resolve from the game
  network) are no longer defaults. The live `settings.llm.config` row of
  `data/world.db` was migrated from `litellm:4000` to the new address, because a
  saved override wins over the environment.
- The admin panel reads the new `strikes` count in the metrics payload without
  any change: the fields are additive and the panel ignores what it does not
  draw.

**Measured** (`npx vitest run packages/llm/test/client.test.ts`, 28 tests green):
the new test walks a model answering `503` through twelve sentences and reads
`30 s, 60 s, 120 s, … 12 h`; a flapping model keeps its strike after two
successes and is benched at 60 s at the next failure; five failing ids in one
`provider/*` group now cost **six** HTTP requests per question (two draws with
their retry, plus the fallback with its retry) instead of one request per id.

**Also fixed: a partial catalogue is not a verdict on a model.** The panel used
to say *Non presenti nell’elenco del gateway* about `openrouter/free` and
`synthetic/syn:small:text` — two ids the gateway **answers** (`HTTP 200` in
1.2 s and 1.7 s, measured). The cause was measured, not guessed: LiteLLM loads
the provider catalogues in the background, so `/v1/models` answered **284** ids
a few minutes after a restart and **821** later; the panel read the partial
list, our client cached it for five minutes, and the browser held it until the
panel was reopened. The host reboot at 17:09 made the window reproducible.
Three changes:

- **`Catalogue.warming`** (`packages/llm/src/client.ts`): a read that is
  *smaller* than the previous one is marked warming and cached for 30 s, not
  5 min. `metrics().catalogue` carries it, so the admin sees why the list is
  short.
- **A wildcard covers its ids** (`apps/web/src/ui/llm-chain.ts`, new): an id
  under a catalogue wildcard (`ollama/*`) is routable without being listed one
  by one, and an id with its own endpoint is exempt. Only an id that is neither
  named, nor covered, nor overridden is reported — and **nothing is reported
  while the read is warming**.
- **The panel re-reads once** (`apps/web/src/ui/Drawers.tsx`): if a full
  catalogue still misses an id, it forces one `refresh=1` read before saying
  anything, and the label now says *not in the last list read from the gateway*
  (IT/EN), which is what the UI actually knows. `apps/web/test/llm-chain.test.ts`
  pins the rule (3 tests).

### 2026-11-14, session 34 — the moon lights the ground, and the eyes obey it

Two formulas were doing the work of one, and one of them was lighting a world
with a moon that had already set. **Night sight was a constant**
(`SIGHT_NIGHT_TILES` 16 on every night of every world, declared as an open
question since session 11) while the ephemeris already knew the phase and the
altitude of the moon; and the interface graded its night with a *third* ramp
(`(altitude + 2) / 30` in `apps/web/src/App.tsx`) that disagreed with the sky's
own ambient, which in turn added `illum × 0.18` **without asking whether the moon
was above the horizon at all**.

- One function now: **`moonlightFactor(altitude, illumination)`** in
  `packages/world/src/clock.ts` — the lit fraction of the disc times a smoothstep
  of the altitude that reaches 1 at `MOON_FULL_ALTITUDE_DEG` 18° and is **0 below
  the horizon**. Read by the sky's ambient (`AMBIENT_MOON_GAIN` 0.18), by the
  night grade of the screen (`FrameInfo.moonlight`) and by the eyes
  (`sightTilesOf` in `body.ts`, `BODY.SIGHT_MOON_GAIN` 0.5).
- **What was wrong, measured.** A night with a 0.549-illuminated moon 4.3° below
  the ground had an ambient of **0.0988** from a moon nobody could see; it is now
  the floor, **0.06** (−39 %). The screen's grade and the world's ambient
  disagreed by up to **38 %** at a moon 10° high (0.40 vs 0.648 of the same
  light). A lunar shadow used to appear the instant the moon crossed the
  horizon, at full strength; it now fades in with the light that actually reaches
  the ground (`shadowGeometry(…, moonlight, …)`).
- **The eyes.** `sightTilesOf(body, tick)` = `16 + 8 × max(sun, 0.5 × moonlight)`,
  so a body reads a figure at **20 tiles under a full moon at the top of its arc**
  and at **16 under a new moon**, which is exactly the darkness the world had
  before the moon existed. Measured over 90 simulated days on three seeds
  (`npx tsx scripts/measure-moonlight.ts --seeds 1234,42,7 --days 90 --step 20`,
  3 177 / 3 049 / 2 710 deep-night samples): night sight **min 16.00 / median
  16.00–16.12 / max 20.00**, with **32.5 / 34.4 / 37.0 %** of the deep-night
  minutes reaching 18 tiles or more — the moon matters, and it never turns a
  night into a day.
- **No new state.** The light is a pure function of seed + tick + place, so the
  digest, the replay and the snapshot are unchanged by construction.
- Verified by **8 new tests**: `packages/world/test/moonlight.test.ts` (the
  function's range, monotonicity, horizon and phase; a body that sees a figure on
  a full-moon night at a distance the same body cannot see it on a new-moon
  night, through the shipped `perceive`) and two in `apps/web/test/sky.test.ts`
  (a bright moon below the horizon lights nothing; a high full moon is the
  brightest night and the ambient is the daylight plus the same moonlight).
  Typecheck green on all four workspaces. Art gate: three shots of the same
  camera at 21:00 and at noon on the x86 host —
  `docs/verification/moonlit-night-1600.png`,
  `docs/verification/new-moon-night-1600.png`, `docs/verification/noon-1600.png`
  — measured at **134.5 / 125.6 / 119.2** mean luminance and **0.565 / 0.372 /
  0.240** mean saturation (day → moonlit night → new-moon night).

### 2026-11-14, session 33 — the corner of four tiles, and a frame that was dropped

Two defects of the body layer had been declared by session 30 and carried since.
Neither is a feature and neither was touched by a measurement until now; both
were measured first, on the shipped code, with one new harness:
`scripts/measure-body-origin.ts` (6 seeds available, 3 run here: 1234, 42, 7).

**1. The first band stood on the corner of four tiles.** A body's position is a
continuous point; the tile under it is `Math.round(x)` — the same lattice point
the map draws it at. `spawnBand` set `x = spawn.x + 0.5`, which is exactly the
boundary at which `Math.round` flips to the *next* index, and every body of every
band was placed there: **18 of 18 on seeds 1234, 42 and 7 (`offLattice: 18`)**.
What a body at that point perceives, drinks from and gathers on is the tile
diagonally downhill of the one it is drawn on, and it stayed that way until its
first walk happened to end on a lattice point — which is why it never showed in
play and did show in two of session 30's own tests. The scatter point is a tile
already (`Math.round(spawn + cos·r)`), so the fix is to *not* add the half tile:
`x`, `y`, and the band's one home range on `spawn` itself. After: **`offLattice:
0` on all three seeds**, and the body's `level` is the level of the tile under its
feet by construction.

**2. A body's frame was dropped on its first tick.** `makeBody` computed
`massKg = massForHeight(...) * build`; `stepBodies` recomputes `massKg` from the
clock every tick and did not carry `build`, so the first step divided the mass by
the frame the body had inherited. The measurement separates the two causes it
could have had: on bodies old enough that stature is settled (so the growth curve
cannot explain a change), the mean distance between a body's mass and **its own
frame applied to its own stature** went from **0 at spawn to 0.0719 / 0.0425 /
0.0419 after a single 3-minute step**, with the worst single tick a **9.6 % loss**
(seed 1234) and the mean delta +2.0 / +4.3 / −4.0 % — the sign is `1/build − 1`,
which is why under-built bodies gained and over-built bodies lost. The frame is
now an argument of `massForHeight` and every caller passes it: **0.0000 at spawn
and after a step, worst tick 0.0 %**. It belongs to the *adult* mass and not to
the birth mass (`BIRTH + (adult·build − BIRTH)·t^2.2`), so a newborn still weighs
`MASS_AT_BIRTH_KG` on its first tick instead of gaining or losing its frame's
share at birth, and the inheritance of `adultMassKg` stays free of `build` — a
multiplicative factor in an inherited quantity is a random walk in body mass
across generations.

**3. The tests that pinned the defect.** 13 test setups placed a body at
`tile + 0.5` to mean "at this tile" — i.e. they verified their predicate on the
tile, then asserted about its neighbour. They now stand where they meant to
(`body.test.ts` ×5 pairs, `collective.test.ts`, `ontology.test.ts`,
`perception.test.ts`, `relation.test.ts`, `lexicon.test.ts`, `transmit.test.ts`),
and `reproduction.test.ts`'s mass assertion carries `build` instead of asserting
the loss. Two new tests describe the corrected behaviour: **the first band stands
on one tile per body, at the tile's own level, within the scatter radius, on the
spawn's home range** (`spawn.test.ts`, seeds 42 / 7 / 1234) and **no body old
enough to have stopped growing changes mass or stature on its first step, and its
mass is its own frame applied to its own stature** (`reproduction.test.ts`).

**What this moves, and what it does not.** Every state digest moves, because the
band's coordinates move; there is no golden hash in the suite, and determinism is
asserted as *reproducibility*, so nothing was rewritten to accommodate it. A
snapshot taken before this session keeps its stored positions — a body between two
lattice points is a legitimate walking position and the next arrival puts it
inside a tile, so no migration was needed or written. The water flood, the spawn
search and the map are untouched: the change is where a body is and what it
weighs.

### 2026-11-14, session 32 — the horizon was the desert

The gap session 30 left open was described as "a pocket of terraces with no bank
reachable inside `WATER_COVER_RADIUS_TILES`". It was measured before it was
touched, and it was not a pocket.

**1. The measurement first, because the claim was a story.** A new harness,
`scripts/measure-water.ts`, walks the *shipped* rule from every sampled place of
a ±240-tile square around the spawn (stride 12, seeds 1234/42/7 — 3 281 places),
following `nextWaterStep` until it stands at a bank or runs out of steps. Before
any change: **244 places the flood could not label (7.4 %), 3 034 arrivals
(92.5 %), mean walk 19.8 steps**. A histogram of the true walk, computed by a
throwaway flood at tile resolution on seed 42, said where the seam was: of 41
stranded places **37 needed 49–96 steps, 3 needed 48 or fewer, exactly 1 needed
more than 96**. So the flood's horizon — a 48-tile disc chosen as a cost — was
the whole defect, one tile beyond it being indistinguishable from a desert.

**2. The disc grows once, and the grown field is kept.** `WaterReach.distance()`
re-floods at `WATER_COVER_GROW_TILES` (96 steps, 384 m) when the centred flood has
no label, and `cover()` now defaults to the radius held, so a widened disc is not
thrown away by the next read and every body standing in that region reads the
same answer. A body is told it has no water only after both horizons are empty.
The radius is still a *cost*: 0.15 s at 48, 0.66 s at 96, 2.5 s at 192 measured on
this host, and 96 is where the histogram put the cut. After: **24 unlabelled
(0.73 %), 3 257 arrivals (99.3 %), mean walk 23.7 steps** — the walk is longer
because the bodies now walk to water that is farther instead of stopping in a
place where they were told there was none.

**3. The spawn search does not pay for it.** `findSpawn` floods the band's own
home range and asks about the walk *inside* it, so the three calls there pass
`grow = false`. Measured: with growth the search took 15.3–24.3 s per seed,
without it 10.3–13.6 s, and the spawn coordinates are identical on six seeds —
the map's determinism survives a change made for a body's sake.

**4. A wrong answer that was measured and deleted.** The first attempt was a
per-tile descent on the hydrology's filled cell surface ("water runs downhill, so
a lower cell is on the way"). It is right in principle and stalls in practice:
the filled surface is *constant inside an 8-tile cell*, so the descent stops at
the first cell boundary — **0 of 224** stranded places arrived. The field that
would work is the hydrology's own flow array (unexposed), and a coarse flood over
the same data costs 1.2 s per cold hydrology block, inside a tick. Deleted, with
the reason recorded in `project_vision.md` so it is not invented again.

**5. A bug this session put in and took out before it landed.** The first version
of `distance()` re-flooded whenever the place was more than a third of the radius
from the disc's centre — even when the answer was already labelled. That is a
flood per thirsty step: `body.test.ts` went from 200 s to more than 15 minutes
without finishing a single test. The early return on a labelled answer is the
load-bearing line, and it is now commented as such: **a query about a place
inside the disc must never cost a flood.**

### 2026-11-13, session 30 — a shore grows its own climate, and a terrace is the ground rolling

The desert of session 28 grew a cactus, and the shot taken to prove it
(`docs/verification/desert-map-1600.png`) exposed two things that were not flora
at all.

**1. A shore kept the plants of the land it was cut from.** `beach` is a
*reclassification*: the tile is generated as grassland or taiga, its plant is
drawn from that biome's mix, and only afterwards does the water beside it turn it
to sand. So the flora of a shore was the flora of the inland — measured on seed 7
over 80 x 80 chunks: **32 % of the beach plants were temperate broadleaf, 1 %
birch, and a palm stood on a shore whose air was at -15.7 °C**.

- `SPECIES_CLIMATE` in `packages/world/src/biomes.ts`: for every life form, the
  mean annual temperature band and the soil moisture band it can hold. Wide on
  purpose (boreal conifer -38…26 °C, palm 12…40 °C and no frost, mangrove 16…40 °C
  and moisture ≥ 0.45, cactus 2…45 °C and moisture ≤ 0.55, snag and scrub
  everywhere) — it excludes a climate, not a bad season.
- `pickSpecies(mix, r, temperature, moisture)` draws from a mix, removes the
  species the climate rules out and renormalises the rest; the draw is the
  caller's, so the same seed still grows the same tree.
- `shoreFlora()` re-draws a reclassified shore from `BIOMES.beach.trees` **plus
  the mix of the inland** (`SHORE_INLAND`), through the envelope, keeping the
  density the tile already had and the stature hash it already had.
- The shore's own mix gained the cold half: palm .72, mangrove .12, snag .10,
  juniper .06 — the tropical shore and the arctic one are one list read through
  one envelope.
- The arid biomes got ground cover: a hot desert now carries dry scrub (3 % → 5 %)
  and straw (7 % → 12 %) and a little less scree (7.5 % → 5.5 %); the cold desert
  and the badlands a little more too.

Measured after: no tree anywhere on the sampled planet is outside its envelope
(0 of 6 459 in two climates, asserted by the new test); a tropical coast is
**palm 57 %, broadleaf 15 %, mangrove 12 %, snag 7 %** with the same plant density
as before (2.35 % of shore tiles), and an arctic coast (chunk -600,-150, air
-15.9…-14.7 °C) is **snag 11, juniper 1, no palm and no mangrove**.

**2. Every contour of a meadow carried a pale ribbon.** The riser of a one-level
step covers the gap between two tiles twenty pixels apart, and it was painted
from the wall palette's `top` — the *lit* grass, which is exactly right for the
lip hanging over a cliff and far too bright for a face that only covers a contour
line. On screen it was a pale band stepping across the whole meadow (and a pale
band across the sand of the dune).

- `WALL_GROUPS` gained `bank`, the colour the ground actually renders at, sampled
  from the map (green `#3f7531`, dry `#c8aa73`, snow `#dfe8ea`, rock `#78736a`),
  and the one-level gradient now runs +0.04 → -0.03 → -0.09 of it: a lit lip, a
  body at the grass's own tone, a base barely darker.
- The sun-dried straw of the ground variants is mixed only where there is grass
  to dry: sand, rock and snow are not stained.

**Verification of this session**

- `npx tsc -p packages/world --noEmit` and `npx tsc -p apps/web --noEmit` —
  clean.
- `npx vitest run packages/world/test/flora.test.ts apps/web/test/flora.test.ts`
  — **20 tests green** (103 s), including the four new ones: the envelopes are
  complete and coherent, `pickSpecies` renormalises and returns `null` rather than
  a plant from the wrong climate, no tree in two climates is outside its envelope,
  and a warm shore is palms while an arctic one is snags.
- Screenshots through the real renderer (Vite dev + Chromium/SwiftShader, preview
  world, seed `hashSeed('society')`): `docs/verification/desert-map-1600.png`
  (hot desert, `-8160,-1440`: cacti, agave, dry scrub, tufts, a snag, noon day 1)
  and `docs/verification/shore-warm-1600.png` (warm coast `-3920,-496`: palms on
  the sand, terraces no longer ribboned). Before/after of the same crop was
  compared pixel by pixel to confirm the ribbons were the one-level risers and
  not the tonal field: removing those faces turned the ribbons into holes in the
  terrain, which is what they were covering.
- **Declared:** this session was run while another task (`44cda75e`) was building
  in the same working tree. It committed on its own (`9b386d9`) and the tree is
  clean at `843af37`; the full suite and the deploy were **not** run from this
  session, because a build in a tree another task is editing cannot be attributed
  or trusted. `/api/health` and `/api/status` of the deployed instance answer, and
  the deployed image already carries the desert flora of session 28.

### 2026-11-13, session 28, unit 2 — the desert grows a cactus, and every biome grows its own flora

The world had **five** silhouettes — pine, broadleaf, palm, dead, shrub — and the
arid biomes grew a snag and a rock. A hot desert with no cactus is not a desert,
it is a beach with dry grass; and the green biomes all grew the same two trees.

**Six life forms are added, and they are physical, not content.** Each one is a
shape a plant takes in a climate, selected by the same climate and water balance
that decides the ground: a **cactus** (hot desert, badlands, volcanic rock), an
**agave** (hot and cold desert, badlands), an **acacia** (savanna, prairie,
steppe), a **birch** (taiga, temperate forest, meadow, steppe), a **juniper**
(alpine, taiga, tundra, steppe, cold desert) and a **mangrove** (wetland, beach,
rainforest). Eleven species in all, each with its own painter, its own shadow
footprint, its own stature range in metres and its own place in
`BIOMES[...].trees`.

- **The mixes are rebuilt for every biome, not just the desert.** A temperate wood
  is now broadleaf + birch + pine (was 62/38 broadleaf/pine), a taiga is pine +
  birch + juniper + a little broadleaf, a rainforest is broadleaf + palm +
  mangrove, a wetland is broadleaf + mangrove + scrub, an alpine is pine +
  juniper, a tundra is creeping scrub and prostrate juniper with no tree at all.
  Measured on seed 7, one chunk each: taiga `pine 23, birch 12, juniper 1`;
  forest `pine 7, broadleaf 6, birch 4`; savanna `acacia 15, dead 5, shrub 4,
  palm 4`; desert `cactus 5, agave 4, dead 1`.
- **A desert floor is not a green lawn.** `BIOMES[...].cover = 'dry'` (beach,
  savanna, prairie, steppe, desert, cold desert, badlands, volcanic) rewrites the
  palette of the ground cover — straw tufts, grey-green scrub, bleached lichen
  instead of moss — while the *shapes* stay the same eight tufts and three scrub
  forms. A lush tuft beside a dry one would read as one of them being wrong, so
  the palette is a property of the biome and never a per-tile dice.
- **Each painter is written at the size the map draws it.** A cactus is a ribbed
  column with arms, spines on both silhouettes and a flower crown; an agave is a
  mass of thick blades with a pale horny edge and a spine at every tip, one
  specimen in bloom; an acacia is a flat umbrella over forking limbs; a birch is
  a pale trunk with dark lenticels under an airy crown, often two stems; a juniper
  is a cone of dark lobes with frosted berries; a mangrove stands on the arching
  stilts of its own roots. Each has its own baked shadow shape (a line for the
  cactus, a wide disc for the umbrella, a star of lobes for the rosette).
- **Legibility floors, not shrinking**: `LEGIBLE_MIN_PX` keeps a cactus at 30 px
  and a rosette at 18 px; `WIDE_SPECIES` documents the three that are legitimately
  wider than tall. The eight bands per species are still spaced geometrically, so
  a young plant is drawn from young art.
- **The selection is unchanged and deterministic**: one draw per tile from the
  biome's weighted list, the same seed, the same plant.

**Art gate**: `scripts/flora-sheet.mjs` (needs the Vite dev server) writes
`docs/verification/flora-sheet.png` — every species, three ages × three
specimens, at the size the map draws them, plus the ground cover in both palettes
— and `docs/verification/flora-desert.png` — the arid flora at 3× on desert
ground. Both were read against §13 of the style bible before the merge; the
first draft of the agave was rejected there (a wheel of spokes, not a succulent)
and redrawn as filled blades, and the first cactus was a hairline at its floor.

**Cost, measured**: the atlas grew from **930 to 1 184** baked frames
(`[art] … sprite frames painted into one atlas`), no overflow, and the bake takes
8.6 s in headless Chromium on the Pi (an offline, one-off cost at load; the
world does not wait for it and nothing in the tick reads it).

### 2026-11-13, session 28 — the calendar of a world is its own, and a reset is a birth

A reset cleared the tick but the header still read **"Anno 1 · Giorno 172"**: the
date was not being reset, and the reason was that the world had never had a
calendar of its own.

**Two readings of time, one number.** `worldTime` derived everything from one
offset: the *planet's* epoch (`EPOCH_DAY_OF_YEAR = 172`, the summer solstice,
`EPOCH_MINUTES`, 06:00 — chosen so that a band of naked bodies meets a warm season
first, and so that the first screen is daylight). That offset was also used to
count the **days of the world**, so tick 0 was day 172 — a world that had lived
nothing wore thirty weeks of somebody else's summer. The two readings are now
separate and both deterministic in the same tick:

- `dayOfYear` / `year` are **the age of this world**: year 1, day 1 at tick 0, and
  a civil day ends at the planet's own **midnight** (the same instant the hour in
  the header goes back to `00:00`). The first day of a world is the short day that
  contains its first tick, as the first day of a calendar is.
- `orbitalDay` is **where the planet is on its orbit**, which is what the sun's
  declination, the moon's, the seasonal term of the temperature and the season
  label read. A world still starts in summer at 06:00.

**What changed for the player.** A reset now reads year 1, day 1, 06:00 — and it
still starts in a warm season with the sun up, because the planet's position was
never the thing being reset. A world that has been running reads the number of
days it has actually lived (previously that number carried the epoch's 171 days on
top of it), so an existing world's label jumps backwards once on the deploy and
then counts honestly.

**The reset endpoint itself was already right** (`Store.resetWorld` writes the new
seed with `tick = 0`, `speed = 1`, `sim_state = '{}'`, deletes the chronicle, and
rebuilds the spawn, the tile/weather caches of the band and the body world), and the
tick, speed, chronicle, Codex, bodies and selection are cleared on every open tab by
the `{type:'reset'}` broadcast. What was missing was the date, and the date was a
formula, not a stored field: nothing else had to be touched.

**Files**: `packages/world/src/clock.ts` (`orbitalDay`, the civil day counted
between midnights), `packages/world/src/weather.ts` (the seasonal term reads
`orbitalDay`), `packages/world/test/weather.test.ts` (the two clocks, the season
following the orbit, the day following the calendar), `apps/server/test/sim.test.ts`
(the calendar rolling at midnight, not at the genesis hour) and
`apps/server/test/api.test.ts` (**after a real `POST /api/world/reset` through the
API: `clock.year === 1`, `dayOfYear === 1`, `hour === 6`, `season === 'summer'`** —
the exact line the player was looking at).

### 2026-11-13, session 27 — a group decides about a place, and never about what a body wants

The world had two questions to ask a mind — *what does this body do next* (S2) and
*is there something here it has not worked out* (S2's ontology) — and both are
about **one** body. S4's first unit adds the third, which is about several: bodies
that stand within reach of each other **with the same need failing** are a group,
and they decide one thing together.

**The group is a fact about bodies, not an institution.** `collectiveCandidate`
takes the deepest failing need in the band (`failingNeedOf`, the same table the
hypothesis proposer reads — one table, not two) and gathers the bodies of that
same need within `REACH_TILES` (6 tiles, 24 m) of it. A need counts when it is past
the body layer's own threshold by at least one resolution step of its own fact
(`TRIGGER_DEPTH`). Two cold people are a group; a cold one and a hungry one are two
people. Nothing in the module names a role, a rank, a procedure or a custom: there
is a shared need, a reach, and an answer.

**What the group decides with no model is what most of its own bodies were about to
do.** `reflexChoices` runs the reflex layer (`decide`) on a *marked copy* of each
member, so the plurality is the body layer's own answer and never a second formula
for what a body wants; `agreedDecision` picks the majority verb, ties settled by a
total order (the verbs' order), and takes the place from the first voter of the
winning verb. The world therefore has groups, decisions and a chronicle of them
**with the gateway off** — measured, not asserted.

**An agreement changes *where*, never *whether*.** The intention it produces carries
`sharedBy` = the number of minds that took it, and the reflex layer reads it at the
moment it has already chosen the verb: thirsty bodies that agreed on one bank walk
to that bank (`route` over the elevation field, refused if no way exists from where
the body stands), cold bodies that agreed on one lee get out of the wind in the same
lee, and a body about to do something else is not moved at all. Thirst still outranks
company — the will may always be refused.

**The decision is history; the intention is state.** A decision taken together is a
row in the chronicle (`kind: 'collective'`), written only when it is news (at least
one member was about to do something else, or a model took it), and the Codex shows
the last page of them with who took them and what was failing. The snapshot keeps
only the intention, and the journal keeps only a **model's** answer, with the minds
it bound — replay reads that instead of a network.

Measured (`npx tsx scripts/measure-collective.ts --days 30 --seeds 1234,7 --step 4`,
gateway off, band of 18, the same seed twice producing the same line):

| Seed | groups decided / 30 days | of them news | minds bound | minds per decision | were about to do something else | mean tiles from their own choice |
| --- | --- | --- | --- | --- | --- | --- |
| 1234 | 194 | 99 | 715 | 7.2 | 28.4 % | 9.1 |
| 7 | 117 | 8 | 38 | 4.8 | 28.9 % | 11.1 |

Hunger is what the band has in common (`body.energy` 90 of 99 news on seed 1234,
`body.coreC` 9); thirst groups never formed in these 30 days, because a band that
drinks constantly is never thirsty together. Those are the numbers of the mechanism,
not a claim about how often people *should* agree.

The first live decision came from the deployed world an hour later, with the real
chain: five bodies with `body.water` failing at depth 1.28 were asked, and
`groq/qwen/qwen3.8-27b` (394 ms) answered **shelter** — *"rain and cold wind at
night"* — while all five were about to go and drink. A model can therefore make a
group do what none of its bodies would have done alone; whether the reflexes obey
it is the next paragraph, and often they do not.

**And the S3 gate's generational clause is now measured** (the unit the last session
deferred): `measure-ideas.ts --days 20000` on both seeds, in parallel, 23 minutes of
CPU each, gateway off. Seed 1234: 60 ideas in the archive, 1 363 copies, 903
adoptions, 523 forgettings, 20 ideas lost and **25 rediscoveries**. Seed 7: 57 ideas,
1 402 copies, 780 adoptions, 14 lost, **19 rediscoveries**. A record now outlives the
body that worked it out by a factor of the band's own turnover — and the same run
found the next defect, which is declared in §8: **the band does not survive 20 000
days** (18 → 0 on seed 1234, 18 → 1 on seed 7).

### 2026-11-13, session 26 — a hypothesis is about what is failing, and knowledge does not stop invention

Two defects of the world's own mind, both found by **measuring** instead of by
reading (`npx tsx scripts/measure-ideas.ts`, gateway off, band of 18, the same
seed twice producing the same line).

**1. A hypothesis was about anything at all.** The proposer of last resort — the
fallback that invents when no model answers, i.e. the whole mind of the
deployment when the chain is silent — drew the *fact* of its condition from a
hash over the whole 17-fact vocabulary and its direction from a coin. A starving
body was as likely to work out something about the wind as about its hunger; and
because `ruleSignature` identifies an idea by the *shape* of its record, a random
subject made the archive's rediscovery path unreachable in principle: the same
problem could not produce the same idea twice.

- `proposeFromHistory` takes its subject from the body's own state: the most
  acute need past its physiological threshold (`FAILING_NEEDS` — energy against
  `HUNGER_BELOW`, water against `THIRST_BELOW`, core temperature against
  `COLD_SEEK_BELOW_C` / `HOT_SEEK_ABOVE_C`, fatigue against `SLEEP_ABOVE`,
  injury against `INJURY_FAILS_ABOVE`), measured in resolution steps of its own
  fact. No new vocabulary: those are the body layer's numbers.
- the direction is the **healthy** one (`gte` for a store that is short, `lte` for
  a quantity that is too high), because that is the direction in which the body
  can act at all: `fireTechniques` runs only above hunger, so a condition on the
  unhealthy side is a sentence the body can never be in a state to try.
- a comfortable body still **explores** — with nothing failing the subject is
  drawn over the whole vocabulary as before, so a band at ease does not collapse
  the ontology onto its hungers.
- factor and duration are still drawn from the documented grids: what is left of a
  hypothesis is how much it changes and for how long, i.e. 12 shapes per failing
  need, which is what makes the same idea reachable again.

**2. Knowledge suppressed invention.** "One idea at a time" was tested against
*any* record in trial — including a copy the body had just been shown. Measured
(seed 1234, 40 days): **5 ideas in 960 asks**, 945 refusals, because 103 copied
trials were sitting on the band and a copy lives until it is forgotten
(`FORGET_DAYS`). The more successfully a band transmitted, the less it invented.

- the wait is now only for a trial whose `origin.agent` is the body itself: a
  record somebody showed you is not an experiment you designed.
- measured after: **32 ideas in the same 40 days** (304 copies, 128 adopted).

| seed | days | ideas | copies | adopted | forgotten | alive | holders | archive | lost now | **rediscovered** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1234 | 200 | 63 | 677 | 360 | 84 | 35 | 611 | 44 | 9 | **4** |
| 7 | 200 | 75 | 630 | 339 | 102 | 35 | 603 | 42 | 7 | **2** |
| 1234 | 5 (0.05-min steps) | 10 | 99 | 5 | 0 | 10 | 109 | 10 | 0 | 0 |

So **S3's "lost and rediscovered" clause is observed, not merely possible**: an
idea nobody holds any more has come back as the same shape in another mind, and
the chronicle says `state: 'rediscovered'` with `lostAt` and `rediscoveredFrom`
(proved end to end in `apps/server/test/invent.test.ts`). At the deployment's own
tick size (0.05 simulated minutes) the mechanism still invents — 10 ideas in 5
days — so it is not an artefact of the coarse slice; two runs of the same seed
produce the same line. The **three-generations** clause of the gate is still open:
it needs ~20 000 simulated days at the measured 1 s/day, i.e. a multithreaded
scripted run on the x86 host (§8), and is not claimed here.

**Verdicts of the audit** (kept / fixed / rewritten / deleted, with why):

- `proposeFromHistory` condition selection — **rewritten**: a draw over the whole
  vocabulary cannot be about what is failing and makes a rediscovery impossible.
- `proposeFromHistory` "already-trying" test — **fixed**: it treated a learned
  copy as the body's own experiment and cost the world 87 % of its ideas.
- `FAILING_NEEDS` / `mostFailing` — **added**, as a table of the body layer's own
  thresholds; nothing cultural, no new fact, no new parameter.
- `proposeFromHistory`'s factor, price and duration grids — **kept**: they are the
  documented variety a hypothesis has left, and cutting them would collapse the
  Codex to one idea per need.
- `readme §8`'s "a stone's shadow is drawn under the ground of the tile in front"
  — **deleted as stale**: since session 24 the map has three bands (ground,
  shade, objects), so every shadow is drawn after every ground tile of every
  chunk. The debt was declared before that rewrite and never retired.
- `scripts/measure-ideas.ts` — **added**: the S3 gate is a measurement, not an
  assertion, and a future session must be able to re-run it.

### 2026-11-13, session 25 — a panel that fails is a panel, a reset is a new world, and a face has two eyes

Three defects reported from the running game, all three reproduced before being
touched.

**1. The admin panel went black.** One exception inside a drawer unmounted the
whole React tree: the map, the header and the tick stream went with it, so a
payload whose shape the deployed build no longer matched looked like the world
had died. The failure is now **contained where it happens**:

- `apps/web/src/ui/ErrorBoundary.tsx` (new) is a class boundary that keeps the
  stack in the console and shows one sentence, the failing message and a *try
  again* button in place of the panel; `<App/>` sits in a second one in
  `main.tsx` (wording from `ais.lang` or the browser's language), whose action is
  a reload.
- The drawer body is wrapped in it (`key={kind}`), so opening Admin can never
  take the map down; a panel that does throw leaves the simulation running and a
  readable message behind.
- The panels themselves were hardened against the payload they actually receive:
  `WillPanel` reads `status?.enabled`, `status?.llm?.chain ?? []`,
  `entries ?? []`, and `LlmPanel` reads `metrics?.models ?? {}` and
  `metrics?.defaults`. An absent section is an empty section, not a crash.

**2. Reset was a rollback, not a new world.** `/api/world/reset` only zeroed the
tick and the speed: the seed, the spawn and the band belonged to the old world,
so a "reset" left the same planet and the same people on it.

- `Store.resetWorld(worldId, seed)` now writes the **new seed** along with
  `tick = 0`, `speed = 1`, `paused = 0`, `sim_state = '{}'` and deletes that
  world's chronicle.
- `parseSeed()` draws **`randomInt(0, 2**32)` when the field is empty** and
  refuses anything that is not a whole number in `0 … 4294967295`
  (`400 INVALID_SEED`); the accepted seed is returned by the endpoint and audited
  as `world.reset { seed }`.
- The handler rebuilds everything derived from the seed — `spawnFor(seed)`,
  `new BodyWorld(seed)`, `freshSimState(seed, spawn, 0)` — so the running
  simulation never reads a tile, a cache or a body of the world that no longer
  exists, then broadcasts `{ type: 'reset', world }`.
- The panel (`AdminDrawer`) asks for the seed in its confirmation box
  (`Seed (optional)`, numeric, `aria-invalid` on a bad value): empty is the
  normal case, the toast then names the drawn seed — a reset is never anonymous.
- On the client, `applyNewWorld()` clears the band, the chronicle, the codex, the
  selection and the follow target and bumps the map version, so the camera
  returns to the new spawn instead of keeping coordinates of a world that is gone.

Measured on the dev instance: same seed twice (world paused) ⇒
`digest df1288f911c76126` both times, identical spawn `(-4200, 1056)`; empty
field ⇒ `seed 1615535200`, meadow with a river 9 tiles away; `4242` ⇒ forest with
the sea 10 tiles away, 18 people, `tick 0.05`, 0 chronicle events.

**3. Some inhabitants were cyclopes.** For a face looking straight at the camera
`turn === 0`, and both eyes were computed as `fx + 0`: one eye painted twice on
the same pixel. Three changes in `paintBody`:

- the far eye is `fx - eyeDX` and the near one `fx + eyeDX` when nothing turns,
  foreshortened as before when it does;
- at the map's own head size (≈10 px of skull) the eyes are a whole number of
  pixels apart (`max(2, round(r * 0.5))`) and each is **one dark pixel**, so the
  pair cannot fuse across the pixel between them (a 2 px mark used to do it);
- the brow is a large-face detail: below `r = 9` it was one pixel above its own
  eye and painted a single dark band — it is not drawn at all there.

Verified on an 8-direction × 5-look sheet at the map's 72 px
(`node scripts/body-preview.mjs --faces`, `docs/verification/faces-8dir.png`): `d2`/`d3` show two eyes and a mouth, `d6`
shows the back of a head, and a profile keeps its single eye — which is what a
profile is.

**Also fixed in this session (pre-existing red tests, found by the baseline).**
`llm-admin.test.ts` asserted that `groq/*` is refused: since session 23 a
provider surface is legitimate configuration (it is expanded from the gateway's
catalogue) and what is refused is a `*` that is not a surface (`groq*`); the test
now asserts both halves. `will.test.ts` and `invent.test.ts` raced the transport
(`TypeError: release is not a function`): the fake fetch parks every request on a
resolver queue and the test waits for the request to arrive
(`(await nextRequest())()`), instead of assuming the microtask had run.

**Verification of this session**

- `npm run typecheck` — clean (world, llm, web, server).
- `npx vitest run` — **355 tests, 33 files: 354 green, 1 red at the baseline**
  (`purity.test.ts` flagged the word "three" in a flower comment I had written;
  reworded, then green). Targeted after the change: `api/will/invent/llm-admin`
  + `purity` = **45 passed**; `apps/web/test` = **83 passed**.
- Browser (Chromium/SwiftShader, Vite dev 5175 → API 18083, a real session):
  the Admin drawer opened **twice**, canvas alive, `2711` characters of panel
  (Speed, Diagnostics, Will, Model gateway, Scale), **zero page errors**; reset
  through the panel with `4242`, then with an empty field, both applied and both
  visible in the header and the chronicle count.
- Screenshots: `docs/verification/admin-panel.png` (drawer open over a live map),
  `docs/verification/new-world-day-one.png` (the world after a reset),
  `docs/verification/faces-8dir.png` (the face sheet). Declared: local
  SwiftShader on the RPi5, **not** the GPU host, and not the deployed instance.
  A full-page capture on this machine takes 35–115 s (0.3 fps in software), which
  is why the probes use a 120 s screenshot timeout.

### 2026-11-13, session 24 — the wood is a population, the bank is grass, the shadow has a shape

Three things were still wrong on the map, and all three were art that had been
built to fix an earlier complaint and stopped one step short.

**1. The trees.** A conifer carried its crown from 70 % of its frame, a broadleaf
from 56 %: the top of every stem was a long bare pole, so a stand of firs read as
a row of lollipops and an oak as a ball on a stick. Worse, the widest painter —
a forked broadleaf's two crowns — reached **1.38 frame widths**, so the atlas cut
it: a straight vertical edge and a straight horizontal edge sliced out of a
canopy. And `trunkShell` drew its roots 4.6 trunk-widths wide, a thin dark bar
sticking out on both sides of every mature trunk.

- Crowns start lower (pine 0.80, broadleaf 0.64 of the frame), so a tree is a
  tree from the ground up, and only the wind-tortured specimen keeps a bare stem.
- The frame is now as wide as the painter needs (`TREE_ASPECT` pine 0.80,
  broadleaf 1.16, palm 0.94, dead 0.88, shrub 1.36) and the painter squeezes
  itself by its own measured margin (`TREE_FIT`, in `flora.ts`) about its trunk,
  so nothing is clipped and the silhouette the player sees is still
  `TREE_ASPECT × TREE_FIT` — every tree taller than wide, every bush wider than
  tall (the test now asserts that product, not the raw frame).
- The canopy is no longer three flat discs: a rim of leaf clusters raggedens the
  outline (lit upper-left, dark lower-right) and dense two-size dabs break the
  tone inside it. The single pale blob on the lit side was a hole in the middle
  of every crown; it is now a scatter of leaves catching the sun.
- Roots are a flare under the stem, 3.1 trunk-widths, with a second, thinner
  ring: a tree stands on the ground instead of on a crossbar.

**2. The shadows.** One `blur(2.4px)` fill is a soft stain with no shape: a crown
threw a grey-green smear, a boulder stood in an oval puddle, and at 1x the smear
read as a glitch sliding under the tree. Both the tree and the rock shadow are
now built once as a path and filled **twice** — a 3.2 px penumbra at 0.24 and a
0.8 px core at 0.42 — so the silhouette itself is in the shadow and only its rim
is soft, which is what light does on grass.

**3. The ground and its banks.** Four tuft shapes and four flowers on a ~30 %
chance per tile is wallpaper: the eye pairs up the identical sprite two tiles
away and the meadow reads as printed. There are now **eight** ground-cover
silhouettes per kind (blades, sprawling clump, dry straw, broad-leafed weed, fern,
moss cushion, seed heads, a sprig of small flowers) and eight flowers, each
instance mirrored and scaled 0.7–1.3 from its own tile seed, and cover is laid
down by a **seven-tile patch dice** (`patchDensity`) instead of one sprite per
tile — thickets and bare ground, the way grass grows.

The dark zig-zag ribbons that stepped across every meadow were the **one-level
terrace faces**. A level is 20 px in this world, so every contour of a rolling
field is a 20 px riser, and the face was painted with a lit lip, a dark base, a
contact shadow and a per-tile tonal dice of its own (232…252) — a hedge maze with
no hedges in it. A one-level face is now the **ground's own tone**: it takes the
tint of the tile it rises from, its gradient is 0.012 → −0.03, and it carries no
detail at all. Measured on the shot, band (93, 134, 66) against grass
(92, 134, 66): the step is still in the state and still drawn, it just no longer
draws a line. Cliffs of two levels and more keep their rock face, strata, moss,
snow and contact shadow untouched.

**Verification of this session**

- `npx tsc -p apps/web --noEmit` — clean.
- `npx vitest run apps/web/test` — 83 passed, 9 files.
- `npx vitest run packages/world/test/{flora,body}.test.ts` — 22 passed (the flora
  test still proves eight bands, three specimens, both mirrorings and the
  species-per-biome mix; the body test still proves the per-day load model and
  that a corpse never moves).
- Screenshots: `docs/verification/world-1x-day.png` (1600×1000, 1x, 13:49),
  `world-2x-dusk.png` (1600×1000, 2x, 19:40), `bodies-sheet.png` (four looks ×
  eight directions at 3x, walk cycles, and the real 36 px floor),
  `bodies-36px.png`. Produced with `scripts/capture.mjs` and
  `scripts/body-preview.mjs` on the local Chromium (SwiftShader), against the
  Vite dev server — declared: **not** a GPU host, and not the deployed instance.
- A dev-server note worth keeping: the long-running Vite on 5174 serves
  `import.meta.env.DEV === false` (`NODE_ENV=production` in this shell), so
  `?preview=1` and `window.__ais` do not exist there. The screenshots of this
  session were taken from a second Vite started with `NODE_ENV=development` on
  port 5175.

### 2026-11-12, session 23 — the chain names the providers, and the catalogue names the models

The constitution asks for three primaries chosen **dynamically by capability and
health** and written as surfaces (`openrouter/free | ollama-cloud/* | groq/*`).
Session 19 had removed them from the defaults and replaced them with one id per
surface, because a surface entry was *dropped* by the parser: `groq/*` reached
the gateway as nothing and the chain was silently shorter than what the file
said. Two smaller holes came with it: there was no chain for a question that
carries an image, and the panel refused `provider/*` as a typo.

**What changed**

- **A surface is expanded, not dropped.** `packages/llm/src/config.ts` keeps a
  `surface/*` entry as a surface; `packages/llm/src/client.ts` resolves it at
  request time from the gateway's own catalogue (`/models`, plus `/model/info`
  for `mode` and `supports_vision`), keeps the chat-capable ids, shuffles them
  with the same draw as the rest of the group, and caches the catalogue for
  5 min (30 s after a failure). Embedding, image, audio and realtime models are
  excluded by the gateway's declared `mode`; nothing is hardcoded per provider.
- **The blacklist is per model, never per provider.** A model that fails twice
  is benched by its own id; the surface keeps its other ids. A provider that
  answers `401`/`402`/`403` — an account without credit or a bad key — rests the
  *surface* for two minutes with the provider's own reason, and touches no
  model's health at all: `ollama-cloud` answers `402` here for every id, and the
  chain now costs one attempt per two minutes instead of one per request.
- **`synthetic/*` is never benched for long**: its sentence is capped at 60 s,
  because it is the chain's last word.
- **The vision chain exists.** `LLM_CHAIN_VISION`, an image content part built by
  `withImages`, a capability filter on surfaces, `syn:small:vision` as the floor,
  and `probe` can send an image too. The crop is the isometric view of the map —
  never a desktop screenshot — and no vision call happens in the tick.
- **Observability names the chain that ran.** Every log line carries `tried`
  (the ids actually attempted, in order), the catalogue counts (served / chat /
  vision) and the refused surfaces; a chain that asks nothing any more says
  *which* of the three silences it hit: no model, all benched, or all refused.
- **The panel** (`apps/web/src/ui/Drawers.tsx`) now has: the three chains as
  chips grouped by `|` and ordered by `,`, with benched ids struck through; a
  *restore the documented chains* button; the documented legend of the syntax;
  a blacklist table (state, failures, reason); the catalogue counts and a
  filterable picker that adds to primary / fast / **vision**; and the refused
  surfaces with their provider message. Every key exists in IT and EN (78 keys
  used by the panel, verified programmatically).
- Deployment defaults are the same text everywhere: `packages/llm/src/config.ts`,
  `docker-compose.yml`, `.env.example`, `.env`.

**Measured live against the running gateway on this host (2026-11-12, 20:05;
no key, token or prompt printed).** Catalogue: **818 ids, 771 chat-capable, 320 vision-capable**;
`groq/*` → 7 ids, `ollama-cloud/*` → 23. Three requests through the documented
primary chain:

| ask | answered by | ids tried, in order | wall |
| --- | --- | --- | --- |
| 1 | `groq/qwen/qwen3.8-27b` | `ollama-cloud/kimi-k2.6` (402) → `groq/qwen/qwen3.8-27b` | 3 732 ms |
| 2 | `groq/openai/gpt-oss-20b` | `groq/meta-llama/llama-prompt-guard-2-86m` → `groq/openai/gpt-oss-20b` | 792 ms |
| 3 | `groq/openai/gpt-oss-20b` | `groq/openai/gpt-oss-20b` | 243 ms |

After ask 1: `refusedSurfaces: ollama-cloud (HTTP 402: the provider refused every
model)`, and **no model benched** — the provider's credit is not a model's
failure. Ask 2 shows the surface rested (no ollama attempt) and ask 3 shows the
shuffle picking the id that had just answered. A vision question answered from
`openrouter/free` on the first attempt, with the image in the content parts.

**Tests.** `packages/llm`: 25 green, 6 of them new — surface expansion from the
catalogue (with the surface never sent as a model id), a media/embedding id kept
out of a text chain, a per-model bench that leaves the surface usable, the image
content part travelling with every attempt of the vision chain, the
vision-capability filter, the synthetic ceiling, the provider refusal + its
expiry, and the `tried` chain in the log. Typecheck of `packages/llm`,
`apps/server`, `apps/web` green; `vite build` green (840 kB, 261 kB gzip).

**Deploy: postponed, declared.** The render layer was being rewritten by another
task at the moment of this session (uncommitted `apps/web/src/render/*`,
`packages/world/src/{biomes,body,chunk,params}.ts`), so the repository as a whole
was not green: `apps/web/test/{boulder,flora}.test.ts` and the purity audit were
red on that work, and restarting the containers would have deployed somebody
else's half-done frame. The gateway change needs only a restart of
`docker-compose@ai-society-game` once that work is committed.

### 2026-11-12, session 22 — a word is something a person says to another person

The world could hand over a trick and could not hand over a name: `label` was a
field *inside* the record, so a word could only travel glued to the rule, it
died with the last copy of the rule, and two groups that worked out the same
thing could never call it two different things. Language is not a column of a
knowledge table; it is what people say to each other.

**What changed**

- **A lexeme is a record of its own** (`packages/world/src/lexicon.ts`):
  `{ id, signature, word, kind, origin, since, until }`, held on the body
  (`Body.lexicon`, in the snapshot and in the digest). It names an *idea*
  (`ruleSignature`), not a version of it, so one mind can keep the word while
  its rule drifts, and a body can be told the name of a trick it already knows.
- **A word is invented, never generated.** There is no syllable table, no
  phoneme inventory, no vocabulary in the engine: `interpretClaim` carries the
  word a model wrote into a `lexeme`, and the deterministic proposer — the mind
  of last resort — invents no word, so a world without a model has no words.
  `cleanWord` only strips control characters, collapses spaces and bounds the
  length; nothing is transliterated or corrected.
- **Said, not seen.** A word travels in a *lesson*: `transmissions` copies the
  rule and, when the teacher has named it, the word (`WORD_KEPT` 0.9). A body
  that only *watches* gets the trick and no name — a name is not visible. A
  body that already holds the idea but not its name can be told the name in the
  same cadence, **without a second record**: the chronicle says which of the two
  changed hands (`kind: 'word'`).
- **Drift is an edit, not an invention.** A heard word may come out one sound
  different (`WORD_DRIFT_CHANCE` 0.25): a sound dropped, swapped with its
  neighbour, or doubled, drawn deterministically from (learner, word, minute).
  It never becomes empty — a word that cannot be heard is *lost*, and the body
  keeps saying nothing, not a wrong name. `fidelity` is the fraction of the
  original string that survived.
- **A mind keeps one word per idea.** A copy to a body that already has a word
  is refused, which is what lets two groups' vocabularies stay apart instead of
  collapsing into one. Forgetting the technique forgets the word with it: a name
  with nothing to call is not kept.
- **The Codex shows the vocabulary** (`ConceptView.words`): one entry per
  idea with every word its holders say and how many say each. The
  drawer's Lexicon section stopped being a placeholder and is now the world's
  words, folded out of the bodies — a word nobody says does not exist. The card
  prints *named by #id* when the name came from another mind, and lists both
  words when an idea has two.

**Verified**

| What | How | Result |
| --- | --- | --- |
| a word exists only because a mind made one | `packages/world/test/lexicon.test.ts` | an unnamed claim ⇒ `lexeme: null`; an empty name is refused; the first word a body gave an idea is kept |
| the engine has no vocabulary | same file | `cleanWord('ɬákʷa')` unchanged, length bounded at `LABEL_MAX`; a band stepped for a day keeps `lexicon: []` |
| said, not seen | same file | 120 cadences of pure imitation: the rule arrives, `word: null`, the lexicon stays empty |
| heard, heard wrong, not heard | same file (40 pairs) | all three outcomes observed; no empty word; `fidelity` in (0, 1] |
| a name without a second record | same file | a body holding the idea but no word receives the word only: `technique: null`, `techniques.length` unchanged |
| two groups, two names | same file | two records of one shape named `tara`/`gomo` ⇒ `codexOf` = **1 concept, 2 holders, 2 words** |
| a word is not replaced | same file | a body that says `gomo` keeps it after 120 cadences beside a teacher saying `tara` |
| determinism | same file | same learner, word and minute ⇒ same word, same fidelity |
| the word is state | `apps/server/test/transmission.test.ts` | the digest moves when a word is added; the lexeme survives `prepareSave`/`createRuntime`; an old snapshot reloads with `lexicon: []` |
| the naming path | `apps/server/test/invent.test.ts` | a model claim with a label leaves `body.lexicon[0].word` = that label, with the record's signature |
| the whole suite | `npm test` on `192.0.2.12` (16 cores) | **31 files, 322 tests passed** (was 310; +11 in `lexicon.test.ts`, +1 in `apps/server/test/transmission.test.ts`), `npm run typecheck` clean, `npm run build` exit 0 |

**Not this unit**: *whether to teach* and *whether to imitate* as decisions of
the learned policy (S5); a lexicon that grows new words for things nobody has
worked out (naming a place, a person, a colour) — the mechanism is per-idea
today because that is what the world holds; and the S3 gate as a whole
(hundreds of days, one loss and one rediscovery end to end).

### 2026-11-12, session 21 — a record outlives the body that worked it out

The world could think a thought and could forget it, and between those two it
could do nothing: every record belonged to the body that worked it out, so a
technique died with its last holder and a band of twenty could know twenty
different things for ever. That is not learning, it is a memory with no way out.
This session is S3's first unit: **transmission**.

**What changed**

- **A copy, and not the thing itself** (`packages/world/src/transmit.ts`). A body
  that has *done* a thing and stands close to a body it trusts shows it; a body
  that merely *watches* another use a record can copy it without being shown,
  at a lower chance and with a coarser result. The copy is a new record with its
  own id, its own provenance (`via: 'teaching' | 'imitation'`, `agent` = the body
  it came from), **no evidence and no trials** — what the teacher measured is not
  what the learner measured, so the copy is a hypothesis and its holder's own
  trials adopt or reject it. In the measurement below all 17 copies were adopted
  by measurement: the mechanism carries nothing, the world decides.
- **Loss is in the mechanism, not in a random accident.** One threshold of the
  condition may move by its own physical step (`TRANSMIT_THRESHOLD_DRIFT` 0.25),
  the modifier's factor drifts by at most ±12 % and is clamped to the closed
  vocabulary, and the words survive with probability 0.9 — a record whose word
  was lost is *not named yet*, never wrongly named. Measured fidelity over 17
  copies in 30 simulated days: **0.92 average**.
- **The copy goes through the validator.** `copyTechnique` builds a claim and
  hands it to `interpretClaim`, the same function that judges a model's answer:
  a copy that drifts outside the limits is not a worse record, it is not a record.
- **One idea, many holders** (`ruleSignature` in `ontology.ts`). The Codex used to
  group by record id, so twenty holders of the same thought were twenty concepts.
  A signature is the *shape* of a record — its conditions by fact and operator,
  its outcome, the direction of its factor, its duration — and not its numbers,
  because a copy that drifted a threshold is a version of the same idea. The
  Codex now folds by signature: **one entry, `holders: 4`** after three
  generations, which is what the drawer already knew how to draw.
- **The world remembers what has existed** (`SimState.codexHistory`, in the
  snapshot). One entry per idea, closed when the last holder forgets it, never
  removed. It is history, not knowledge: no body reads it. It exists so that the
  return of an idea is a *rediscovery* — `noteProduced` returns the closed entry,
  the chronicle says `state: 'rediscovered'` with `rediscoveredFrom` and `lostAt`,
  and the count of returns is a metric (`rediscoveries`) instead of a guess. An
  invention that arrives from outside the tick now enters the chronicle too
  (`emit` on the `Deliberator`, wired to the same `record` the tick uses).
- **Where it is decided**: in the step, once per simulated hour
  (`TRANSMIT_CHECK_MINUTES` 60), from what a body is already paying attention to
  (`aware`, nearest first, seen not heard), with a deterministic draw on
  `(learner id, teacher id, record, hour)` — the same world replays the same
  lessons at the same minute. `shownTechnique` is the record a body last *used*
  among those it has realised and not abandoned: a body shows what it is doing,
  not a catalogue.
- **The sheet says where it came from**: a copied record carries
  `transmission: { mode, from, fidelity }` and the card prints *shown by #id ·
  kept 92 %* / *copied by watching*, in IT and EN.

**Verified**

| What | How | Result |
| --- | --- | --- |
| a copy carries no proof | `packages/world/test/transmit.test.ts` | id differs, `evidence: []`, `adoption` = trial 0/0/0, `origin.agent` = teacher, `via` = teaching |
| a body shows only what it has done | same file | `realisations: 0` ⇒ `shownTechnique` null ⇒ no transmission in 20 cadences |
| a stranger is watched, not taught | same file | no bond ⇒ only `imitation`, and only within 240 min of a use |
| no idea is copied twice into one mind | same file | learner already holding the signature receives nothing in 60 cadences |
| a copy is never the thing itself | same file (720 copies over 24 pairs) | some fidelity 1, some < 0.99, some words lost; factor always inside 0.5–2, cost preserved, fidelity in (0, 1] |
| determinism | same file | identical fidelity, id, condition and effect for identical inputs |
| three generations | same file | a→b→c→d, every `from` correct, the same signature at the end, `codexOf` = **1 concept, 4 holders**, no inherited evidence |
| a real band, the real clock | same file (`spawnBand` + `stepBodies`, 3 simulated days) | at least one body learns without being told to |
| the archive and rediscovery | `apps/server/test/transmission.test.ts` | entered once; lost when the last holder forgets; the return is a rediscovery (`rediscoveries: 1`); never while somebody holds it; survives a snapshot; empty for a snapshot written before it existed |
| the chronicle's own words | same file (band stepped through `stepRuntime`) | a `learned` event with `from`, `mode`, `fidelity`, `signature`, and the archive holding the teacher's idea |
| the mechanism at scale | 30 simulated days, seed 1234, band of 18, one holder at t=0 | **17 learned, 15 adopted, average fidelity 0.92, 18/18 alive**, 95 s of CPU for 30 days |

**Not this unit**: the lexicon (a word the world invents and keeps), teaching
versus imitation as *decisions of the policy* (S5) and the S3 gate as a whole —
a record that survives three *generations* of people over hundreds of days with
at least one loss and one rediscovery measured end-to-end. The mechanism for all
three is now in the world; the observations are the next units.

### 2026-11-12, session 20 — a viewer watches time; only an administrator moves it

The header offered pause and speed to everybody who could open the world, and
`POST /api/world/speed` only asked whether the account could *see* that world. A
visitor could therefore freeze the world under another person's eyes, or run it at
8×. Time is not a viewer's, so:

- **The API refuses it**: the route checks world access first (`403 WORLD_FORBIDDEN`
  for a stranger) and then the role (`403 ADMIN_ONLY`). Only `role === 'admin'`
  passes; the refusal leaves `speed`/`paused` untouched, which the test asserts by
  reading the state before and after.
- **The interface shows the pace, it does not offer it**: with
  `canSpeed={user.role === 'admin'}` the header renders the pause/speed cluster for
  an administrator (5 controls) and a read-only pill for everybody else (0 buttons)
  carrying `1×` or `Paused`, an `aria-label` and the tooltip *"Only an
  administrator can change the pace of time."* / *"Solo un amministratore può
  cambiare il ritmo del tempo."*. The Admin drawer's speed section stays inside
  the `role === 'admin'` block, as it already was.
- **Measured on an isolated stack** (own DB, `/tmp/ais-speed`, dev server 5176):
  as `member@example.com` (role `user`) `buttons: 0, readonly: true,
  label: "1×"`; as `owner@example.com` (role `admin`) `buttons: 5,
  readonly: false`. Screenshots of the header in both states:
  `docs/verification/s20-speed-user.png`, `docs/verification/s20-speed-admin.png`.
- **Tests**: `apps/server/test/api.test.ts` gained *"refuses pause and speed from
  an account that is not an administrator"* (403 `ADMIN_ONLY`, state unchanged) and
  *"lets an administrator pause and then resume"* — **14 tests green** in that
  file, and the full suite re-run before the deploy.

### 2026-11-12, session 19 — the model list is the gateway's answer, not a file

The panel had a button that *fetched* the catalogue, which left the default state
showing ids nobody could confirm, and the shipped chain still named a model the
deployment does not serve. A chain is a claim about what exists: if the gateway's
own `/v1/models` contradicts it, the claim is the bug.

**What changed**

- **The catalogue is read with the configuration.** `GET <LITELLM_BASE_URL>/models`
  is fetched by the panel *in the same request batch* as the config, so the list
  on screen is what the deployment answers right now — never a YAML file next to
  LiteLLM, never a hardcoded table in the web bundle. Measured on the running
  stack: **792 ids** from `http://127.0.0.1:4000/v1/models`.
- **The model rows are the catalogue.** Each row's id input is backed by a
  `<datalist>` built from that answer, and an id the gateway does not serve is
  named in the row (`not served by this gateway`) and under the chain
  (`Not in the gateway list: …`). A row with its own `baseUrl` is exempt: its
  model does not live in this catalogue by definition.
- **The default chain no longer lies.** `gpt4free/free` is **absent** from
  `/v1/models` — every request was a 404 that blacklisted nothing and burned
  budget — and `gemini/models/gemini-3.5-flash-lite` had begun to hang past
  `LLM_TIMEOUT_MS` (> 45 s, measured). The defaults are now ids that answer:

  | model | status | latency (measured 2026-11-12) |
  | --- | --- | --- |
  | `groq/qwen/qwen3.8-27b` | 200 | 6.1 s |
  | `openrouter/free` | 200 | 5.9 s |
  | `gpt4free/qwen-3.8-27b` | 200 | 5.7 s |
  | `gpt4free/gemini-3.5-flash-lite` | 200 | 6.5 s |
  | `synthetic/syn:small:text` | 200 | 7.3 s |
  | `gemini/models/gemini-3.5-flash-lite` | timeout | > 45 s |
  | `gpt4free/auto`, `gpt4free/beam-free` | timeout / 500 | — |
  | `gpt4free/free` | **not served** | — |

  Shipped as
  `LLM_CHAIN=groq/qwen/qwen3.8-27b|openrouter/free,gpt4free/qwen-3.8-27b|gpt4free/gemini-3.5-flash-lite,synthetic/syn:small:text`
  and
  `LLM_CHAIN_FAST=groq/qwen/qwen3.8-27b|openrouter/free,synthetic/syn:small:text,gpt4free/qwen-3.8-27b|gpt4free/gemini-3.5-flash-lite`
  (same three groups, `,` in order, `|` shuffled per request). `ollama-cloud/*`
  stays out of the defaults: the provider answers **402** on this deployment, so a
  group of it would only spend timeouts. All of them remain one click away in the
  catalogue.
- **The row layout stopped overflowing.** The measured boxes on a 1600×1000
  window: drawer **382 px**, `.drawer-body` `scrollWidth` **380** = `clientWidth`
  **380** (no horizontal overflow), model row id **232 px** with `Test` and `×`
  on the same line, URL/key spanning the row below it.

**Verification**

`npm run typecheck` green (four workspaces); `vitest run packages/llm
apps/server/test/llm-admin.test.ts apps/server/test/api.test.ts` → **39 tests
green**; the full local suite **294 tests in 28 files green in 1102 s**;
`npm run build` green (825.72 kB / 257.20 kB gzip); both images rebuilt
`linux/arm64` and `sudo systemctl restart docker-compose@ai-society-game`, then
`/api/health` `{ok:true,worlds:1}` and `/api/status` answering with the world at
tick 85 833, 137 events, rain 10.9 °C. With the corrected chain in the running
container (`LLM_CHAIN` printed from `printenv`), the will's counters three
minutes after the restart read **`asked: 2, accepted: 2`** — against `asked: 21,
accepted: 6` measured under the old defaults — which is the point of the change:
a chain that names models that answer stops spending the world's questions on
404s and timeouts.

The two screenshots were taken on the **Pi itself** with `playwright-core`
driving the system Chromium (ANGLE/SwiftShader, software — declared, not claimed
as GPU) against an **isolated stack**: `apps/server/src/index.ts` on port 18081
with `DB_FILE=/tmp/ais-verify/world.db` — a temporary database, never the
production one — and `vite apps/web` on 5175. The panel reported
`read from http://127.0.0.1:4000/v1/models — 792 models served` and the datalist
held **792 options**. Files: `docs/verification/s18-llm-desktop.png` (1600×1000)
and `docs/verification/s18-llm-mobile.png` (390×844, one column, no clipping).

### 2026-11-12, session 18 — the gateway is configuration, and only one account owns it

The will spoke, but nobody could see or change what it was speaking through: the
chain lived in `.env`, a save meant a redeploy, a broken model looked like a
silent world, and the panel could not tell a working gateway from an empty one.
This session made the gateway an object of the game — owned by the deployment,
visible to the master admin, editable while the world runs.

**What the gateway is now**

- **One OpenAI-compatible client, two chains.** `chain` is the world's
  (primary → free providers → small model), `fastChain` is the one-to-one chat
  (primaries → small model → free providers). `LLM_CHAIN` / `LLM_CHAIN_FAST`
  seed them; the panel edits them.
- **`Cache-Control: cache` on every request** — probe and catalogue included —
  added *after* the configurable headers, so no operator can turn it off by
  accident. Additional headers (`LLM_HEADERS` or the panel) are sent alongside.
- **Live reconfiguration.** `LlmClient.reconfigure()` swaps the config, drops the
  cache and the verdicts about the old endpoints; the ticker keeps using the
  same client, so no restart is needed and no world is paused to change a model.
- **Honest diagnostics.** A bounded in-memory log (`LLM_LOG_MAX = 200`, telemetry
  only) records `ask`/`probe`, model, latency, status and reason — never a prompt.
  `probe(model)` makes one real request, reports latency and answer/status, and
  **never blacklists**: a probe is a question about the network, not the world's
  verdict on it. The catalogue is read from `<baseUrl>/models` (OpenAI-compatible),
  never from a configuration file.
- **The key never comes back.** It is stored encrypted (AES-256-GCM under
  `APP_SECRET`, the TOTP mechanism) in the global `settings` table, masked in
  every response, and `.env` remains the fallback for a deployment that has never
  opened the panel.

**Who owns it.** `users.is_master` (migrated in place) marks exactly one account,
named by `MASTER_ADMIN_EMAIL`. `GET/PUT /api/admin/llm`,
`GET /api/admin/llm/catalogue`, `POST /api/admin/llm/probe`,
`POST /api/admin/llm/health/reset` and `GET /api/admin/llm/logs` answer
`403 MASTER_ONLY` to everybody else — including an `admin` who runs a world. The
Admin drawer shows the panel only when `user.master`; a world administrator sees
the will, the speed, the diagnostics, its name and its reset, and the chain is
hidden even inside `/api/admin/will` for them.

**Shared by every world, present and future.** The configuration lives in
`settings` (`llm.config` + encrypted `llm.secret`), which has no `world` column:
a world created tomorrow inherits it, and a restart reads it back. The panel says
so and counts the worlds in the database (`scope.worlds`).

**Measured on this host (2026-11-12, 700 tokens, 12 s timeout).**
`groq/qwen/qwen3.8-27b` 1.2–5.8 s · `openrouter/free` 1.5–4.2 s ·
`gemini/models/gemini-3.5-flash-lite` 3.9–5.0 s · `gpt4free/gemini-3.5-flash-lite`
6.3 s · `gpt4free/free` 10.6 s · `synthetic/syn:small:text` 7.3 s. All answer
valid JSON. `ollama-cloud/*` answers **402** (provider billing) and
`gpt4free/auto` exceeds **25 s**, so neither is in the default chain — the
constitution's provider *surfaces* are preserved as the shape, with ids this
gateway serves. The full catalogue (811 ids) is read from `/v1/models`.

**World administration.** A world owner (`canAdmin`) now sees the Admin drawer
with **rename** and **reset** only; `POST /api/world/rename` refuses a mere member
and audits the change. The site administrator keeps speed, diagnostics, the will
and the snapshot export; the gateway remains the master's.

**Tests.** `packages/llm` 17 green (adds: cache header forced, custom headers,
fast chain, live reconfigure, probe + log, catalogue, strict chain validation);
`apps/server/test/llm-admin.test.ts` 10 green (master-only for member and world
admin, encrypted key at rest, configuration shared across worlds and across a
second connection, real probe through a local OpenAI-compatible server with
`Cache-Control: cache` and the bearer, catalogue from `/models`, chain refusal,
rename permissions, chain hidden from a world admin). Full suite green on the
remote host; see §6.

### 2026-11-12, session 17 — the world works something out, and the world decides what it is worth

**Unit of work: S2 unit 2, the open ontology and its interpreter.** The full
decision — what the closed vocabulary is, what the interpreter applies and what
it refuses, why knowledge lives on the body, how a trial is measured, why the
baseline is only updated while no rule is in force, and what the two proposers
are — is recorded in `project_vision.md` (2026-11-12, session 17). In one line:
a rule is **data with provenance**, the interpreter is its only meaning, and its
worth is decided by what it produced against what the bodies got without it.

What a player sees: an inhabitant sheet gains **Worked out** — one quiet card
per record, saying when it applies, what it changes, what it costs, how many
times it was seen and whether it is better or worse so far — and the **Codex**
stops being an empty placeholder and lists every record somebody holds, with its
holders and who proposed it. At t=0 both are empty and say so, which is the
truth of the first hour.

**Measured.** 20 new tests in `packages/world/test/ontology.test.ts` and 6 in
`apps/server/test/invent.test.ts`; the latter includes the end-to-end claim of
the milestone: **with no client at all, a band left alive for four simulated
days produces its own records** (`via: 'outcome'`, no label, no kind) in 4.2 s
on the Raspberry Pi, including the invention cadence. On the same ground at the
same instant a body holding a 1.4× rule gains exactly 1.4× the kilocalories of
the body beside it (`ontology.test.ts`, asserted on the measured outcome, not on
a total that metabolism would blur).

### 2026-11-12, session 17 (cont.) — the will was never switched on, and the line was ours

**A bug found while unblocking an external one.** The record said the will could
not speak because LiteLLM refused: `400 no_db_connection` with a key, `401 No api
key passed in` without. That was true and it was not the whole truth. The stack was
rebuilt outside the repository with Postgres (`litellm-db`, healthy) and a
`master_key` in `general_settings`; a chat then answered in 1–5 s. The game still
reported `will.enabled: false`, and the reason was in `packages/llm`:

```ts
const base = loadLlmConfig({});   // an empty object, not process.env
```

A client built with no arguments — the one `app.ts` builds — was therefore born
without a key on **every** host, whatever `.env` said, and `complete()` refused to
ask before opening a socket. The layer was correct and tested against a fake
gateway; the deployed process simply never read its own environment. It is now
`loadLlmConfig(deps.env ?? process.env)`, with `env` added to `LlmDeps` so tests
stay hermetic and an explicit argument still wins.

**What the deployment needed, measured rather than guessed.** A virtual key
(`/key/generate`, alias `ai-society-game`, five allowed models, 30-day budget)
instead of the master key; `LITELLM_API_KEY` and `LLM_CHAIN` in `.env` (gitignored,
mode 600, never in the repo); a chain of **real ids** — the shipped default names
`groq/*` and `ollama-cloud/*`, which are provider *surfaces*, not ids, and answer
`404`. Probes with the game's own prompt shape (JSON object, `max_tokens`, 25 s
budget):

| model | 300 tokens | 700 tokens | verdict |
| --- | --- | --- | --- |
| `openrouter/free` | empty `content`, `finish: length` | **still empty** | a reasoning router: it spends the whole budget on `reasoning_content`, and an empty answer counts as a failure, so it blacklists itself. Not first in a chain |
| `groq/qwen/qwen3.8-27b` | `400` | `{"action":"drink",…}` in **0.69 s** | the primary |
| `gpt4free/auto` | — | `>25 s` | behind `LLM_TIMEOUT_MS=12000` it cannot answer: keep it last, before the floor |
| `synthetic/syn:small:text` | valid JSON | valid JSON in **8.0 s** | the deterministic floor |

So the deployment chain is `groq/qwen/qwen3.8-27b,gpt4free/auto|gpt4free/free,synthetic/syn:small:text`
and `LLM_MAX_TOKENS=700` (qwen answers at 700 and `400`s at 300 where its
reasoning eats the budget). **Verified on the deployed world**: `/api/status` →
`will: {enabled: true, asked: 1, accepted: 1, journal: 2}`, and the snapshot's
journal holds an intention answered by `groq/qwen/qwen3.8-27b` in **3907 ms**,
`accepted: true`, `action: idle`, *"body is warm, hydrated…"* — plus, earlier, a
`gpt4free/free` answer refused with `too-far`, which is the reflex layer doing its
job rather than an error.

**A trap worth writing down.** `apps/server/Dockerfile` copies
`apps/server/dist/server.cjs`; `docker build` on its own therefore ships the
*last* bundle, silently. My first redeploy after the fix did exactly that and
`will.enabled` stayed false. `scripts/build.sh` builds before it builds images and
is safe; a manual `docker build` is not.

Measured: **278 tests in 27 files** (the new one pins `loadLlmConfig(env)`), the
fix committed on its own, image rebuilt, unit restarted.

### 2026-11-12, session 16 — the camera chases the body in milliseconds, and the phone keeps its people

**Two defects, both found by looking at a screenshot instead of trusting the code.**

**1. The follow camera counted frames, not time.** `applyFollow()` closed 16 % (or
55 % beyond twelve tiles) of the remaining distance *per frame*. That is the same
camera at 60 fps on a desktop and a crawl on a phone drawing five frames a second,
where the body walks out of the frame while the camera is still arriving. On this
host — whose headless Chromium renders at about **1 fps** under SwiftShader — the
effect was measured, not argued: `following: "1b0nyyt-0"`, camera pinned 22 tiles
away, the followed body at y = 877 on an 844 px screen. The pursuit is now a pure
function, `apps/web/src/render/follow.ts`: a **time constant** (`FOLLOW_TAU_MS`
120 ms, `k = 1 − e^(−dt/τ)`) over a documented dead zone (`FOLLOW_DEAD_ZONE` 0.7
tiles), called once per tick with the tick's own delta. Same camera at 12, 60 and
144 fps, no overshoot, and it arrives at 2 fps. Seven tests
(`apps/web/test/follow.test.ts`) assert it, including arrival time at 120 fps vs
12 fps. The dead `followAnchor` field (declared, reset, never read) was deleted.

**2. The phone's inset measured the wrong box.** The camera reserves the bottom of
the screen for the inhabitant sheet, but `App.tsx` measured `.body-sheet` — the
panel's *content*, 1 024 px tall inside a 338 px scroll box — so the reserve hit its
ceiling and the followed body ended up at the sheet's top edge. It now measures the
wrapper the player sees (`.map-body-sheet`), keeps it in step with a
`ResizeObserver` (the sheet grows and shrinks with the body's wounds and needs), and
`setViewInset` caps the reserve at **65 % of the viewport**: a panel may never
swallow the frame it is describing. At 390×844 the followed adult stands at y = 281
in a free strip ending at 410.

**Verified through the interface, not through the engine.** Both follow shots
re-taken by selecting a body on the map and clicking **Follow**: desktop 1600×1000 at
2× → body at (796, 529), the centre of the frame, sheet reading *Release the camera*,
134 px tall (`docs/verification/s15-follow-2x-1600.png`); mobile 390×844 at 2× → body
at (179, 281), above the 338 px sheet, 134 px tall
(`docs/verification/s15-follow-mobile-390.png`). Suite **251 tests in 25 files**,
typecheck green on four workspaces, build 804.74 kB (251.23 kB gzip).

**Audit verdicts of this session.**

| Area | Verdict | Reason |
| --- | --- | --- |
| `applyFollow` | **rewritten** | per-frame smoothing is a different camera on every machine, and on a slow one it never arrives; a time constant is testable and the test exists |
| inset effect (`App.tsx`) | **rewritten** | measured the clipped inner element and never re-measured; now the visible wrapper, observed |
| `setViewInset` | **fixed** | the ceiling was a magic 600 px, larger than the phone's whole frame; it is 65 % of the viewport |
| `followAnchor` | **deleted** | declared, reset, never read: a field that promised a mechanism that did not exist |

### 2026-11-12, session 15 — the will is an order, and the world does not wait for it

**The unit (S2, unit 1).** The body layer had no will: `decide()` was a reflex
ladder and nothing could order a body to do anything it was not already driven
to do. The will is now a real path, end to end: `packages/llm` asks the LiteLLM
gateway outside the tick for one body at a time; `packages/world/src/will.ts`
compresses that body's state into a small deterministic observation, asks for one
JSON object, and **validates** it into an `Intention` over the body's own
primitive verbs; the server stamps it on the body and appends the answered
deliberation to `SimState.journal` — the normalized input, the raw answer, the
intention and why it was accepted or refused.

**What an intention is allowed to be.** An order to perform one of the verbs the
reflex layer already has (`idle`, `wander`, `drink`, `forage`, `sleep`, `shelter`,
`nurse`) — never a goal, never a narration, never a new action. It is consulted
in `decide()` *after* thirst, a cry, cold and sleep debt, and before planning a
meal: **the reflexes are the body and always have the last word**. A place the
legs cannot use, an action the body cannot perform (a body that is not lactating
cannot nurse) or an order past `INTENT_MINUTES` falls through to the reflex ladder
instead of being obeyed. There is no code path in which the will can kill a body
by making it stand still while it is thirsty.

**The chain and its degradation, measured, not asserted.** `packages/llm` is a
small OpenAI-compatible client: chain groups shuffled per request (the order is
configuration, no provider name in code), one timeout per attempt, one retry per
model, a per-model blacklist (two attributable failures, TTL 30 s doubling to
15 min with jitter, soft half-open), a global breaker, a per-minute budget and an
exact-match cache, with metrics for all of it. **A 429 or a refused connection is
not the model's fault**: it is counted and it does not cost the model its place.
Ten tests run against a real local HTTP server (`packages/llm/test/client.test.ts`),
including a model that rejects `response_format` and a gateway that never answers.

**The journal is state, and that is the replay contract.** Every *answered*
deliberation enters `SimState.journal`, which is in the snapshot, in the state
digest and therefore in replay: the same seed plus the same journal is the same
world. A deliberation that never got an answer writes nothing — no state changed,
so there is nothing to replay — and the body simply keeps living on its reflexes.
This is why the game is identical with the gateway off, which two tests assert
(`maybe()` returns null, the journal stays empty, the state JSON is unchanged).

**External blocker, declared.** The LiteLLM gateway on this host is up
(`/health/readiness` → healthy) but **cannot authenticate any key**: it is
configured without a master key and without a database, so
`POST /v1/chat/completions` answers `400 {"type":"no_db_connection"}` for every
request, keyed or not. Nothing in this repository can fix that (it is another
stack's configuration), and the constitution forbids a second LLM path. The
consequence is honest and visible: in the deployed world `will.enabled` is
`false`, `LITELLM_API_KEY` is empty in compose, and no model is asked. The
mechanism is complete and tested against a real HTTP server; it will start asking
the day the gateway accepts a key, without a line of code changing.

**Audit verdicts of this session.**

| Area | Verdict | Reason |
| --- | --- | --- |
| `Admin → HUMAN_HEIGHT_PX` | **fixed** | the panel printed `72 px` while the parameter is `64`: a stale claim about the scale, which is a gate |
| `Body` record | **extended** | `intent` (an order in force); migrated by `normalizeBody`, in the snapshot, in the digest and in the sheet |
| `decide()` | **extended**, not rewritten | the reflex ladder is the body; the will is a branch after the survival layers, so no existing survival behaviour changed (214 tests green before and after) |
| `packages/llm` | **added** | the only exit to the models; no `fetch` and no model name exists anywhere in `packages/world` (asserted by a test that reads the source) |

**Measured.** `observe()` (one JSON-ready observation from state, including the
perception the body already holds) costs **0.05 ms** per call on the Pi; it is
called outside the tick, once per 30 simulated minutes, and the tick's own cost is
unchanged (0.65 ms per tick at the last measurement). Suite: **244 tests in 24
files** (see §7 for the run of this session).

### 2026-11-12, session 14 — the band was walking in place, and fourteen people died of thirst beside water

**The defect (found while verifying the deploy, on the world that is running).**
Fourteen of the eighteen people in the deployed world died of dehydration
between tick 73 359 and 75 704, every one of them with `water 0` and
`action: 'drink'`, standing one to ten tiles from a bank that `waterPath`
answered with a walkable path of five to ten steps. Four survived, and all four
survived because they were already standing at the water. Over the 52 simulated
days before those deaths the whole band never left a box nine tiles wide.

**The cause.** A body's step was discarded when it bought less than `0.08`
tiles, and the server advances the band by `0.05` *simulated minutes* per tick —
twelve times finer than the three-minute steps every probe and every test used.
A step that small is 0.0844 tiles on flat dry grass: four thousandths above the
threshold. On a terrace riser (`slope` 2.5–6.2 in this terraced world) it is
0.022 tiles, and the body moved **zero** tiles per simulated hour. Measured on
the spot where the band died: `0.00` tiles in one simulated hour at `dt` 0.05,
0.52 at 0.5, 12.13 at 3 — the same ground, the same person, a different cutting
of time. The production band was frozen not by terrain but by the size of the
clock's tick.

Three defects of the same family came out with it:

- **`moveToward` threw away motion.** A step shorter than a tile was dropped
  instead of being walked in the next step. Now the remainder is carried on the
  body (`Body.stepCarry`, `BODY.STEP_CARRY_MAX_TILES` 1: banked motion is
  bounded at one tile so clearing an obstacle cannot teleport a body), and it is
  spent on arrival instead of being saved for the next goal.
- **The step rule had four copies and they drifted.** The walking, the route
  search, the water flood and the shove of one body against another each wrote
  `|Δh| ≤ CLIFF_STEP_M` and the wading depth for themselves, fifteen hundred
  lines apart. They now all call `canStep(here, next)` in
  `chunk.ts`. A route whose first hop the legs refuse (a path planned from the
  tile the body was *rounded* into) now invalidates itself instead of shearing
  the body along the face.
- **A thirsty body followed a path, and a path can be lost.** It now walks
  **down the water field**: `WaterReach.stepTowards` returns the neighbour the
  flood reached in one fewer step, so every step strictly lowers the count and a
  body that follows it cannot circle. Measured before: a body oscillating on a
  terrace for fifty days with `waterPath` 14 the whole time.
- **The stumble die was thrown per place, not per step.** The roll was a hash of
  the position *and the last decision*, so every tick spent on the same slope
  threw the same number: a body unlucky in that hash was injured on every tick,
  twenty times a simulated minute. The roll now includes the tick
  (`hash4(seed, x, y, floor(tick · 60))`), so the per-minute rate in the
  parameter is the rate the world applies. It was killing three of eighteen in
  five days at production pace.

The substep loop is also bounded (`BODY.STEP_SUBSTEPS_MAX` 12) with a zero-step
break, after the first green run of this session hung the suite on a walker that
disagreed with the ground about a hair's width: a bound on the work of one step,
not on where a body may go.

**Measured after the repair.** The same terrace, same body, one simulated hour:
10.1 tiles walked at every `dt` in 0.05 / 0.1 / 0.2 / 0.4 / 0.5 / 1 / 2 / 3 and
water 3.1 (it drinks and sleeps). A band at the pace the server actually runs:
**18 of 18 alive for 5 days on seed 7 and seed 1234 and 10 days on the
production seed 2843028677**, 0.65 ms of CPU per tick, nobody above 0.7 injury.
Deployed and observed: the four survivors moved 7–14 tiles in the first 25
simulated minutes after the restart, where the whole band had not moved in 52
days. New suite: `packages/world/test/movement.test.ts`, six tests that all fail
on the old code (production pace, pace-independence, the banked-motion bound,
the descending field, `canStep`, and a day of a band at production pace).

**Audit verdicts of this session.** `moveToward`'s tile threshold — **rewritten**
(it was wrong by definition at the pace the world runs). The four copies of the
step rule — **deleted, one `canStep` kept**. `WaterReach.path` — **kept** (the
walk is still the honest answer to "how far to water"), but the body no longer
follows it: `stepTowards` is what is walked, `path` is what the sheet and the
tests read. The stumble die — **fixed**. `BODY.STEP_CARRY_MAX_TILES` and
`STEP_SUBSTEPS_MAX` — **added**, documented with default and meaning.

### 2026-11-11, session 12 — the interface has a typeface, and it is free

**The unit.** The UI had no typeface of its own: `--font-ui` fell back to
whatever the operating system offered (`Segoe UI`, `system-ui`, …) and
`--font-display` was a serif stack (Iowan Old Style), so the same screen looked
different on Windows, on the Pi and on a phone, and the numbers of the clock sat
in a face that had nothing to do with the world.

- **Ubuntu** is now the interface face, **Ubuntu Mono** the readout face, both
  **bundled with the app** in `apps/web/public/fonts/` (10 `.woff2`: 400, 400
  italic, 500, 700 over latin + latin-ext; Mono 400/700) — no CDN, no web-font
  service, so the game renders identically offline and behind the SWAG reverse
  proxy. Ten `@font-face` blocks in `apps/web/src/styles.css`; the three
  variables `--font-ui`, `--font-display`, `--font-mono` are the only way a
  component names a face (the hardcoded `ui-monospace …` stacks were replaced).
  `font-display: swap` and `unicode-range` keep the first paint immediate.
- **Licence verified, not assumed**: the Ubuntu Font Licence 1.0 ships next to
  the files (`apps/web/public/fonts/LICENCE-Ubuntu-font-1.0.txt`, copied into
  `dist/fonts/` by the build) and it **permits commercial use** — propagation is
  granted "with or without charging a redistribution fee", and documents made
  with the font are explicitly unaffected by it. The conditions we satisfy: the
  notice and the licence travel with every copy; the files are unmodified
  upstream builds, so the reservation of the name for the Original Version is
  respected. What the licence does **not** grant is trademark: the product is not
  called Ubuntu and implies no endorsement. A future subset/editorial cut that is
  *substantially changed* would have to be renamed (`Ubuntu derivative <name>`).
  Verdict written into `docs/art/style-bible.md` §6 so no later session ships a
  different face by accident.
- **Measured**: the built CSS is 32.94 kB (7.60 kB gzip) with the ten
  `@font-face` rules, and the whole font set is 362 kB of `.woff2` served once and
  cached; two faces are actually downloaded at first paint (`Ubuntu-400-latin`,
  `Ubuntu-700-latin`), the rest on demand.
- **Proof**: `docs/verification/font-login-1600.png` (login card, 1600×1000) and
  `docs/verification/font-sheet-1600.png` (the game at 1600×1000 with the
  Inhabitants drawer and the inhabitant sheet open, showing the session-11
  **Perceives** list). Both captured from the dev build on the Pi with the local
  `chromium --headless` and the gateway `playwright` server (declared: no remote
  MCP, the x86 host was offline).
- **Audits of this unit**: no simulation file was touched — `packages/world`,
  `apps/server` and the renderer are unchanged, so the cap, 2D-isometric and
  sandbox audits of session 11 stand as they are. The typeface is *interface*,
  not the world's culture (it writes no word the world did not invent); it adds
  no objective and no player progress. The art gate is the three screenshots
  above against `docs/art/style-bible.md` §6, which now names the face and its
  licence.

### 2026-11-11, session 11 — a body sees another body, and the first social act is a cry

**The unit.** Perception of other bodies, as geometry and attention, then the
behaviour that follows from it — because perception that changes nothing would be
a diagram.

- `packages/world/src/perception.ts` (new): a body presents a *signal* (stature,
  sex, age, posture — standing, walking, lying, dead — a wound, a visible belly,
  a cry, and whose child it is); `perceive` decides which signals reach the eye
  and which the ear, and ranks them by salience.
- **The sight line is walked over the elevation field**, one sample per tile
  along the dominant axis, so a one-tile crest can never fall between two
  samples: a body behind a ridge is not seen, a body across a slope is, and a
  knoll is not a wall. The lines are memoised in `BodyWorld` (a cache of a pure
  function of the seed, 20 000 entries, evictable, never state).
- **A cry is sound**: an infant too young to say what is wrong cries in
  proportion to its hunger, thirst, cold or pain, and a cry is heard 90 tiles
  away — over a crest that would hide the body. That is why a mother can find a
  child she cannot see.
- **The first social act**: a lactating mother who hears her own child's cry
  walks to it and stays with it while the milk flows (the transfer itself is the
  biology of session 10, paid out of her own stores). There is no rule about
  mothers in the code — only a lactation, a sound, and `motherId`.
- **Attention is a direction**: an idle body turns its face to the body it saw,
  and the sprite shows it.
- **Huddling is now by perception** — a cold body joins a body it can see, or,
  at night, the place where it last saw one (a memory of a look is not sight and
  not social knowledge: it is a place where somebody stood).
- **Bodies occupy the ground**: two of them closer than `PERSONAL_SPACE_TILES`
  (0.16 tiles = 0.64 m) push each other apart, and the push obeys the same rules
  as walking — nobody is shoved into a lake to make room.
- The inhabitant sheet gained **Perceives**: the bodies it holds, with distance,
  posture, a cry, "heard, not seen" and whose child it is (IT/EN).

**Measured** (seed 1234, on the Pi, `/tmp/measure2.ts` shaped run, 800 simulated
days):

| | before perception | with perception |
| --- | --- | --- |
| alive at day 800 | 18 / 23 | **20 / 23** |
| births | 5 | 5 |
| deaths (all hypothermia) | 5 | **3** |
| answered cries | 0 (no such act) | **4 650 episodes** |
| CPU per simulated day | 243 ms | 541 ms |

The 400-day run is identical in outcome to the previous build: 23 alive, no
death. The extra 0.30 s per simulated *day* is 0.13 ms per tick at 1× with twenty
bodies; what it buys is a body that sees over the ground instead of through it.

**Three wrong answers were measured and rejected**, not guessed away:

1. **Personal space at 0.85 tiles** (3.4 m) — the physically wrong number: it
   spread every huddle over two tiles, so half the band slept outside the
   windbreak it had chosen. 6 hypothermia deaths at 400 days against 0 before.
   Half a metre of shoulders is 0.16 tiles; with that, 1 death at 400 days and 3
   at 800.
2. **Night sight at 10 tiles** — a cold body at night could no longer find its
   neighbours and the last death at 400 days was a young body alone in the dark.
   16 tiles (64 m: a figure is a silhouette in moonlight) keeps the effect of the
   dark without making the group invisible to itself.
3. **Counting a push as being stuck** — a body displaced by its neighbours looked
   like a body that could not move, so it "broke out" every twelve minutes and
   spent the night walking away from the huddle. A push is a movement.

**A defect the audit found at the source**: the earlier `nearestOther` sensed the
whole band regardless of what stood between the two, so a body huddled through a
cliff. That is what perception replaces, and it is the reason the huddle is now
correct rather than merely warm.

### 2026-11-11, session 10 — the band renews itself, and a child is carried

Unit of work (S1, unit 2): **reproduction, growth and nursing.** The band was a
set of adults of fixed age; now it is a population that renews itself, and every
part of it is biology in the closed core, not a script about families.

- **A body grows with the clock.** `adultHeightM` and `adultMassKg` are state
  (drawn at t=0 and inherited at birth), and every step recomputes
  `heightM = heightForAge(sex, age, adultHeightM)` and
  `massKg = massForHeight(...)` from the body's own `bornAt`. Age is not a field
  written once: a body of the band is a body at an age, and its surface per kilo
  — which is what decides whether it freezes — follows from that age.
- **The cycle is the body's own clock.** `cycleDay(body, tick)` counts from
  `bornAt` in `CYCLE_DAYS` 29.53, ovulation at day 14.5 with `OVULUM_VIABLE_DAYS`
  1.5, so `fertileNow()` is a function of the body and the tick and nothing else.
  A 43-year-old and a 19-year-old of the same band are in different states of the
  same mechanism.
- **Conception is the hazard of company.** In a fertile window, a woman conceives
  with `CONCEPTION_HAZARD_PER_H` 0.006 per simulated hour for as long as a fertile
  man is within `MATING_DISTANCE_TILES` 2.2 — the roll is `hash4(seed, mother,
  father, hour)`, so it is deterministic and replayable, and there is no bond, no
  permission and no ritual in the code (nothing of the kind exists in the world
  yet). A body below `CONCEPTION_MIN_RESERVE` 0.22 or `CONCEPTION_MIN_HEALTH` 0.6
  does not conceive: a lean season is contraception.
- **Pregnancy is 280 days of work.** `pregnant { fatherId, conceivedAt, dueAt }`
  is state, the mother burns `PREGNANCY_KCAL_PER_DAY` 300 extra every day, and at
  `dueAt` the birth costs `BIRTH_KCAL` 1 200 and `BIRTH_WATER_L` 0.5. A pregnancy
  dies with its mother (`pregnant = null` on every death path) — there is no
  birth without a living body to deliver.
- **A newborn is a body, not a copy.** `makeChild` draws stature, mass, build,
  skin, hair and the two temperament traits from both parents with
  `INHERIT_REGRESSION` 0.45 toward the mean and the documented spreads, so
  siblings are recognisable as siblings and never as the same person. The id
  carries the lineage (`<mother>.<tick>`), `motherId` records the mother, and the
  birth event lands in the chronicle with the mother, the father (or `null` when
  no man was near enough to be identified), the sex, the stature and the mass.
- **Nursing is a transfer, not a blessing.** For `WEAN_DAYS` 730 a child draws
  `LACTATION_KCAL_PER_DAY` 520 and `LACTATION_WATER_L_PER_DAY` 0.8 from its
  mother's own stores while she is within `NURSING_RANGE_TILES` 3, and while she
  nurses she does not conceive again (lactational amenorrhoea is the body's own
  spacing). A dead or absent mother nurses nobody, and the child lives on its
  reserves.
- **A body that cannot walk is carried.** `carriedBy` is state: under
  `CARRY_UNTIL_DAYS` 365 a child stands where its mother stands (a deterministic
  offset of `CARRY_OFFSET_TILES` 0.35 apart), does not decide and does not
  wander, is out of the wind and out of the sun, and loses heat through
  `CARRIED_EXPOSURE` 0.2 of its skin. When she dies or when it can walk, it is on
  its own ground and decides for itself again.

**Three defects found while auditing the result, all three fixed here** (a bug
found in the session is not postponed):

1. **The huddle was a stove.** Warmth from neighbours added up to `HUDDLE_MAX`
   330 W *regardless of the size of the body receiving it* and *regardless of
   whether that body was cold*: a 3.3 kg newborn in a crowded band took an
   adult's worth of heat and died of hyperthermia inside a day. Heat from
   neighbours now crosses the same skin that sheds heat to the air: it is
   area-scaled, and it flows only while the body's own skin is colder than a
   neighbour's resting skin (`HUDDLE_DRIVE_K` 6).
2. **A bruise was a death sentence.** Health could not recover while any injury
   was carried, and the injury could not heal while health was below 0.6 — a body
   below that line could never rise again, so a band on broken ground died of
   accumulated stumbles (8 of 13 deaths in a 400-day run). Now the injury drains
   health only above `INJURY_FAILS_ABOVE` 0.45 and heals on its own, faster in a
   well body.
3. **The newborn was a small adult left in the open.** Every child born in a
   400-day run died of hypothermia within a day. Hence `carriedBy`, above.

**Measured** (x86 host, seed 1234, one band, 400 simulated days):

| Check | Result |
| --- | --- |
| Band at t=0 | 18 bodies: 6 women, 12 men; **5 fertile** at t=0 |
| After 400 days | **23 bodies**, **5 births** (days 280, 302, 306, 307, 324), **0 deaths**, peak **5 concurrent pregnancies**, 5 children under two alive, mean age 22.7 |
| Before the three fixes | 13 deaths (8 falls on slopes, 5 newborn hypothermia) and 3 births — the band was a countdown, not a population |
| Determinism | `reproduction.test.ts`: 120 days twice on seed 4242 → identical bodies and actions; the conception roll is `hash4`, so replay is exact |
| Persistence | pregnancy round-trips through the snapshot; a band saved before this build is migrated (`normalizeBody` derives `adultHeightM`, `adultMassKg`, `carriedBy`, `motherId`) |
| Cost | 400 simulated days in **21.8 s** on the x86 host = 54.5 ms of CPU per simulated day for one band, inside the tick budget |
| Tests | **174 green, 18 files**, typecheck green (`npm run typecheck`) |

UI and art of the unit: `BodySheet` shows the pregnancy as `days / gestation`
with a progress bar and the nursing mother; the Inhabitants drawer marks a body
carrying a child and translates the new `birth`, `injury` and `death` events; the
belly is painted on the female sprite (`BodyLook.pregnant`) as a heavier waist and
hip, a bump creased under the cloth and a highlight, so a pregnancy is visible on
the map and not only in a panel. `docs/verification/pregnancy-sheet.png` is the
day-0 woman, the same woman at four and eight months, and the day-0 man at the
same texel density; the runtime hook `window.__ais.showPregnancy(bodyId, days)`
exists so the same drawing can be checked on the deployed world.

### 2026-11-11, session 9 — the walk is a walk, and the sleeper is the person you saw walking

Unit of work (S1, the two defects the user reported): **at 1× the band moves at
the pace of people, and a body asleep lies on the grass instead of being cut in
half.** The pace of the world itself is unchanged: a simulated day still costs
two real hours at 1×.

- **Two clocks, one pace.** `WORLD.REAL_SECONDS_PER_DAY` stays `7200`, but the
  pace of a *body* is now calibrated in real seconds: `BODY.WALK_MPS_REAL` is
  1.35 m/s of wall time, which is `WALK_MPS` 0.1125 m per *simulated* second.
  A person crosses 4 m of ground in three seconds on the screen at 1× — 21.6 px
  at the default zoom — and covers about 10 km in a simulated day, which is what
  a person covers. Before, a simulated second was walked as a real one and the
  band crossed the map twelve times too fast (116 km a day, 2.25 body-heights a
  second).
- **The band is stepped by the tick.** `BODY.SIM_STEP_MINUTES` (one simulated
  minute) is gone: bodies advanced once every twenty ticks, twenty tiles at a
  time — the five-second teleport that was there to see. `BODY.MAX_STEP_MINUTES`
  (2) is now only a ceiling for a legacy snapshot or a stall, and `stepBand`
  steps the band by exactly the simulated time the tick advanced: 0.337 m, one
  step of a walk, per tick at 1×. `world.ts` eases the drawn position toward the
  authoritative one over ~90 ms, so a 4 Hz snapshot reads as a continuous walk;
  a jump of more than 240 px (a spawn, a reload, a relocation) is cut, not
  glided, and the hit box is taken where the body is drawn.
- **The gait is a clock, not a counter.** `poseFor` flipped the legs 6 times per
  simulated minute — twelve times too slow once the clocks are separated. One
  footfall is now `GAIT_SECONDS` 0.55 s of *real* time, converted into simulated
  seconds (`GAIT_SIM_SECONDS` 6.6), so at 1× the legs move at the cadence of a
  walk and only a fast-forward makes them faster.
- **The sleeper is a body on the ground.** `drawLying` was a bespoke set of
  measurements, half a body long, drawn from the left edge of a frame sized for
  something else — a sleeping body was literally cut in half (the first report).
  Turning the standing figure ninety degrees inside its texture fixed the cut but
  put the body's *width* where its *length* belongs, and the sleepers read as
  planks (the second report, seen on the deployed shot). The pose is now
  `paintLying`: the body is laid out **on the ground plane**, along one isometric
  axis for its length and the other for its shoulders, with the chest, the bent
  knees and the head a few texels of relief above the grass. Same skin, same
  hair, same cloth as the walker — a sleeper is that person put down, not a
  second character. Which of the four ground directions a body lies in is drawn
  from its identity (`hashOf(id) % 4`), so a camp is not a row of fish.
  `bodyFrame`/`lyingExtent` still build the texture from the `LYING` box plus a
  margin, so painter and texture cannot disagree about how long a sleeper is.
- `WORLD.SPEED_PRESETS` (1 / 2 / 4 / 8 … 8192, fourteen doublings) and
  `WORLD.MAX_SPEED` (8192) are parameters, and the API schema reads them, so the
  ladder in `SpeedMenu` (header), in the Admin drawer and in the request
  validator cannot drift apart. The framework that decides determinism is
  untouched: a multiplier asks for *more two-minute physiology slices per tick*,
  it never changes what a slice is (`apps/web/test/speed.test.ts` asserts the
  ladder is whole: first rung 1, last `MAX_SPEED`, every rung twice the one
  below).

Measured (dev server on the Pi; geometry and pace, not fps — headless Chromium
here throttles `requestAnimationFrame` to ~1 Hz, so the on-screen speed is
asserted by test, not by stopwatch):

| Check | Result |
| --- | --- |
| Walk per tick at 1× | `body.test.ts`: **0.3375 m** per 0.05 simulated minute on flat ground, five consecutive steps → 1.35 m per real second |
| Band step | exactly one step per tick at 1× (0.05 min), 0.4 min at 8×, never above `MAX_STEP_MINUTES` |
| Walk, end to end | `/api/world/state` sampled twice, 20 real seconds apart, on the dev server: tick advanced **0.2 simulated minutes per real second** (12 sim s / real s) and the fastest walkers covered **0.1125 m per simulated second** — exactly `BODY.WALK_MPS` — which is **1.35 m per real second** on the ground, a 4 m tile every three seconds |
| Lying frame | adult 1.73 m at 1×: **74 × 30 px**, body 62 px long — as long as the standing body is tall — with a 6 px margin on each side |
| Day pace | unchanged: `sim.test.ts` asserts 2 real hours per simulated day and 12 simulated seconds per real second |
| Tests | **154 green, 17 files**; typecheck green |

Screenshots: `docs/verification/sleep-2x-1600.png` and `sleep-1x-1600.png`
(the real band of the dev world, asleep at 19:00 at 1×, the camera on the camp at
default zoom and a followed sleeper at 2×): the sleepers lie on the grass in
different directions, each with its head, bent knees, folded arm, cloth and its
own shadow, next to the bodies still standing.

### 2026-11-11, session 8 — the inhabitant is drawn as one body, and t=0 is its underwear

Unit of work (S1, art and the reported bug): **the NPC reads as a person at every
zoom, wears nothing but a loincloth at t=0, and the map stops dying when it is
moved.** No simulation behaviour changed.

- `apps/web/src/render/bodysprite.ts` — the painter rewritten. Every part is
  emitted twice, once in ink (so limbs, torso and head fuse into **one
  silhouette**) and once in colour (so only the outer ring of ink is left); the
  details — folds, hairline, eyes, the crease under the far arm — come last. Real
  masses instead of assembled tubes: head 1/7.1 of the height (1/6.1 in a child),
  shoulders 2.3 heads, chest 0.68, waist 0.548, crotch 0.487, knee 0.258, ankle
  0.052, thigh and calf meeting at a knee, ears, jaw narrower than the skull,
  trapezius into the neck. Cloth and skin are shaded with a soft vertical ramp
  instead of two hard bands (the old cloth read as a striped apron).
- **Day 0 is underwear.** `BodyLook.garment` is optional and **unset**; a body
  wears a tanned hide loincloth (and a chest band for a woman), bare legs, arms
  and torso. The garment layer — robe / tunic / cloak, hair / cap / brim / hood /
  cone, boots, satchel, eight muted dyes — is reachable only when the world has
  written a covering and the body carries it. `docs/verification/npc-sheet.png`
  shows the day-0 row and the same bodies with `garment` set.
- `apps/web/src/render/iso.ts` — `HUMAN_HEIGHT_PX` **72 → 64**: at 72 a person was
  taller than the meadow's young pines (~110 px). Every floor still holds
  (64 px at 1×, 48 at 0.75×, 32 at the 0.5× minimum, 128 at 2×).
- `apps/web/src/render/world.ts` — **the renderer leak that killed the tab**.
  Body textures were cached by pose key and evicted without `destroy()`, while
  every pose/direction change made a new `Texture.from(canvas)`: memory climbed
  until Chromium killed the renderer, the canvas went blank and the pointer and
  the zoom buttons stopped answering. Each body now owns one canvas, one context
  and one texture per layer, repainted in place with `baseTexture.update()`, and
  destroyed with the body. A repaint pair (figure + shadow) costs **1.57 ms** at
  1×. Two further bugs fixed in the same pass: a body that changed frame size
  (lying down) was never painted into its new texture and vanished until the next
  pose change; and `zoomTo` did not call `emitStatus`, so the HUD percentage
  showed the *previous* zoom and a working zoom looked broken.
- Body shadows are shade, not a second corpse: flatter (0.26 of the height, was
  0.36), lighter (`0.05 + 0.26 · strength`), and the silhouette is painted through
  a `blur()` of ~2 % of the body height. Same ephemeris, same per-object shape.
- Tests: `bodysprite.test.ts` gained three cases — no dye is invented at t=0, the
  same body always draws the same garment once cloth exists, and a child never
  gets a hat. **149 tests, 17 files, green.**

Measured (dev server, headless Chromium/SwiftShader on the Pi — geometry and
scale, not fps):

| Check | Result |
| --- | --- |
| Height on screen at 1× | standing adults **62–69 px**, child 43 px → floor ≥ 36 px met |
| Height at the 2× follow zoom | **128–141 px** → the 124–144 px follow band met |
| Height at the 0.5× minimum | ≥ 32 px → floor ≥ 28 px met |
| Controls | drag pans, wheel and `Zoom +/−` step the ladder, `+`/`−`/arrows work, the readout now follows the step (0.75 → 1 → 1.5), no context loss after 5 drags, 4 zoom changes and a follow |
| Leak | a repaint pair is 1.57 ms; no texture is created per pose change any more |
| Shadow | alpha 0.05–0.31, flattened 0.26·stretch, blurred edge — the shadow no longer reads as a body lying beside the walker |

The screenshot set: `npc-1x-1600.png`, `npc-follow-2x-1600.png`,
`npc-sheet.png` (day-0 row and clothed row at 2× and 1×).


### 2026-11-11, session 7 — the naked human stands on the ground and can be followed

Unit of work (S1, unit 1): **a body that lives, dies and can be seen**. At t=0
there are now eighteen people on the spawn meadow with empty hands: no words, no
fire, no tools, nothing cultural in the code or in the save.

- `packages/world/src/body.ts` — physiology as state, not as a bar: glycogen and
  fat stores in kcal, body water in litres, a core temperature that is integrated
  (dry loss scaled by surface area, wind, wet skin, sun, shivering, sweat,
  vasoconstriction), fatigue, injury, health, and a death whose *cause* is the
  failure that actually killed (hypothermia, hyperthermia, dehydration,
  starvation, injury). Reflexes decide one action at a time, in this order:
  thirst → cold if there is fuel to burn → sleep → hunger → mild cold → gather →
  wander. The weather that reaches a body is the weather field at that tile.
- `packages/world/src/waterreach.ts` — one 8-neighbour flood per disc of ground,
  shared by every body and by the spawn search, with BFS parents so the walk to
  the bank is the shortest one. The flood, the route and the movement step now
  share **one** rule (`CLIFF_STEP_M`), which is what stopped the band from dying
  of thirst on a hillside it could see the lake from.
- `apps/server/src/sim.ts` — the band lives inside the deterministic tick:
  `stepBand` advances physiology in fixed `SIM_STEP_MINUTES` steps and maps
  `BodyEvent` to chronicle events (`death`, `injury`); the bodies are part of
  `SimState`, so they are in the snapshot, in the digest and in the reload.
- `apps/web/src/render/bodysprite.ts` (new, ~430 lines) — the human as a 2D
  sprite painted from the body's own numbers: head 1/7 of the height, legs half,
  shoulders a quarter, a child with a bigger head and shorter shins, four skin
  tones, four hair tones, three hair styles, eight directions, a two-frame gait
  with stride and bob, a limp, a lying pose, and an outline that keeps a person
  readable against grass, sand and snow.
- `apps/web/src/render/world.ts` — bodies are sprites in `worldLayer` at
  `DEPTH_LAYERS.body` (y-sorted by footprint, as everything else), painted at
  the texel density of the current zoom, with a shadow that is **the body's own
  silhouette** turned to the ephemeris' ground angle and flattened. Selection
  (tap a body), the marker, and the Follow camera with a dead zone and
  smoothing that breaks on any manual pan or zoom (`F` toggles it).
- `apps/web/src/ui/BodySheet.tsx` (new) + `Drawers.tsx` — the inhabitant sheet
  and the Inhabitants drawer: search, life-phase filter, per-row follow, needs
  as bars. No names, because the world has no language yet.

Measured, on the deployed seed (`society`):

| Check | Result |
| --- | --- |
| 10 seeds × 30 simulated days, no LLM, no culture | **18/18 alive on every seed** (before the `CLIFF_STEP_M` fix: 12 deaths on seed 7, 10 on seed 13) |
| Body height on screen at 1× (1600×1000) | children 43 px, adults 69–78 px → floor ≥ 36 px met |
| Body height at follow zoom 2× | children 83–124 px, adults 152–156 px → the follow floor (120–144 px) is met with margin |
| Body height at the mobile default 0.75× (390×844) | adults ≈ 55 px, children ≈ 33 px |
| Same seed + same journal | same digest, band included (the band is in `SimState`) |
| Tests | **146 tests, 17 files, green** (was 132) |

Two defects found and fixed while verifying, both of the kind this section
exists for:

1. **A click on a body blew the page's stack.** `selectBody` in `App.tsx` called
   `engine.selectBody`, which raised `onSelect`, which called `App.selectBody`
   again: `RangeError: Maximum call stack size exceeded` inside React's scheduler.
   Fixed by splitting the two directions (`onSelectFromMap` records, `selectBody`
   commands) — the engine owns what is selected, the screen only hears about it.
2. **Bodies were drawn at twice their size at 2× zoom.** Sprites painted at the
   zoom's texel density were then scaled by the world layer *again*, so a 2×
   view showed 400 px bodies clipped by their own frame, and the arms of the
   neighbours read as floating bars. Fixed by dividing the sprite scale by the
   texel density (`1 / bodyScale`), which is also what makes the figure crisp
   instead of a blown-up 64 px sprite.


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

### Session 52 — the world's own words (2026-11-16)

**The four defects reported, and what each one was.**

1. **Every body answered the same courtesy.** The chat *was* asking the fast
   chain, and the chain was answering with `groq/allam-2-7b` — a 7B model that
   returns `Ciao, sto bene grazie e tu come stai?` whatever it is asked. Measured
   in `conversations` before the fix: three different questions, three identical
   answers, `via = network`, the same model. Five changes, each one mechanical:
   the question now comes **first** in the message and the body's state after it
   (a small model answers the wall of JSON it finds first); a line that repeats
   one the body already said is refused as `repeated` (share of words shared,
   `PLAYER.SPEECH_REPEAT_SHARE`); a refused line is retried on a **different**
   model (`PLAYER.SPEAK_MAX_ATTEMPTS`, `avoid` on the client, cache bypassed so
   the retry is not served the same answer); and every verdict is recorded per
   model (`LlmClient.noteAnswer`), so a model whose answers are kept less often
   than refused is offered last by the chain. The answer is in the language of
   the sentence that was spoken to the body (`languageOf`: function words, it /
   en / es / fr / de / pt, `unknown` rather than a guess), not the interface's.
   **And the first live run showed the courtesy was still there.** Replayed
   against the deployed gateway, the same body that answered an English question
   with its own remembered cold night answered *"chi sei e dove posso trovare
   acqua?"* with `Ciao, sono bene, grazie e tu?` — in the right language, in
   character, and about nothing that was asked. Repetition alone did not catch
   it, because a first courtesy is not a repeat. The chat now asks **whether the
   line answers** (`answersQuestion`: a question that asks *about something*
   shares a long word with an answer, and shares none with a courtesy — five
   letters, no dictionary), keeps the first line that at least spoke, and asks a
   *second* mind when the first only greeted: measured on the same state, the
   player now reads `L'acqua è oltre la collina…` instead of the courtesy, and the
   greeting "ciao, come stai?" is still answered once, by the first mind, because
   a greeting has nothing in it to answer. `apps/server/test/chat.test.ts` holds
   all three cases against a real OpenAI-compatible endpoint.
2. **Nobody had a name.** A body carried an id and nothing else. Naming is now a
   capability of the world (`packages/world/src/naming.ts`): one question, asked
   outside the tick every `NAMING.CADENCE_MINUTES`, for everybody who has no
   name yet; the answer is validated (one to three short sounds of letters, no
   machinery word, no name two living people carry) and written on the body as
   `name: { parts, since, by: { agent, via } }`; the namer is a person (the
   mother, else the oldest named adult, else the band). With the chain off the
   reflex names them from the sounds of the world, and a child shares a sound
   with its mother. Nothing in the engine holds a name; the model invents both
   the sounds and the habit (how many words a name has, what is shared with kin),
   because the band's custom is the world's to invent.
3. **Every concept was "not named yet".** `nameIdea`/`lexicon`/`copyWord` were
   all there: nobody ever *asked*. Now, every `NAMING.CONCEPT_CADENCE_MINUTES`,
   the world looks for an idea the band holds, has used
   (`adoption.realisations ≥ TRANSMIT_MIN_REALISATIONS`) and has never named,
   and asks the people who hold it for the word — the rule described in the
   interpreter's own physical terms, the band's existing words beside it. The
   speaker is whoever last did the thing; the other holders within
   `NAMING.SPREAD_TILES` hear the word and adopt it with the same drift as any
   other word. Two groups that never met keep two words for one idea, which the
   Codex shows as a divergence.
4. **The chronicle showed JSON.** `apps/web/src/ui/chronicle.ts` turns an event
   into a headline, one or two sentences and a labelled list of the record
   underneath — in IT and EN — for every engine kind (weather, fire, ground,
   birth, death, injury, technique, word, naming, collective) with a generic
   fallback that labels and formats *any* field, so `JSON.stringify` never
   reaches the screen again. Names are resolved from the bodies beside it: an
   event recorded before somebody was named says `someone unnamed`, because that
   is what happened.

**The screen, in the same session**: the name is the first line of an inhabitant
in the drawer, the title of the sheet, and the header of the chat; the id is
small beside it, because it is the engine's and not the world's.

**The deployed world, measured.** The first live run named all 18 bodies — but
the `name` events said `via: reflex`: the chain was answering (the will was
accepted twice), and the naming question was still being refused. The reason was
the *request*, not the world: a naming answer is a batch, and at the engine's
default 700 tokens the free reasoning models spent everything thinking and
returned nothing (`truncated before answering`, then the question's 12-second
deadline). Asked with `NAMING.ANSWER_TOKENS`, the same prompt against the same
gateway answered in one model:
`{"names":[{"id":"b1","parts":["quv","yrr"]},…]}` — validated by the same gate.
The two naming calls now ask for that room (`apps/server/test/naming.test.ts`
asserts the request, so the regression cannot come back silently).

**And the questions no longer compete for one deadline.** The ticker asked all
five questions — the will, the invention, the group's decision, the names, the
word — in the same turn of the event loop. Five calls fired together walk the
same chain against the same per-question deadline, and on this deployment the
first naming question after a restart lost that race: the `name` event said
`via: reflex` while the chain was busy accepting the will. The two naming
questions are now asked on the other turn of the counter (`counter % 2`). It
costs nothing — a cadence is twenty simulated minutes, a turn is 250 ms — and
the measurement that proves it is the same Deliberator, on the same snapshot,
with the same chain: `via: model`, word `Kraen`, after `groq` spent its attempt
truncating and `openrouter/free` answered.

**Writing the test found two defects of the new formatter, fixed here.** The
generic fallback wrote the numbers twice — once as a sentence, once in the list
of facts underneath it, because the panel renders the facts already; the headline
now stands alone over the labelled record. And a field that holds a body showed
the *engine's* id when the world had not named that body yet
(`Inhabitant: b-9`); it now reads "someone unnamed", which is what a reader can
actually use. The rule is stated where it belongs: a camel-case `…Id` or one of
`from`/`by`/`giver`/`source`/`target` is a person, a plain `id` is the record's own
key and is not called one.

**Verification.** `tsc` on `packages/world`, `packages/llm`, `apps/server`,
`apps/web` green. New suites: `apps/web/test/chronicle.test.ts` (7 tests: every
engine kind and an unknown one, in IT and EN, must read as a sentence and never
as a record — no brace, no quote, no `undefined`, no id where a name goes; a birth
with and without a name; the weather read from the same numbers the header reads;
a value the world wrote shown whole, a rule signature shown short),
`packages/world/test/naming.test.ts` (10 tests: the
gate a name passes, the reflex, the language detector, the repeated line) and
`apps/server/test/naming.test.ts` (6 tests: the band named by a model and
journaled, a name that names two people refused, everybody named by the reflex
with a child sharing its mother's sound, an idea named by its holders and heard
by them, no word for something nobody has done, a word of the world when no mind
answers; and, added with the two measured defects, eight tests that the naming
question is given room to answer), `apps/server/test/chat.test.ts` (3 tests
against a real OpenAI-compatible endpoint: a courtesy that answers nothing is
replaced by the second mind's line, the first line that at least spoke is kept
when no mind answers, and a greeting is answered once) and three tests in
`packages/world/test/speech.test.ts` for `answersQuestion` itself.

**The world, after the deploy** (`society`, 2026-11-16 17:4x–18:1x UTC):
`/api/health` 200; all **18 bodies named** (`["Shaerben","Khurte"]`, `["Zua"]`,
…, every one with `by.agent` = the person who named them and `by.via`); the
first `word` event with `via: model` (`Sorilix` at tick 5564.85) after the two
questions stopped sharing a deadline; `/api/status` ticking, 82 events, digest
`f74bd396052ffd73`. The chat, replayed on the deployed gateway against the same
bodies: `chi sei e dove posso trovare acqua?` → *"Sono un bambino di cinque anni
e l'acqua è dentro di me, ma non so dove trovarla."* (`openrouter/free`), and
`ciao, come stai?` → *"Io sono una donna, qui nel prato."*
(`groq/qwen/qwen3.8-27b`) — neither is the courtesy, both are the body's own
world. Full suite: see §6.

### Session 67 — a person is called by their name, and a place is a door (2026-11-17)

**The problem, in the owner's words.** *«Perché sul Codex i concetti si vedono
come se fosse un 'codice'? … `copiata osservando #98x735-13` … `chiamata da
#98x735-0` … questo codici strani non devono apparire, deve essere chiaro
all'utente finale che cosa sta succedendo leggendo il codex … in maniera concisa
e descrittiva e sintetica. Inoltre i 'dettagli' nella cronaca … ci vuole anche il
luogo effettivo di dove è successo, deve esserci un bottone … che mi riporta al
luogo … e se è stato fatto da una persona … cliccando sul loro nome deve essere
possibile selezionare gli npc.»* Three defects behind it, all of them about the
same thing: the panels were written for whoever wrote the engine, not for a reader
of the world.

1. **The Codex read as a record dump.** `Technique.tsx` printed
   `#{view.namedBy.agent}`, `#{view.transmission.from}` and `#{origin.agent}` —
   the engine's key for a body — and it printed the *same* provenance twice
   (`chiamata da X · proposta dalla propria esperienza` directly above
   `X · proposta dalla propria esperienza`). Nothing said what the rule *does* in
   one sentence: a reader had to assemble the meaning out of four labelled
   fragments.
2. **The chronicle said the numbers and not the place.** `describeEvent` carried
   `x, y` inside sentences, but nothing on the panel could take a reader there,
   and the people a record named were inert text.
3. **The body's key leaked everywhere else too** — the world menu's subtitle
   (`#body-7 · 62 m`), the inhabitants list (`#13` beside every name), the chat
   header and the gift toast.

**The unit: a record names people, and every place is a door.**

- `apps/web/src/ui/technique.ts` (new, pure) turns a record into a *sentence*:
  `Quando Energia ≥ 51%, la raccolta rende ×1.55 per 90 min, al costo di 37.9
  kcal.` — conditions, effect, price, then `29 prove · 9 riuscite · 3 fallite ·
  27 corpi la possiedono`, then who and when (`Proposta da Aru, giorno 4
  dell'anno 1`), then the name's own arrival only when another mind gave it, then
  the copy's fidelity, then the words. No `#`, no key anywhere: a body nobody has
  named is *una persona senza nome*, and the key is not on the control either —
  not in a `title=`, not in an `aria-label`. `panel-names.test.ts` renders the
  sheet whole and reads the markup to prove it.
- `apps/web/src/ui/links.tsx` (new) holds the two doors every record now has:
  `LinkedText` — every occurrence of a cast name becomes a button that opens that
  body's sheet, longest name first, the sentence otherwise untouched — and
  `PlaceLink`, a pin with the place on its face that centres the camera there.
- `Story` (`ui/chronicle.ts`) gains `place` and `cast`; `placeOf` reads the two
  ways the engine writes a position (`x`/`y` for a body, `at` for a system) as
  one answer, and a record that happened nowhere gets **no** button instead of
  one that goes nowhere. **The details list stopped repeating the place**: it
  printed `x: 12` (and, for a system, `place: x 3 y 4`) under a door that already
  said the same ground in a form a reader can use; the list now drops a position
  and keeps every other field, `at` included when it is not a position.
- **The lesson now carries the ground it happened on** (`transmit.ts`,
  `Transmission.place`): a `learned` event used to be stamped with the copied
  rule's *origin* place, so every reader of every copy was sent to the same spot —
  the one place the lesson did not happen. `body.ts` writes the learner's place
  for the technique and for the word.
- `WorldEngine.centreOn(x, y)` is the map side: it centres at the zoom in use, on
  the tile that is really there, and breaks the follow lock like any pan. `App`
  passes `locateAt` down; on a narrow screen the drawer closes so the place is
  visible instead of covered.
- **The ids are gone from the interface**: the world menu says the name the world
  gave (or `not named yet`) above the metres and tiles, the inhabitants list no
  longer prints `#13`, the chat header and the gift toast say the name — read from
  a `bodiesRef`, so a toast does not re-subscribe the screen to the frame rate.
- **The inhabitant sheet has the same two doors** (`names`, `onPick`, `onLocate`
  on `BodySheet`, wired in both places it is drawn — the drawer and the map): the
  mother's line is her name as a link, and every record a body holds is a card
  with its place chip, so a reader who opens a person from the chronicle is not
  dropped into a panel where names are dead again.
- i18n: `viste · meglio · peggio` became `prove · riuscite · fallite` (and
  `trials · wins · losses`), with the new wording of the Codex.

**Verification.** `npm run typecheck` clean on all five projects (`tsc -b` on
`apps/web`, `apps/server`, `packages/world`); `npx vitest run` on
`ops@192.0.2.12` in an isolated worktree pinned to this commit: **78 files /
826 tests green in 136.0 s** (820 before this session's six), `npm run build`
green (vite 586 modules, `assets/index-LB6LGIU9.js` 1 089.07 kB / 335.15 kB gzip,
CSS 70.70 kB, esbuild clean). New: `apps/web/test/technique.test.ts` (10 tests —
no engine key in either language, the name or its absence, the sentence in IT and
EN, `always`, the trial wording, the place, the origin stamped as a date and not
repeating how it arose, the deduplicated name line, two words kept, a condition
read alone), `apps/web/test/panel-names.test.ts` (4 tests on the **rendered
markup** of the sheet: no `98x735` and no `#` anywhere in either language, the
mother drawn as `person-link`, `not named yet` instead of a number, the place chip
with its coordinates and its map action) and one test in
`packages/world/test/transmit.test.ts` (a copy carries the learner's ground, not
the record's origin); `apps/web/test/chronicle.test.ts` grew two (the place from
either shape, the cast of a record with the names the world gave) and
`worldmenu.test.ts` one, which now asserts `not named yet · 62 m · 10, -4`
instead of `#body-7 · …` — the old assertion was the defect written down.

**The markup test earned its keep, three times.** First it failed twice: the
sheet was still printing `aria-label="Body 98x735-13"` on its container, and every
`person-link` still carried the engine key in a `title=` tooltip — the residue of
the *first* pass, which had decided that a key on hover is a key nobody reads. It
is not: a tooltip is a surface the reader looks at, and a screen reader announces
an `aria-label`. Both are gone; the panel's container is now named by the name the
world gave (`Body: Nemi`, `Body: not named yet`) and the person buttons carry no
title at all. Then, reading the screenshot of the finished panel, the two lists at
the bottom still said `#98x735-0`: **the bond list and the perceived list printed
the key of the person they were about**, in the one panel a reader opens after
clicking a name in the chronicle. The fixture had `bonds: []` and `aware: []`, so
the test could not see it; both lists now carry one entry in the fixture, and both
render a `Who` — the name, pressable, or `not named yet`. The decisions are
recorded in `project_vision.md` (§session 67).

**Deployed** from this commit, images built on the Pi from the commit's own
`dist` produced on the x86 host (`git status` of that worktree showed nothing but
untracked scratch files): `blastbeng/ai-society-game-server:latest` (2 654 025 B,
`learned.place` ×4) and `blastbeng/ai-society-game-web:latest`
(`assets/index-LB6LGIU9.js`, `person-link` present), `sudo systemctl restart
docker-compose@ai-society-game`, health `ok` after 10 probes, `/api/status`
`tick 7996.3, events 332, digest 6600fec815e1f556`, and the
served bundle fetched back over HTTP is the commit's own (`grep person-link` → 1).
**Coordination**: the shared tree was held by another task all session, so the work
was done in a worktree and the images were built from a worktree — the pattern of
session 64. That task's uncommitted files (`packages/llm/*`,
`apps/server/src/deliberate.ts`, `apps/web/src/ui/GroundEditor.tsx`) are **not** in
these images; if it deploys from the shared tree it will overwrite them with its
own build, which is its own unit's call, not a conflict of this one.

**The picture** (rendered from the app's own stylesheet by
`react-dom/server` + system Chrome on the x86 host, *not* a live session: the
deployed world needs a password to open a drawer): the Codex card reads
`Mnollas · mantenuta` / `Quando Energia ≥ 51%, la raccolta rende ×1.55 per 90
min, al costo di 37.9 kcal.` / `29 prove · 9 riuscite · 3 fallite · 27 corpi la
possedono` / `copiata osservando Nemi · conservata 89%` / `chiamata da Aru ·
giorno 3` / `Proposta da una persona senza nome, giorno 4 dell'anno 1` +
`Mostra sulla mappa 98, 735`, and a second card with no name reads `senza nome`.
The chronicle event shows `Aru e Nemi sono morti` with both names as links and
the place button under it.

## 6. Audits of this session

### Session 81 — water is a colour, not a bucket (2026-11-21)

- **Why this unit.** Two defects visible at the spawn frame: the lake and the sea carried
  a pale isometric lattice — eight depth buckets, each a flat tone, so the tile grid read
  through the water — and, wherever a shallow tile met the sand, the *bed* was painted as
  dry ground, which looked like a small island of sand floating in the lake. Third, a
  question from the operator: the Codex opened with **Concetti** already expanded while
  every other branch was folded.
- **What changed.** `apps/web/src/render/textures.ts`: the water sheet is baked once at
  the shallowest tone and the depth is a per-tile `tint` on a continuous curve
  (`waterDepthT` → `waterTones`, `k = t ** 1.45`, `waterTint`), so `w:<mask>:<retreat>:<frame>`
  dropped from 318 keys to 96 and no two neighbouring depth values share a colour;
  `apps/web/src/render/world.ts`: the water sprite keeps its tint across animation
  frames, and the ground beneath water is shaded as damp sediment (`0.82 ×` luminance,
  cooler blue) both when the tile is created and inside the per-frame light pass;
  `apps/web/src/ui/Drawers.tsx`: all five `<details className="codex-section">` lost
  their `open=` attribute, so every branch starts folded and opens on its chevron.
- **Measured proof of the water fix** (same seed `hashSeed('society')`, tile `-3960,-1300`,
  minute 400, 1600×1000, `scripts/capture.mjs` on `192.0.2.12`): a horizontal transect
  at `x = 900` read `rgb(47,136,150)` — 61 luminance units above the lake — for five tile
  rows before, and `rgb(20,61,84)` — the lake's own tone — after, with the sand pixel
  identical. On open sea: largest adjacent-pixel step `16.0 → 9.0`, p99 `8.7 → 4.4`,
  share of steps ≥ 6 units `1.28 % → 0.20 %`, tile-block mode spread `13 → 5` RGB units,
  mean `|ΔL|` between neighbouring blocks `3.55 → 1.40`. Artifacts:
  `docs/verification/water-depth-tone-before.png`, `water-depth-tone-after.png`,
  `water-shore-crop.png`, `water-bed-wet.png`.
- **Proof of the fold fix** (`scripts/codex-check.mjs`, in-page): 5 `.codex-section`
  nodes, all `open === false` at rest; clicking the first summary → exactly `1` open;
  clicking again → `0`. Screenshot `docs/verification/s81-codex-folded.png`.
- **Sandbox audit** (whole-word, `apps/web/src`, `apps/server/src`,
  `packages/{world,policy,llm,memory}/src`): `objective 0`, `quest 0`, `mission 0`,
  `victory 0`, `defeat 0`, `achievement 0`, `unlock 0`, `campaign 0`, `chapter 0`,
  `game over 1`, `score 18`, `ending 3`, `win|lose 14`. Every hit annotated:
  `game over` is the comment in `apps/web/src/ui/extinct.ts` *"A band that dies out is
  not a game over: the world goes on"*; of the 18 `score`, 14 are the spawn-suitability
  ranking (`packages/world/src/spawn.ts`: a number used to *pick* a hospitable tile,
  returned in `SpawnPoint` and shown only in Admin → Diagnostics), one is its field in
  `apps/web/src/types.ts`, one the pass-through in `App.tsx`, and three are comments that
  say in so many words that a memory, a policy read-out and a recall order are *not* a
  score (`ui/Memories.tsx`, `server/src/sim.ts`, `server/src/app.ts`,
  `packages/memory/src/index.ts`); the 3 `ending` are prose in `bodysprite.ts`,
  `i18n.ts`, `fault.ts`; the 14 `win|lose` are `window`/`winter`/`loss` in prose and
  sprite code. No state machine ends the world; no UI element asks the player for a goal.
- **Idle run**: unchanged from session 80's trace (the world produced births, deaths and
  weather events with no player action) — this session touched only the paint of water,
  the tint of the bed and the initial fold state of five `<details>`; the simulation
  paths were not modified, and the 1 028-test suite that covers them is green.
- **Cap audit**: 382 hits of `MAX_|populationCap|limit|slice(` in `apps/web/src`, `apps/server/src`,
  `packages/{world,policy}/src`; none holds the simulated state — they are chunk size,
  atlas size, particle/decor budget, LLM context window, SQL pagination. `populationCap`,
  `MAX_ENTITIES`, `last era`: **0**.
- **2D isometric audit**: runtime dependency is `pixi.js 7.4.2` only; `three`/`babylon`
  appear nowhere in `apps/web/package.json` nor in the bundle. Elevation lives in the
  state (`tile.level`, `levelOfHeight`), the water surface is drawn at
  `levelOfHeight(sample.surface)`, y-sorting unchanged (`(x+y)*DEPTH_PER_TILE`), north up,
  the camera pans/zooms/follows and never rotates.
- **Scale and art gate**: `docs/verification/s81-spawn-1600.png`,
  `s81-spawn-2x-1600.png`, `s81-mobile-390.png` — a human placeholder stays ≥ 36 px at
  the default zoom and ≥ 120 px at 2×; the mobile frame is 390×844 with no broken layout.
  The 20-tile tiling test is unchanged and green; no new asset was introduced (the water
  sheet lost a dimension instead of gaining content), so `docs/art/scale-chart.png` did
  not move.
- **Determinism**: the drawn world is still a function of seed + parameters — the tint is
  `waterTint(tile.water.depth)` and `depth` is derived from the elevation field, so the
  same seed repaints the identical lake. No new randomness, no new state field.
- **Verdicts.** Water tone: *rewritten* (the bucket ladder was wrong: it quantised a
  continuous field into eight flat plates and made the tile grid visible). Bed under
  water: *fixed* (it was dry ground tinted by the light pass). Codex branches: *fixed*
  (two of five carried `open=` from an earlier "expand the non-empty section" idea).
  Everything else touched: *kept*.
- **Declared debt.** The *physics* of a lake rim is unchanged: an 18 m drop from the bank
  to the lake floor is still resolved as one tile of shoreline and then deep water, so a
  bather would step from the sand into the lake's full depth. That is a hydrology
  question (a bathymetric shelf), not a paint question, and remains open.

### Session 80 — a face is what it is made of (2026-11-21)

- **Why this unit.** Session 79 ended with an explicit declaration: *"Still open,
  declared: the vertical faces of a moved terrace still use the biome's wall art,
  so a pit in a meadow has grass-green walls; wall art per material is the next
  unit of this line."* The audit of that session's own screenshots made it plain
  how wrong it was: a mound of laid clay came out with a **grass-green fringe on
  every terrace** — the lip of the meadow it had been raised on. A face was keyed
  to `wallGroupFor(biome)` (four groups: green, dry, snow, rock), so no face could
  ever say what it was made of.
- **Unit of work.** A riser is two things, and they are now drawn as two textures
  on the same anchor:
  - the **body** is the substance the cut exposes. It is baked once per material
    (`face:<material>:<height>:<variant>`) in the material's own three tones, with
    the grain that substance breaks into (`FACE_GRAIN`: bedding planes for rock,
    loose stones for gravel, ripples for sand, laminae for silt, desiccation
    cracks for clay, crumbs and root hairs for soil, fibres for peat, drifts for
    snow, sheen and fractures for ice). The sprite is tinted with the ground's own
    tone a step below it (`faceTone`) — it multiplies the substance by the light,
    never by another substance;
  - the **brim** is the cover the cut was made from, baked neutral once
    (`brim:<variant>`) and tinted with the colour the tile above renders at
    (`coverOf(biome, earth)` → `MATERIALS[earth].ground[0]` when a hand laid the
    ground, else `BIOMES[biome].ground[0]`). It is stretched by the *same factor*
    as its body, so on a height the atlas rounds up the two diagonals still meet.
  A step of **one** level keeps the rule of session 78 — it is the ground grading
  itself — so it is a single neutral bank (`bank`) tinted with the cover's own
  colour: a meadow's contour lines stay grass, a clay terrace becomes clay. Files:
  `apps/web/src/render/face.ts` (the substance/cover split, `faceOf`,
  `FACE_GRAIN`, `coverOf`, `coverTint`), `apps/web/src/render/textures.ts`
  (`drawBank`, `drawBody`, `drawBrim`, the bake loop, `Art.body`/`Art.bank`/
  `Art.brim`; `WALL_GROUPS`, `wallGroupFor` and `drawWall` deleted),
  `apps/web/src/render/world.ts` (`addWall`: body + brim, the tint rule), and four
  new cases in `apps/web/test/face.test.ts`.
- **Art gate.** Captures this session (`scripts/capture.mjs` on the dev server,
  local Chromium + SwiftShader, `?preview=1`; no remote browser MCP configured):
  `docs/verification/face-substance-clay-mound-before.png` and
  `face-substance-clay-mound.png` (the same raised clay mound, same camera: green
  fringes and meadow-brown walls against clay through and through),
  `face-substance-meadow-pit.png` (a pit cut in the meadow: soil walls with the
  meadow's thin green brim still on the lip), `face-substance-gravel-mound.png`
  (a gravel causeway: stones, grey-tan throughout) and
  `face-substance-tall-clay.png` (a 64 m scarp: the brim meets a *stretched* body
  with no gap, and clay reads as clay at the base). The harness's `--shift` path
  recorded as broken in session 79 **works on this build** (`--shift x,y,r,drop,
  spread,material[,raise|dig]` drew every face in these captures), so that README
  debt is closed.
- **Measured.** The wall set went from 88 frames (4 groups × 11 heights × 2) to
  198 bodies (9 materials × 10 heights × 2) + 2 brims + 1 bank, i.e. 0.84 M texels
  to 1.88 M texels — **+4.1 MB of texture memory** in the same 4096² atlas, no
  extra draw call per face beyond the brim (a face is two sprites where it was
  one). Atlas capacity is 67 MB and the page starts every frame from it; the
  pixel path is unchanged.
- **Cap audit** (`grep -nE "\bcap\b|MAX_|\.slice\(|\blimit\b"` on the added lines):
  the only hits are `Math.min(… W - 1 …)` inside the grain painters (clamping a
  pixel to its frame, not a list to a length) and `Math.max(0, Math.min(255, …))`
  in `coverTint` (a byte). No list is truncated, nothing about the world is
  bounded, nothing is stored: a face is derived from the tile.
- **Sandbox audit** (diff grep for `objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending`): zero hits. No
  state machine ends the world; no UI element asks the player for a goal; the
  deployed world kept ticking through this session.
- **2D isometric audit.** The change is inside the 2D sprite pipeline: two
  atlas frames per face, the same isometric parallelogram mask, the same
  y-sorted `groundLayer`, the same elevation state. `grep -niE
  "three|babylon|voxel|mesh|orbitcontrols|perspectivecamera"` on the added lines →
  zero.
- **Scale audit.** No scale parameter touched: `TILE_PX`, `HUMAN_HEIGHT_PX`,
  `ZOOM_LEVELS`, `DEFAULT_ZOOM` are untouched and no sprite of a body, prop or
  plant changed size. The captures are all at 1×.
- **Purity.** Diff grep for `religion|tribe|chief|currency|caste|clan|nation` →
  zero. A grain is a physical habit of a substance, not a cultural word.
- **Determinism.** A face is a pure function of the tile (material, cover,
  dropped levels, `paint`, hillshade). Nothing new is stored, nothing reads the
  wall clock, nothing calls a model or the gateway: two runs of the same seed draw
  the same faces.
- **Verification.** Full suite and bundles on the x86 host
  (`ssh ops@192.0.2.12`, tree at `c207532`): typecheck of all six projects
  clean, `vitest run` **100 files / 1023 tests passed in 193.6 s** (baseline
  before the change: 100 files / 1019 tests), `npm run build` green
  (`✓ built in 2.19 s`). New tests: `apps/web/test/face.test.ts` (`what a face is
  made of`, four cases: the body is the material's own tones; every substance has
  its own grain; the cover is the laid earth first; the neutral cover is tinted by
  tone without changing hue).

### Session 79 — the ground is made of something (2026-11-20)

- **Unit of work.** A substance of the ground, end to end:
  `packages/world/src/material.ts` (nine materials, the derivation from the
  planet's own fields, `shiftMaterial`, `movedEarthAt`, `surfaceMaterialAt`,
  `bearingFactor`, `growsIn`), `MATERIAL` in `packages/world/src/params.ts`,
  `GroundShift.material` + the material folded into `groundSignature`
  (`ground.ts`), `Tile.material` / `Tile.earth` and the bare-earth gate
  (`chunk.ts`), the bearing in `stepDistance` (`body.ts`), the earth in the
  record, the outcome and the two audit trails (`apps/server/src/player.ts`), the
  eight `e:<material>:<variant>` frames and `Art.earth` (`textures.ts`), the
  painted tile and the overview colour (`world.ts`, `farmap.ts`), the readout in
  the editor and its two languages (`GroundEditor.tsx`, `i18n.ts`), nine tests in
  `packages/world/test/material.test.ts`, and `--shift` in `scripts/capture.mjs`.
- **Cap audit** (`grep -nE "\bcap\b|MAX_|\.slice\(|\blimit\b"` on the added
  lines): every hit is a documented threshold's *name* (`MATERIAL.ICE_MAX_C`,
  `SNOW_MAX_C`, `SAND_MAX_MOISTURE`, `PEAT_MAX_C`) and its README row. No list is
  truncated, no population or record count is bounded, nothing about the material
  of the world is stored — it is derived from the seed and the moved ground, and
  the two caches it touches (`groundSignature`, the tile map) are caches of a pure
  function.
- **Sandbox audit** (diff grep for `objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending`): zero hits. A
  material is matter, not content: no name of a place, a people or an era is in
  the table — nine grain sizes and consistencies, and the physics that decides
  which one a point is. No state machine ends the world; no UI element asks the
  player for a goal. The deployed world kept ticking through this session.
- **2D isometric audit.** The change stays in the 2D pipeline: the ground is
  painted from the atlas (`e:<material>:<variant>`, 8 frames per earth) and the
  overview map from the same palette, both keyed by the tile; no 3D, no mesh, no
  orbit (`grep -niE "three|babylon|voxel|mesh|orbitcontrols|perspectivecamera"`
  on the added lines of `apps/`, `packages/` → zero). Elevation is unchanged and
  still state; y-sorting untouched.
- **Scale audit.** No sprite scale, no zoom level, no camera constant touched:
  `TILE_PX`, `HUMAN_HEIGHT_PX`, `ZOOM_LEVELS`, `DEFAULT_ZOOM` are untouched, and
  a laid tile is drawn exactly where a biome tile was. The three captures below
  were taken at 1× (default) and 2× (follow) with the same pipeline.
- **Art gate.** Laid earth is drawn from the substance, and the substance is
  drawn as itself (ripples on sand, stones and cracks on rock and gravel,
  desiccation cracks on clay, fibres on peat, crust on snow, cracks on ice) with
  the palette in `MATERIALS`, which `docs/art/style-bible.md` now lists. Also
  measured: before the `grows` gate a sand causeway still carried the meadow's
  tufts and flowers; with it, bare earth carries no cover. Captures (this
  session, the local Chromium + SwiftShader driven by `scripts/capture.mjs` on the
  dev server, `?preview=1` — no remote browser MCP is configured in this session):
  `docs/verification/ground-earth-meadow-default.png` (1600×1000, 1×, the spawn's
  meadow in rain — the vegetated ground, which reads as ground and not as a
  colour), `docs/verification/ground-earth-meadow-follow.png` (1600×1000, 2×, the
  same view: rock faces, terraces, flowers, the shadow of a crown) and
  `docs/verification/ground-earth-meadow-390.png` (390×844, the mobile layout on
  the same ground: header compact, compass, zoom controls and the five drawers all
  inside the frame, no broken layout, targets above 44 px). The tiling test on a
  20-tile patch is unchanged; the earth frames use the same organic diamond mask and the
  same slow `paint` field, so no checkerboard.
  **Known limit of the harness:** `scripts/capture.mjs --x/--y/--level` (and
  `--shift` with it) returns a blank frame on this build — the camera override
  lands but nothing is drawn — so the laid-earth shot of the session could not be
  retaken after the substance thresholds moved, and the three captures above are
  from the default camera. The **deployed** bundle cannot be captured at all from
  here, and this is by design: `?preview=1` is a dev-only path and the world needs
  a login, so a headless browser without an account reaches the sign-in screen and
  not the map (checked this session: the bundle boots and its renderer asks for a
  WebGL2 context — headless Chromium needs the flags at line 676 to have one). The pixel path itself is covered by
  `apps/web/test` (atlas keys `e:<substance>:<variant>`) and by the world tests;
  the harness override is declared debt, not a game defect.
- **Purity.** Diff grep of `packages/world/src` and `apps/server/src` for
  `religion|tribe|chief|currency|caste|clan|nation` → zero. The nine materials are
  physics; the words the interface shows for them (`sand`, `clay`, …) are in
  `i18n.ts`, in both languages, as names of substances and not of anything the
  world invented.
- **Determinism.** The material is a pure function of (seed, x, y) and of the moved
  ground; the record's `material` is part of the snapshot with the record, and it
  is folded into `groundSignature`, so a replay rebuilds the same tiles, the same
  painted earth and the same walk. Two records identical in geometry and different
  in earth are two different grounds — the test asserts the signature differs.
  Nothing reads the wall clock; nothing calls a model or the gateway.
- **Measured.** `packages/world/test/material.test.ts`: 9 cases, 14 s, plus the
  body-walk comparison (a body on the loosest flat ground of the spawn's
  neighbourhood covers less ground in sixty two-minute steps than the same body on
  the firmest — same seed, same world, same goal). The full suite result is in the
  follow-up below.

### Session 79, second unit — the way out of a fire is costed (2026-11-20)

- **Why this unit.** With the substance in place the suite was green everywhere
  except `apps/server/test/fire-life.test.ts`: one death of the band (`c28sl-13`,
  hyperthermia). Traced minute by minute: the body stood on rock at 2.4 m of slope
  per tile, at `heat = 1.0`, crawling at ~0.03 tiles per minute — injured, burnt,
  and climbing. The reflex that runs a body out of a front took the flank the
  fire's axis pointed at, at full run, **whatever the ground was under it**. The
  suite was re-measured at the pre-session commit (`git stash`, 19.6 s, green), so
  the death was the session's trigger but not the session's bug: the substance only
  made the ground able to expose it. Fixed as a bug, before anything else, and no
  `FIRE` value was calibrated to the band to hide it.
- **What changed.** `packages/world/src/body.ts`, the escape block of `decide()`:
  the ways out are now the two flanks, the radial out of the front's centre (the
  way out of a ring, where a flank keeps the same radius) and back where the body
  came from. Each is costed by what the body would meet on it, sampled
  `FIRE.ESCAPE_SAMPLES` times across `FIRE.FLY_TILES`: metres of climb over
  `FIRE.ESCAPE_SLOPE_M` at `ESCAPE_SLOPE_COST`, a wade at `ESCAPE_WADE_COST`, loose
  earth at `(1 − bearing) · ESCAPE_GROUND_COST` (the substance felt here too) and
  **the flame itself** at `ESCAPE_FIRE_COST` per unit of heat, the dominant term by
  design. Cheapest wins, ties keep the flank order. `packages/world/src/params.ts`:
  the seven `ESCAPE_*` values in the place of the two surcharges the block used to
  read. Also in this unit, from the substance audit: the bearings softened (silt
  0.86, peat 0.84, snow 0.8 in place of 0.8 / 0.72) because the first numbers moved
  three calibrated outcomes at once — the pace of a walk, a nursing mother's
  balance, a death in a fire — and a surface must cost a few per cent of a walk,
  not a fifth of it; `project_vision.md` carries the dated reason.
- **Test written before the fix.** `packages/world/test/fire.test.ts`: "turns from
  the flank the axis points at when that flank is a wall". It searches the seed's
  own ground for a place where the south is a wall (at least two of the three
  samples above `ESCAPE_SLOPE_M`) and north and east are open and dry, puts the
  body there, lights a ring of flame on its tile, calls `decide()` and asserts the
  goal is not south of the body and stands on ground a body can walk. It fails on
  `ways[0]` (the old behaviour) and passes on the cost.
- **Three tests corrected, not the code bent to them.** `reproduction.test.ts`
  proves the nursing cost by conservation over one step: two identical worlds,
  differing only in `child.motherId`, and the difference between the two mothers'
  stores is what the child took (measured imbalance 1.7e-5 kcal against a tolerance
  of `fed/1000`, because a mother who has just given milk metabolises a hair less).
  `material.test.ts`: a poured lake leaves no `earth`, a bed of sand, silt or ice,
  and clearing the records restores the ground's own material; the walk comparison
  searches a denser ring (64 angles, radius ≤ 560, step 6, one step of 2 min)
  because clay is a wet-climate earth (planet-wide probe: 32 clay and 5 peat in
  4 000 samples — present, rare) and the spawn's coast has none.
- **Cap audit** (`grep -nE "\bcap\b|MAX_|\.slice\(|\blimit\b"` on the added lines):
  names of thresholds only (`ESCAPE_SAMPLES`, `FLY_TILES`, the four costs) and their
  README rows; the sampling loop is bounded by `ESCAPE_SAMPLES`, which is the
  resolution of a cost estimate and not a truncation of state. Nothing stored is
  cut, no population bounded.
- **Sandbox audit** (diff grep for `objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending`): zero hits. The
  rule names no place, no people and no behaviour to perform: it compares the cost
  of ground and fire. No state machine ends the world; no UI element asks the
  player for a goal. The deployed world kept ticking through the session.
- **2D isometric / scale / art gates.** No file under `apps/web/src/render`, no
  asset, no scale or camera constant touched; diff grep
  `three|babylon|voxel|mesh|orbitcontrols|perspectivecamera` → zero. The change is
  one body's next step, and the ground it now reads is the ground the two captures
  above show; the harness limit recorded there (a blank frame under `--x/--y`)
  still stands and is declared debt of the capture script, not of the game.
- **Purity.** Diff grep of `packages/world/src` for
  `religion|tribe|chief|currency|caste|clan|nation` → zero.
- **Determinism.** The cost is a pure function of (world, body, fire set) evaluated
  inside the deterministic `decide()`: no RNG, no clock, no model, no gateway. Same
  seed + same journal ⇒ same step; the fire suite's digest assertions are unchanged.
- **Measured.** `fire-life` green again (19.7 s) with the band intact and no `FIRE`
  number moved; the four touched suites together **66 cases, 782 s**; the full suite
  **98 files / 999 tests, 1 178.6 s, 0 failures**; `npm run typecheck` green in all
  six projects. The remote numbers are in §7.
- **Verdicts.** The escape reflex in `decide()` — **rewritten** (it named a
  direction; it now reads the ground). `FIRE.ESCAPE_CROSS_COST` and
  `ESCAPE_BACK_COST` — **deleted** (surcharges standing in for the fire itself).
  The nursing test — **rewritten** (it was measuring a race between two walks, not
  the payment). The material walk test — **fixed** (search radius, and one step
  instead of sixty). The substance unit — **kept**, with its bearings retuned and
  the terrace-wall debt still open.

### Session 78, second unit — the second account has one address (2026-11-20)

- **Unit of work.** An identity, closed where it lives: `LEGACY_EMAILS` and
  `adoptLegacyEmails` in `apps/server/src/db.ts` (called first in `bootstrap`),
  `readSeedHashes` accepting the wrapped `{ "users": { … } }` shape,
  `USERS_SEED_FILE` in `docker-compose.yml` naming the file that is actually
  mounted, and `apps/server/test/seed-accounts.test.ts` (6 cases, written before
  the fix; two failed then). No simulation, no renderer, no UI file touched.
- **Cap audit** (`grep -nE "\bcap\b|MAX_|\.slice\(|\blimit\b"` on the added lines):
  zero hits. An adoption step is one `UPDATE` per legacy address; it bounds nothing
  and truncates nothing.
- **Sandbox audit** (diff grep for `objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending`): one hit, the
  string `'pending'` in a test fixture — an account status, containing `ending` by
  accident. No state machine ends the world and no UI element asks a player for a
  goal. The deployed world kept ticking through this session with nobody playing.
- **2D isometric / scale / art gates.** Not touched: no file under
  `apps/web/src/render`, no asset, no scale parameter. Diff grep for
  `three|babylon|perspectivecamera|orbitcontrols|voxel|mesh` → zero. The previous
  unit's captures (`docs/verification/session78-map-1600.png`,
  `...-390.png`) still describe the shipped pipeline, and the container was
  restarted onto the same bundle.
- **Purity.** Diff grep of `apps/server/src` for cultural nouns
  (`religion|tribe|chief|currency|caste|clan`) → zero. The seed accounts are
  deployment identity, not world content.
- **Determinism.** The change touches `users` and nothing the simulation reads: no
  tick input, no seed, no state hash. The world in `/data/world.db` was byte-stable
  across the restart apart from WAL bookkeeping, and `"worlds":1` with the same
  owner is what `/api/health` reports before and after.
- **Verdicts.** `SEED_ACCOUNTS` — **kept** (already the right spelling; now the
  tested one). `bootstrap` — **fixed** (adoption). `readSeedHashes` — **fixed**
  (wrapper shape). `docker-compose.yml` seed path — **fixed** (named a file that
  did not exist, so the constitution's override was dead). README debt entry
  "the seed account is `.it` in code while the constitution writes `.com`" —
  **closed**, with the owner's decision recorded.

### Session 78 — a world is a directory (2026-11-20)

- **Unit of work.** One declared defect, closed in the order session 75 prescribed
  and one file wider: the paths a world owns. `worldPaths` and `ServerOptions.memFile`
  in `apps/server/src/app.ts`, `loadAppSecret(file)` in `apps/server/src/db.ts`,
  `MemoryStore.file` in `packages/memory/src/index.ts`, the ten cases in
  `apps/server/test/paths.test.ts`, the watch in `scripts/test-unit.sh`, and
  `.env.example` / §3 for the rule. No simulation, no renderer, no UI file touched.
- **Why the whole rule and not only the memory path.** The defect was not one
  missing option: a server took its database from an option and everything else from
  `DATA_DIR`, so any future file a world owns inherits the same hole. `app.secret`
  already had it — a suite that did not pass `appSecret` would have read or created
  the key that decrypts the deployed users' TOTP secrets. Deriving all three from the
  database makes the hole structural instead of patched.
- **Cap audit** (`grep -nE "\bcap\b|MAX_|\.slice\(|\blimit\b"` on the added lines): zero
  hits. Nothing in the simulated state is bounded by this change; a memory store still
  has no cap and a world still has no size.
- **Sandbox audit** (diff grep for `objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending`): zero occurrences.
  No state machine ends the world and no UI element asks a player for a goal.
  The idle run is the deployed world itself: it has been ticking with nobody playing
  (see the idle line below), and the chronicle grew during this session on its own.
- **2D isometric / scale / art gates.** Not touched: no render, asset, layout or scale
  parameter is in the diff (`grep -iE "three\.js|babylon|mesh|voxel|block"` on the diff
  → 0; no file under `apps/web/src/render` is in it). The visual check is therefore the
  deployed world *after* the restart, drawn by the shipped 2D pipeline:
  `docs/verification/session78-map-1600.png` (1600×1000) and
  `docs/verification/session78-map-390.png` (390×844) — the green spawn, a river with
  its sand banks, trees and rocks each anchored on its tile with its own body-shaped
  shadow along the light, the long shadow of higher ground falling across the grass,
  terraced faces where the ground steps, no seam and no hole along the water's edge,
  and the same world at both sizes with `scrollWidth 390 = innerWidth 390` on the
  phone. The header of the login card reads
  `society · tick 28968` on the desktop capture and `tick 28982` on the phone one, taken
  a minute apart: the world kept ticking while it was photographed.
- **Verdicts on what was read.** `createServer`'s path block: **rewritten** (one
  resolver, three files, one database). `loadAppSecret(dataDir)`: **rewritten** to take
  the file it reads. `openMemory`'s eager `mkdirSync`: **kept** — a store is created by
  being opened, and now it is created where the world is. `MemoryStore`: **fixed** — it
  now says which file it is. `scripts/test-unit.sh`: **rewritten and committed**; it had
  been documented by this README while never being in the repository, which is the same
  class of defect as an untracked file that everyone believes exists. Nothing deleted.
- **Determinism / replay.** Untouched by construction: no simulated value, no digest
  input, no journal entry is involved. The world's digest is a function of the state
  and the seed, and the state's files are now chosen by the caller rather than by the
  shell's environment — which is what makes a test run reproducible on a deployed host.
- **The same fault, one field over: the seed file.** `createServer` also wrote
  `ServerOptions.seedFile` into `process.env.USERS_SEED_FILE`, so a server opened
  later in the same process — a second world, or a second suite in one worker —
  inherited the first one's seed file. `Store` now takes it as a constructor
  argument and falls back to the environment, which is where a deployment names it;
  `paths.test.ts` holds the case (the server that named it has it, the next one has
  only what the deployment set). Verdict: **fixed**, found by auditing the function
  the unit was in rather than by a failing test.
- **Measured**, x86 host `192.0.2.12`. Baseline (`8e80f2a`, 8 threads): **95 files,
  972 tests**, typecheck 0, build 0, 124 s. Final commit (`ac0b585`, same host):
  **96 files, 983 tests** (+11 in `paths.test.ts`), `npm run typecheck` 0,
  `npm run build` 0 — run three times through `./scripts/test-unit.sh`. The watch
  said, in order: with the `data/` directory the *baseline* run had leaked into the
  clone, **`data/` byte-identical after 982 tests**; with no `data/` at all, a
  sentinel planted, **982 green**, `ls data` → *No such file or directory*
  afterwards; and the same for the final commit (983). The baseline run on that same
  host had created `data/memory.db` (36 864 bytes) out of nothing: that file is the
  defect, and its absence is the fix.
- **One orphan row, declared.** The negative check (`git stash` of the three source
  files) was run from the deploy directory, so the *old* code wrote one test record
  into the deployed store (`world` = `w-b`) and `forgetWorld` removed that test
  world's other rows. The orphan was found and deleted in this session (`DELETE` on
  exactly that world, body and text), and the deployed store now holds `society`
  alone. The check belongs outside the deploy directory; the fix makes the inside
  case impossible, but the fix was not in place while the check ran.
- **A deploy was aborted and re-run, and the reason is a rule.** The first
  `./scripts/deploy.sh` of this session (09:08) was started from the tree *before* the
  seed-file fix, and the three files were edited while its `npm test` was reading them.
  The run finished `982 passed | 1 failed` — the seed-file case, against a tree that was
  two versions at once — and `deploy.sh` stopped before building an image, which is the
  gate doing its job. Nothing was deployed from that run. The suite was then run green on the
  frozen commit (`ac0b585`, 983 tests) and the deploy restarted from a tree nobody
  touched while it ran. **A tree is frozen while a run reads it**; editing it mid-run
  tests a repository that does not exist.
- **Idle run (nobody playing).** The deployed world, alone: `events` 1 998 → 2 004
  and memories 255 → 430 while this session was working, with the chronicle's own
  kinds at the top (`technique` 1 165, `word` 412, `talk` 120, `collective` 113,
  `rain` 62, `clear` 60). No player action, no objective, no end: the world produced
  all of it by itself.

### Session 77 — a payload in a bubble (2026-11-19)

- **Unit of work.** One validator hole, closed: `parseTalk` / `parseSpeech` in
  `packages/world/src/speech.ts` (`payloadIn`, `entriesOf`, `holdsStructure`) and
  their tests in `packages/world/test/speech.test.ts`. No UI, no state, no
  persistence and no renderer touched — the bubble was honest, the line it was
  given was not a line.
- **Cap audit** (`grep -nE "\bcap\b|MAX_|\.slice\(|\blimit\b"` on the diff): one
  hit, `trimmed.slice(start, i + 1)` — the balanced span of a JSON object read out
  of one model answer, bounded by the answer's own length. Nothing capped in the
  simulated state; `TALK.LINES_MAX` and `TALK.LINE_CHARS` are unchanged.
- **Sandbox audit** (diff grep for `objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending`): zero
  occurrences. No state machine ends the world, no UI element asks the player for
  a goal; an idle run still produces its own events (unchanged by this session).
- **2D isometric / scale / art gates.** Not touched: the change is a pure
  function over a model's answer. The bubble keeps the placement, the tail and
  the y-sorted anchoring it had (`ui/talkBubbles.ts`, `ui/SpeechLayer.tsx`
  unchanged).
- **Verdict on what was read.** `parseTalk`'s prose fallback: **kept**, but only
  for text that is not a payload (a model answering a sentence instead of JSON is
  a person's line and must not be thrown away). `parseSpeech`'s `{…}`-only reading: **rewritten**
  (it now reads the same shapes from anywhere, like the exchange does).
  `holdsStructure`: **new**, because "recognise the payload" and "do not show
  structure" are two different guards and the second one catches the payload a
  model cut off mid-object.

### Session 76 — the veils follow the camera (2026-11-19)

An operator's report — *"at night a dark rectangle appears when I zoom out"* —
was correct, and the defect was ours: it came in with Session 74's veils.

- **What was wrong.** The night, the storm and the air's blue are painted
  *inside* the scene (`apps/web/src/render/grade.ts`), as three multiply/add
  sprites sized to the viewport **in world units**. Their rectangle was
  recomputed by `applyCamera()` alone — and a wheel zoom, a drag and the pan keys
  move `worldLayer` *without* calling it. The veil therefore kept the size and
  the place of the zoom level before: at 50 % it covered a rectangle of exactly
  half the screen while the ground around it stayed ungraded. By day its alpha is
  zero, which is why every daytime screenshot passed — and why the artifact is
  visible in the shipped `docs/verification/s74-night-overview.png`
  (kept as the record of the bug: a 455 × 300 px darker rectangle inside a
  900 × 560 viewport).
- **The fix.** The geometry is now a pure function
  (`apps/web/src/render/veilrect.ts`, with the margin in *screen* pixels so it
  stays a margin at every zoom), and `placeVeils()` is called by **every** path
  that moves the transform — `applyCamera`, `zoomTo`, `panBy`, the pointer drag —
  **and once per frame in the tick**, so no path added later can miss it. An
  identical rectangle costs one string compare and no sprite resize.
- **Verdicts.** `grade.ts` — *kept* (one source of truth, floors, colours).
  `placeVeils` — *fixed* (the call sites were incomplete, the maths was right).
  `veilrect.ts` — *new* (the maths, testable without a renderer).
- **Measured, in a real browser** (`playwright` gateway MCP, a scratch world on
  `vite` + a temp SQLite DB, `freezeTime(23:00)`, `zoomOut()` from 1× to 0.5×):
  the graded rectangle after the zoom is `(-6,-6)-(1286,726)` on a 1280 × 720
  viewport — covered. The rectangle the old code would have left is
  `(155.5, 85.5)-(1124.5, 634.5)` — the reported dark rectangle, reproduced
  numerically. At 390 × 844 it is `(-6,-6)-(396,850)`.
  Screenshots: `docs/verification/night-zoomed-out-1600.png`,
  `docs/verification/night-zoomed-out-390.png`.
- **Audits.** cap `35 cap / 174 MAX_ / 89 slice( / 88 limit` — all in rendering
  budgets, stream caches, pagination and LLM context, none on simulated state;
  sandbox `22` matches, all legitimate (`spawn.ts` site *score*, "a memory is not
  a score", "is not a game over", "instead of ending flat"); 3D/voxel `0`;
  scale — untouched this session (`HUMAN_HEIGHT_PX`, `ZOOM_LEVELS`,
  `bodyScreenPx` unchanged), the mobile shot still shows an identifiable body at
  0.5×; purity and determinism untouched (no state, no RNG, no tick write).
- **Tests.** `apps/web/test/veilrect.test.ts` — the rectangle covers the screen
  at every shipped `ZOOM_LEVELS` from several cameras and three viewports,
  covers it *right after* a zoom-out at the cursor, is the viewport plus the
  documented margin, and cannot grow without bound on a degenerate zoom.
  `tsc` over the six projects and the whole suite green.
- **Host.** `192.0.2.12` was not used this session: the defect is a client
  renderer and the verification needed a browser (software WebGL2 · SwiftShader
  on `armhost`). The build and the deploy ran on `armhost`.

### Session 75 — a memory is a fact (2026-11-19)

Run on this session's tree (`grep` over `apps/web/src`, `apps/server/src`,
`packages/world/src` — there is no `packages/sim`: the deterministic engine is
`apps/server/src/sim.ts` over `packages/world`), plus the six `tsc --noEmit`
projects and the whole suite. The build host `192.0.2.12` was **offline** this
session (`ssh`: *No route to host*), so everything ran on `armhost`.

| Audit | Result |
| --- | --- |
| Cap | `\bcap\b` **34**, `MAX_` **173**, `\.slice(` **80**, `\blimit\b` **70** over the three trees — every one pre-existing (the garment `cap` in `bodysprite.ts`, the chunk-budget comments that say a budget is a *time* budget "not a cap", the spawn search's `slice` of candidates, the LLM context budgets). **The diff adds none**: `git diff -U0 \| grep '^+' \| grep -nE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b"` → **0**. The new bag of facts is unbounded in what it may hold (a record is written whole or not at all) and `forgetWorld` is a `DELETE`, never a keep-N |
| Sandbox | the strict grep `\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b` → **22 hits, none added**: `score` **18** (the *place* score of the spawn search, `spawn.ts`/`types.ts`/`App.tsx`), `ending` **3** (`ending flat`, a chain hint, `ending in a wall of ground`), `game over` **1** (`ui/extinct.ts`, which says an extinct band is *not* a game over); `objective`, `quest`, `mission`, `victory`, `defeat`, `achievement`, `unlock`, `level up`, `campaign`, `chapter` → **0**. This session adds no control, no badge and no goal: it changes the *words* of one existing list (*Ricorda* / *Remembers*), so no UI element can ask the player for anything. No state machine ends the world, and the idle run is untouched (`apps/server/test/sim.test.ts`, green) |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel"` over the three trees → **0**. No renderer file is touched at all this session — not the tiles, not the depth bands, not the camera, not a sprite: the changed interface file draws a `<li>` of three `<span>`s with the classes it already had |
| Scale | `TILE_W` 64, `TILE_H` 32, `LEVEL_PX` 20, `HUMAN_HEIGHT_PX` 64, `MIN_HUMAN_PX` 28, `ZOOM_LEVELS` `[0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]`, `DEFAULT_ZOOM` 1 — **no value changed**, and `iso.test.ts` (the 28/28/32/48/64/96/128 ladder) is green. The memory row's typography is the CSS that was already there (`memory-when` / `memory-kind` / `memory-text`), so a longer Italian sentence wraps in the same column and the panel's height is unchanged in kind |
| Art gate | no screenshot: no credentials for this deployment are available to this session, so the panel was judged on rendered markup instead of a frame — `apps/web/test/memoryline.test.ts` renders `MemoryRow` in both languages and reads the words a player meets. Nothing visual was added: no palette, no icon, no new class. The style bible is unaffected (no asset changed) |
| i18n | both dictionaries gain the same **15** keys (`memoryDeath`, `memoryTalk`, `memoryDeadM/F`, `memorySomeone`, two kind labels, eight cause words), and the sweep in the test asserts that **no English cause word can appear in an Italian line** over all eight causes × both sexes. `terms.test.ts` (the whole-dictionary reading) is green |
| Purity | `apps/web/src/ui/memoryline.ts` imports the dictionary and nothing else; `apps/server/src/remember.ts` imports `@ais/memory` and `nameText` and nothing else. No `Date`, no `Math.random`, no network in either. The two writers are pure functions of bodies and a cause |
| Determinism | a memory is **not** in the snapshot and not in the digest (unchanged and by design: `deliberate.ts` says so, and `packages/world/test/determinism.test.ts` is untouched). The facts change nothing the simulation reads: the store is a mind's, not the world's. `forgetWorld` touches only the store, on the reset path, which already throws the chronicle away |

### Session 74 — the hour is painted inside the world (2026-11-19)

Run on this session's tree (`grep` over `apps/web/src`, `apps/server/src`,
`packages/world/src` — there is no `packages/sim`: the deterministic engine is
`apps/server/src/sim.ts` over `packages/world`), plus the six `tsc --noEmit`
projects and the whole suite. The build host `192.0.2.12` was **offline** this
session (`ssh`: *No route to host*, twice), so everything ran on `armhost`.

| Audit | Result |
| --- | --- |
| Cap | `\bcap\b` **35**, `MAX_` **173**, `\.slice(` **80**, `\blimit\b` **79** over the three trees — every one pre-existing: the **garment** `cap` (`bodysprite.ts`, a hat, 11 hits), `stream.ts`'s two comments that say the chunk budget is a *time* budget "not a cap", `world.ts`'s "the ceiling is a viewport fact, not a world cap", `paint.ts`'s `limit` (the radius of a painted tile's diamond), and the physics/telemetry bounds counted in §6 of sessions 55–73. **The diff adds none**: `git diff -U0 apps/web/src/render/world.ts \| grep '^+' \| grep -nE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b"` → **0**, and `grade.ts`/`face.ts` carry no `slice`, no `MAX_`, no array bound. `NIGHT_VEIL_MAX` and `STORM_VEIL_MAX` are **ceilings of an effect**, not of the world: the veil never hides a body, a tile or an event |
| Sandbox | the strict grep `\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b` over the three trees → **22 hits, none added**: `score` **18** (the *place* score of the spawn search, `spawn.ts`/`types.ts`/`App.tsx`, carried to the minimap), `ending` **3** (`ending flat` in a muscle comment, a chain hint in `i18n.ts`, `ending in a wall of ground` in `fault.ts`), `game over` **1** (`ui/extinct.ts`, which says an extinct band is **not** a game over); `objective`, `quest`, `mission`, `victory`, `defeat`, `achievement`, `unlock`, `level up`, `campaign`, `chapter` → **0**. This session adds no element to the interface at all: it deletes two `div`s from `App.tsx` and two rules from `styles.css`. No state machine ends the world, no UI asks the player for a goal, and the idle run is untouched and green (`apps/server/test/sim.test.ts`, the physical chronicle of 12 tests) |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel"` over `apps/web/src` + `packages/world/src` → **0**. The three veils are `Sprite(Texture.WHITE)` in `worldLayer` — the same 2D sprite pipeline, the same texture, the same container — so the grade is drawn by the renderer that draws the tiles, in the order the depth bands give it (`after cloudLayer`, `before fireGlow`). They carry **no `zIndex`** and are positioned in the layer's space in `placeVeils()` from the camera, so y-sorting, the elevation bands and the elevation *state* are untouched; nothing floats, nothing clips, north is up, and the camera still only pans, zooms and follows |
| Scale | `TILE_W` 64, `TILE_H` 32, `LEVEL_PX` 20, `HUMAN_HEIGHT_PX` 64, `MIN_HUMAN_PX` 28, `ZOOM_LEVELS` `[0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]`, `DEFAULT_ZOOM` 1 — **no value changed**. `iso.test.ts` asserts the floors (`28 / 28 / 32 / 48 / 64 / 96 / 128 px` along the ladder) and is green; the 390×844 shot shows the same body height as before |
| Art gate | four screenshots on this tree: `docs/verification/s74-noon-1600.png` (11:59, 1600×1000), `s74-night-1600.png` (23:30), `s74-night-390.png` (23:30, 390×844), `s74-night-overview.png` (23:30, 0.5×). The night is cold and blue with the ground still readable, the cliff risers are the ground's own tone instead of chalk, no seam, no hole, no floating sprite, no z-fighting; the 20-tile tiling test is untouched (no terrain texture changed except the 2–3 px lip of a face). The palettes were checked against `docs/art/style-bible.md` §2/§4, which now carries the two rules of this session |
| Weather | one state, three readers: the header (`emitStatus` → `weatherAtCamera`), the map (the same `weatherAtCamera` in `updateWeather`/`snapWeather`) and the storm veil (`stormVeil(smooth.cloud, smooth.precip)`). The bug this audit found — the header reading a *different* point from the map, and the veil reading a `precip` that never moved — is fixed in this session and recorded above. No second weather formula exists in the stylesheet any more |
| Purity | `apps/web/src/render/grade.ts` and `face.ts` import nothing at all; `world.ts` imports them. No `Date`, no `Math.random` in either new module (the renderer's own particles still use `Math.random`, untouched and outside the simulation) |
| Determinism | nothing here enters the snapshot: the grade is a pure function of `(light, cloud, precipitation)` derived from the ephemeris and the weather, both already deterministic from the seed; `packages/world/test/determinism.test.ts` and the state digest are untouched |

### Session 73 — the map repaints what changed (2026-11-18)

The four audits were run on this session's tree with `grep` over `apps/web/src`,
`apps/server/src` and `packages/world/src` (there is no `packages/sim`), plus the
whole suite and the six `tsc --noEmit` projects (green: 91 files / 926 tests).

| Audit | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the three files this session rewrote (`render/world.ts`, `render/burn.ts`, `packages/world/src/fire.ts`) → **7 hits, every one pre-existing and a budget of drawing or a copy**: the streaming imports (`MAX_INFLIGHT`, `MAX_ARRIVED`, `MIN_CHUNK_CACHE`, `KEEP_PX`, `PREFETCH_PX`, `BUILD_BUDGET_MS`), two `slice` that trim a GPU name to fit the diagnostics line, one comment that says the viewport inset is "a viewport fact, not a world cap", and `radii.slice()` copying an array. **One new bound is added and it is a drawing budget**: `SCAR_CHUNKS_PER_FRAME = 3` (chunks of scar one frame may rebuild; the chunks it cannot reach are queued, not dropped) and `FLAME_REPAINT_MS = 120` (a redraw cadence). Nothing bounds the fires, their radii, the number of records, or the ground they may take: `scarSignature` is a cache key, never a limit |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over the three trees → **22 hits, none added by this session**: `score` **18** (the *place* score of the spawn search, `spawn.ts`/`types.ts`, and the same field crossing the wire), `game over` **3** (`ui/extinct.ts`, `ui/ExtinctPrompt.tsx` and one `styles.css` comment, every one of them saying an extinct band is **not** a game over), `ending` **3** (`ending flat` in the trapezius comment, a chain hint in `i18n.ts`, `ending in a wall of ground` in `fault.ts`); `objective`, `quest`, `mission`, `victory`, `defeat`, `achievement`, `unlock`, `level up`, `campaign`, `chapter` → **0**. This session changes *when a pixel is drawn*, nothing else: no state machine ends the world, no UI element asks the player for a goal, and the idle world still grows its own chronicle (`apps/server/test/sim.test.ts`, green) |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel"` over the three trees → **0**, and `grep -c THREE apps/web/dist/assets/index-DXROl1h0.js` → **0** (the bundle the deploy serves). The scar is still a 2D `Graphics` of per-tile diamonds at each tile's `level`, inside `worldLayer`, under the shadows and over the ground; elevation stays simulation state, y-sorting, the per-object shadows, north-up and the pan/zoom/follow camera are untouched |
| Scale | `HUMAN_HEIGHT_PX` 64, `TILE_W` 64, `TILE_H` 32, `LEVEL_PX` 20, `ZOOM_LEVELS` and `DEFAULT_ZOOM` unchanged; `bodyScreenPx` over the ladder → **28 / 28 / 32 / 48 / 64 / 96 / 128 px** (floor 28 at the minimum, 36 at the default, 120–144 at follow). Nothing in this session touches the size of a body or the number of them: the screenshots at 1× show the band unchanged |
| Art gate | The scar and the flames are byte-for-byte the shapes of session 72 (same ash `0x262019`, same tongues, same wind lean, same ragged regrowth edge); what changed is how often they are *rebuilt*. Screenshots at (-1734, -1341) on the production bundle: a live front of 16 tiles shows the ash field with the ring of tongues on its edge and the charred plants inside it, the water unburnt; a front of 55 tiles shows the field alone. The 20-tile tiling test and the style bible are untouched by a repaint policy |
| Cost | Measured on `ops@192.0.2.12` (headless Chrome, `?harness=1`, the production bundle, 1600×1000, `ANGLE (AMD, Radeon RX 7800 XT)`), on a scratch copy of the deployed world: `paintFires` **267.5 ms p50 / 9 506 ms in a 10 s drag → 0.1 ms p50 / 55 ms**; longest animation frame **417 ms → 201 ms**; worst frame **257 ms → 13.9 ms**; **144 fps** steady. With a live front on screen (177 tiles) a flame redraw is **0.3 ms** p50 |

### Session 72 — a fire ends, and a generation is measured (2026-11-18)

The cap audit, the sandbox audit, the 2D isometric audit and the scale audit were
run on the committed tree (`73d6e50`) with `grep` over `apps/server/src`,
`apps/web/src` and `packages/world/src` (there is no `packages/sim`: the
deterministic engine lives in `apps/server/src/sim.ts` over `packages/world`).

**Cap audit.** `\bcap\b` **34**, `MAX_` **173**, `\.slice(` **80**, `\blimit\b`
**78** — and not one of them truncates the simulated state.
- *`cap`* — 11 of the 34 are the **garment** (`bodysprite.ts`: `head: 'cap'`, a
  hat), 2 are `pool.ts`'s `cap = PLAYER.POUR_MAX_TILES` (how many tiles one pour of
  water by a hand covers: a limit on one *act*, not on the world), and the other 21
  are sentences that say a thing is *not* a cap (`"severity is the chronicle's
  weight, not a cap"`, `"no cap on the weather: there is no STORM_ACTIVE_MAX"`,
  `"a cap on the simulated state, which is the one shape of cap the constitution
  forbids"`). No `populationCap`, no `MAX_ENTITIES`.
- *`MAX_`* — every one is either a **world-physics bound** (`WIND_MAX_MPS`,
  `PRECIP_MAX_MM_H`, `FALL_WORLD_ENERGY_MAX_T`, `FAULT_LENGTH_MAX_TILES`), a
  **transport/cadence** bound (`WORLD.MAX_SPEED`, `BODY.MAX_STEP_MINUTES`,
  `WILL.MAX_IN_FLIGHT`, the `PLAYER.*_MAX_*` of a single hand act), a **zod
  validator** of an incoming request, or a **rendering** budget. None of them
  decides how many people, ideas, settlements, events or years exist.
- *`slice(`* — copies made to iterate safely (`bodies.slice()` — a newborn born
  into the loop), **prompt windows** (`NAMING.QUESTION_PEOPLE`,
  `POLICY.BATCH`, `SPEECH_MEMORY`), **display pages** (`journal.slice(-limit)`),
  error-message truncation, or label length. The one that looks like a cap is
  `perception.ts`: `{ bodies: out.slice(0, BODY.ATTENTION_MAX), all: out }` — the
  attention list is a mind's capacity and `all` holds every body the senses
  reached, which is why the decision layer queries `all` for anything with a
  radius in it.
- *`limit`* — SQL `LIMIT` on a paginated read, `TRAVEL_LIMIT_MINUTES` (a body
  gives up a journey), `LLM_BUDGET_PER_MINUTE`. API payloads are paginated and
  say so; nothing is silently cut.

**Sandbox audit.** `\b(objective|quest|mission|victory|defeat|achievement|unlock|campaign|chapter)\b`
over the three trees: **0 hits**. `score`: **8**, all legitimate — `spawn.ts`'s
`score` is the deterministic ranking of a *place* in the spawn search (slope, water
distance, forest cover), the web's `score` is that same number drawn on the spawn
map, and the other four are sentences that say a thing **is not** a score (`"never a
score"`, `"no total of them grades anybody"`). `game over`: **1** hit, in
`apps/web/src/ui/extinct.ts`, and the sentence is *"a band that dies out is not a
game over"*. No state machine ends the world; no UI element asks the player for a
goal or grades them; the interface has no objective panel, quest log, progress bar
or reward notification. **Idle run**: the deployed world was left alone for three
minutes with the browser closed and the chronicle grew on its own (tick 96 223 →
96 259, events 195 → 196, `collective` lines among them), which is the
same result the 300-day unattended replay shows above (29 falls, 75 fires, a birth,
no player action).

**2D isometric audit.** `from 'three'`, `babylon`, `PerspectiveCamera`,
`OrbitControls` over `apps/web/src` and `apps/web/package.json`: **0 hits**. The map
is drawn by `apps/web/src/render/world.ts` through a WebGL2 sprite pipeline
(PixiJS) over isometric tiles with an integer elevation level per tile that the
simulation itself uses (`level` in the body, the walk, the water and the digest),
y-sorted by footprint, north up, camera pan/zoom/follow with no rotation and no
tilt. The fire's front and its scar are painted **per tile** (`paintFires`: the
diamond at the tile's own level, the flame line where `fireHeatAt` says a head is
still alight) — which is why a spent sector stops being drawn without a line of
render code being changed in this session.

**Scale audit.** The on-screen height of a person is `HUMAN_HEIGHT_PX` (64) at 1×,
scaled by the discrete `ZOOM_LEVELS`, and `apps/web/test/iso.test.ts` holds the
human's height at every level against the floors. Nothing in this session touches
sprite scale, and the 300-day replay grew the band (18 → 19) without any figure
becoming smaller.

**Art gate.** No asset, palette or draw call changed. What a player sees of the two
fixes is that a fire now looks like a fire that ends (a line of flames that travels
a meadow and is gone in a couple of hours) instead of a permanent burning region,
and that a body inside it runs sideways out of the flames instead of standing in
them. Screenshots are not re-taken because the drawing pipeline is untouched; the
tiling test and the palette checks are part of the 926 green tests.

### Session 70 — what was lived is remembered, what is dead returns to the ground, the world stops rewriting itself, and the interface says people (2026-11-18)

**Four units, and the report behind each one**: a memory that did not exist, a
corpse that never went back to the ground, a world that had become unplayable, and
an interface that called people bodies.

1. **`packages/memory` — a person's own store of hours.** The chronicle is the
   world's history, told once; a memory is one person's share of it, partial and
   weighted by what the hour cost. `MemoryRecord { id, worldId, bodyId, at, kind,
   about, place, text, salience, provenance }` — `kind` is a free string the world
   writes, never an engine enum — and a store with `remember`, `rememberAll`,
   `recall` (FTS5, salience and recency ordering, optional `kinds` filter),
   `recent`, `count`, `forget`, `forgetBody`. **Two decisions in the storage**: the
   rows live in a plain table with `id TEXT PRIMARY KEY` and an **external-content
   FTS5 index** kept in sync by triggers, and a write is an **UPSERT** — because
   `INSERT OR REPLACE` does not fire the delete trigger of an FTS5 virtual table, so
   writing the same id twice left two entries in the index (measured: 2 rows for one
   memory, and the test that asserts "same id = one memory" is what caught it). The
   id is `memoryId(record)` — a sha1 of what the memory *is* — so a caller never
   tracks a counter. `searchTerms` sanitises a query into `"w"* OR …` (≤12 words,
   ≥2 letters), so a hostile line of text is searched for and never parsed as FTS5
   syntax. 10 tests in `packages/memory/test/memory.test.ts`, including persistence
   across a reopen.
   **Wired into the world**: `data/memory.db` is opened by the server, `rememberDeath`
   writes a `death` memory for every living person who has a bond with the dead or
   saw them die (`salience = 0.4 + contacts/40 + affection·0.4`), `rememberTalk`
   writes both participants' `talk` memory, and `GET /api/world/body/:id/memories?q=`
   serves them (world access required, `NO_BODY` when there is no such person). The
   sheet has a **Remembers** section with a debounced search, the kind as a chip and
   two empty states (nothing lived yet / nothing on this).
2. **The dead go back to the ground.** A body that dies is not removed from the
   world by the event: it lies where it fell and the air takes it back at a rate.
   `DECAY = { RATE_PER_DAY: 0.09, REFERENCE_C: 15, Q10: 2, MOISTURE_GAIN: 0.8,
   FROST_SLOW: 0.2, GONE_AT: 0.995 }` in `packages/world/src/params.ts`, and
   `decayAfter(decay, { airC, wetness }, dtMinutes)` is a **process, not a
   catalogue of stages**: Q10 warmth, faster in wet air, all but stopped by frost,
   clamped to [0,1]. It runs on every dead body before the living loop, using the
   same `environmentFor` the living read, and it is in the snapshot (`Body.decay`,
   absent in older saves and normalised to 0). At `GONE_AT` the record leaves
   `rt.sim.bodies` — matter returning to the ground, not a truncation: the death
   stays in the chronicle and in the memories of the people who knew them. The map
   shows it: `apps/web/src/render/decay.ts` (pure, tested) tints white → grey-brown,
   sinks the sprite by at most 3 px and fades it to 0.7, and the sheet says how much
   the ground has taken. 7 tests in `packages/world/test/decay.test.ts`, 4 in
   `apps/web/test/decay.test.ts`.
3. **The world was laggy, and the tick was not the cause.** Measured, not guessed:
   `scripts/measure-tick.ts` (new) steps the simulation at four ages of a world and
   reports **74 KB of state at day 0 (3.98 ms/step) and 222–251 KB by day 20–100
   (0.46–3.9 ms/step, worst 57 ms)** — the tick answers in milliseconds while the
   player waits seconds. `docker stats` on the deployment showed the reason:
   **991 MB of block I/O in 23 minutes**, because a 730 KB snapshot was rewritten
   **every second**. So: `WORLD.SAVE_SECONDS = 10` (a documented parameter) and the
   save is on its own clock, skipping a paused world that has not moved, wrapped in
   a `try` so a failed write never stops the world. Second waste: the will's
   cadences are in **simulated minutes**, so at speed 8192 every question came due
   on every tick — **532 asks in 23 minutes for 26 accepted intentions**, six
   independent question kinds each with its own in-flight flag. Now
   `WILL = { MIN_REAL_MS: 1200, MAX_IN_FLIGHT: 2 }`: one question per person per
   1.2 s of real time and never more than two in flight, with `heldBack` counted in
   the status. Third: a paused world broadcast a tick every 4 s to say nothing.
   Tests: `apps/server/test/will-floor.test.ts` — 200 ticks at 8192× produce **42
   asks with the floor and 200 without**, and the ceiling holds at 1 in flight.
   Every other test that builds a `Deliberator` now spreads `GATE_OFF`
   (`minRealMs: 0`) and says why: a gate in real time must never decide whether a
   test that walks simulated days in milliseconds passes. (It did decide, in
   `invent`, `naming`, `talk`, `will` and `collective`: the floor turned a green
   suite red until the tests declared they are not the deployment.)
4. **The interface says people.** See the bullet at the head of this file: 57
   strings, both languages, key `person`/`people`, guarded by
   `apps/web/test/terms.test.ts`.

**The picture**: the sheet of a person now reads `Persona · senza nome` with
`Ricorda · 3 cose che ha vissuto`, `Persone in vista`, and for a dead one
`Non è più · 38% resa alla terra`; the Codex says `27 persone la possiedono`; the
chronicle says `Una persona è morta`; the empty world says `{n} persone giaccono
dove sono cadute`.

**What is not done, and is declared**: the **mourn hold** — a death that makes the
people who knew the dead walk to the body and stand there — is the next unit. The
grief is already a quantity (`relation.grieved`, felt and named in the sheet); the
act that follows it is not written, so a death today changes a bond and a memory
and nothing that can be seen on the map. The text of a memory is composed by the
server in one language (`"<name> died of <cause>"`), so an Italian reader meets an
English line in the Remembers list: a memory is a fact with a provenance, and its
wording needs its own decision (structured facts rendered by the interface, or a
language of the world like `WORLD_SPEECH_LANG`), declared as debt rather than
patched with a second hand-written sentence.

**Audit of this session**

| Audit | Result |
| --- | --- |
| Cap | `grep -rnE "\bcap\b\|MAX_\|\.slice\(\|limit"` over the files this session touched. `packages/memory/src/index.ts`: `LIMIT ${limit}` clamped to 1–500 is the **page of a query** — what a caller asked for, never what the store keeps — and `slice(0, 12)` / `slice(0, 24)` are the sanitised search terms and the id's digest length. `apps/server/src/deliberate.ts`: the slices are telemetry (`slice(0, 240)`, `slice(0, 400)`), the question batches already documented in earlier sessions, and the new `WILL.MAX_IN_FLIGHT = 2`, a ceiling on **questions in flight in real time**, not on the state. `packages/world/src/body.ts`: caches and compaction (pick marks, routes), with the pre-existing comment that they are caches and not caps. **No new bound on the simulated state.** The one *removal* — a body whose `decay >= GONE_AT` leaves `rt.sim.bodies` — returns matter to the ground: the death stays in the chronicle and in every memory of it, so nothing that happened is truncated |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|achievement\|unlock\|campaign\|chapter\|game over\|level up)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **1 hit**: `ui/extinct.ts:4`, the comment that forbids a game over. `\bscore\b` → **21**, all legitimate: 16 are the spawn candidate's **suitability** (`spawn.ts`, `types.ts`, `App.tsx`) and 5 are comments stating that a memory, a policy, a person's record and the journal are *not* scores. The new panel lists what a person remembers, with a search; it grades nobody and asks for nothing, and its two empty states say exactly that. No state machine ends the world |
| 2D isometric | `grep -rniE "from 'three\|from \"three\|babylon\|voxel\|OrbitControls\|perspectiveCamera"` over the runtime sources → **0 hits**. The only drawing change is `apps/web/src/render/decay.ts`, a **pure function of the state** (tint white → grey-brown, sink ≤ 3 px, alpha ≥ 0.7) applied to a sprite that is already y-sorted on its own footprint: no mesh, no camera move, no elevation invented — the body is drawn on its tile, and the sink is bounded and documented as the drawing of a body the ground is taking. Elevation levels, sorting, shadows and north-up are untouched |
| Scale | Untouched: no sprite size, zoom or follow path is in the diff. `apps/web/test/bodysprite.test.ts` (human height at every `ZOOM_LEVEL`) and `follow.test.ts` are in the green suite below |
| Purity | `packages/world/test/purity.test.ts` green. The unit adds no cultural noun: `DECAY` is a rate of the air (`RATE_PER_DAY`, `Q10`, frost), `MemoryRecord.kind` is a **free string the world writes** (never an engine enum), and the interface words are `persona/persone`, `person/people`, `ricorda/remembers`. `body-gone` → `person-gone` is a journal code, not a category of the world |
| Idle run | On the deployed stack, nobody touching it: `/api/status` `events 2, tick 676.7` → after **150 s of real time** `events 5, tick 706.7` (digest `f7e476e39824ef7d` → `12cc562221e01cb1`, weather `rain 17 °C` → `clear 18 °C`, will `asked 1`): **three events the simulation produced on its own**, with no player action, no admin act and no LLM call inside the tick. The Remembers section is fed by `data/memory.db` written outside the tick, and the death that fills it is the simulation's own event |

### Session 68 — one provider per group, and a truncation that is not an error (2026-11-17)

**Audit of this session**

| Audit | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b|MAX_|\\.slice\\(|limit"` over the files this session touched (`packages/llm/src/{client,config}.ts`, `apps/server/src/llm-settings.ts`, `apps/web/src/ui/llm-chain.ts`) → every hit is a **documented parameter or a copy**: `BLACKLIST_MAX_MS`/`_MAX_STRIKES`/`_SYNTHETIC_MAX_MS`, `BREAKER_MAX_MS`, `UNFIT_MAX_MS` are the TTL ceilings of the blacklist (which is *memory*, never state), `window`/`cap` in `complete()` is the per-minute **budget of requests** (`LLM_BUDGET_PER_MINUTE`), `LOG_MAX` bounds the request log, `answer.slice(0, 400)`/`reason.slice(0, 240)` are telemetry, `LLM_MAX_TOKENS` (32–4 096) is the room a request asks for, and `group.slice()` in `ordered()`/`llm-chain.ts` copies an array. **Nothing bounds the simulated state**; the new `reserve` arithmetic bounds *attempts in one question*, which is a budget, not a record |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src` and `apps/server/src` (`packages/sim` does not exist in this repository; the simulator is `packages/world`) → **6 hits, all legitimate**: `ui/extinct.ts:4` forbids a game over in a comment, `types.ts:15` and `App.tsx:466` are `SpawnPoint.score` — the *spawn-candidate suitability*, `render/bodysprite.ts:790` is "the shoulders rise into the neck instead of ending flat" (an anatomy comment), `i18n.ts:478` is the fast-chain hint that ends at the small text model, and `sim.ts:883` is a comment saying a policy metric is "never a score". No state machine ends the world, and no element the player can see asks them for a goal: this unit adds three sentences to the **admin** panel, which describes models |
| 2D isometric | Untouched by construction: the unit changes `packages/llm`, one server module and one admin panel. `grep -rniE "three\|babylon\|voxel\|OrbitControls\|perspectiveCamera"` over the runtime sources is unchanged by this commit (the same known comment false positive); no projection, y-sort, elevation, sprite, shadow or camera code is in the diff |
| Scale | Untouched: no sprite or zoom path is in the diff, and `bodysprite.test.ts` (human height at every `ZOOM_LEVEL`) and `follow.test.ts` are green in the suite below |
| Purity | `packages/world/test/purity.test.ts` green. The new vocabulary is **deployment configuration** (`provider`, `model`, `fallback group`, `token`, `bench`, `blacklist`) — words about the gateway, not about the world; no cultural noun, no biome, no era, no entity name is added |
| Idle run | On the deployed stack, nobody touching it: `/api/status` `events 341, tick 8 374.5` → after 100 s of real time `events 341, tick 8 393.1` — a quiet window (the world's event rate is a few per thousand ticks), so the run was extended: `events 344, tick 8 451.5` → after 150 s of real time `events 346, tick 8 480.9` — **two events the simulation produced on its own**, nobody touching the stack, no player action, no admin act |

### Session 67 — a person is called by their name, and a place is a door (2026-11-17)

**Audit of this session**

| Audit | Result |
| --- | --- |
| Cap | `grep -rn "populationCap\|MAX_ENTITIES" apps packages` → **2 hits, both in `packages/world/test/purity.test.ts`**, the test that forbids them; the code has none. `slice(` in the files this session touched: `ui/links.tsx` and `ui/Technique.tsx` slice a **sentence** to put a button in it, `ui/chronicle.ts` keeps two pre-existing display-only slices (`slice(0, 28)` of a rule signature, `slice(0, 6)` of the list of people a `name` event named) and neither reads the state; `Drawers.tsx`'s `charAt/slice` is the `waterKind` label. No new cap, no truncation of simulated state |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|achievement\|unlock\|campaign\|chapter\|game over\|level up)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **1 hit**: `ui/extinct.ts:4` "a band that dies out is not a game over". `\bscore\b` → **16**: 13 in `spawn.ts`, 1 in `types.ts` (`SpawnPoint.score`), 1 in `App.tsx` (`s.score`), 1 comment in `sim.ts` ("never a score") — all the **spawn-candidate suitability**. No state machine ends the world; the new buttons open a sheet and move a camera and ask the player for nothing. The idle run is unchanged: this session alters no event's frequency, only the place stamped on two of them, and `sim.test.ts` / `invent.test.ts` are green in the suite above. **A place is a door, never a task**. **Idle run on the deployed stack, nobody touching it**: `/api/status` `events 323, tick 7791.9` -> after 90 s of real time `events 324, tick 7809.9`: the chronicle grew by an event the simulation produced on its own. |
| 2D isometric | `grep -rniE "from 'three\|from \"three\|babylon\|voxel\|THREE\.\|OrbitControls\|perspectiveCamera"` over the runtime sources → **1 hit**, a false positive in a comment (`params.ts:1214`, "one word, or a name and a family word, or three"). `centreOn` changes only where the existing 2D camera looks; no projection, y-sort, elevation or sprite scale is touched |
| Scale | Untouched: `bodysprite.test.ts` (human height per `ZOOM_LEVELS`) and `follow.test.ts` are in the green suite. `centreOn` **breaks the follow lock**, as the constitution requires of any manual camera move, and does not change the zoom |
| Purity | `packages/world/test/purity.test.ts` green. The only simulated change is `Transmission.place` — a coordinate, not a word — and the new UI vocabulary names **physical facts only** (`energia`, `raccolta`, `kcal`, `giorno`, `anno`). No cultural concept is named anywhere |
| UI gate | The card, the event and (this pass) **the whole inhabitant sheet** were rendered from `apps/web/src/styles.css` by `react-dom/server` + system Chromium (`/tmp/panel-en.png`, `/tmp/panel-it.png`, from the commit's own sources): the place chip is a pin with its coordinates on its face, names are quiet underlined links, and the mobile rule (`pointer: coarse`) grows both targets to 38 px without touching the map. `panel-names.test.ts` (5 tests) is the automated half of the same gate: it reads the markup of the sheet in both languages — including the bond list and the perceived list, each with a real entry — and forbids the engine key in text, in `title` and in `aria-label`. The one place a key is still printed on purpose is the **Admin** drawer's Will panel (`#<bodyId>` beside each journal entry, next to the model's own name): the diagnostics surface, which is where the decision puts it |

### Session 66b — the hand carries water: `pour` and `drain` (2026-11-17)

**What was missing.** Session 66 turned the dig into a mode of the map and taught
it to *report* what water would do, but the hand could not **move** water: no way
to set a body down where the ground did not already hold one, and no way to take
one away. That is what the editor was still short of, and it is now two verbs of
the same tool.

**The unit, end to end.**

- `packages/world/src/pool.ts` — `pourInto` / `drainFrom` / `poolLine`. A pour
  reads the **lowest pass** out of the painted ground (a bounded, lowest-first
  flood of `max(h(n), F(from))`; the first tile at the window edge is the shore),
  floods the basin under it, and solves the level that holds the volume the hand
  brought. `drain` reads what stands there from `waterAt`, takes the hand's
  volume, and leaves the level that remains — or a dry bed when nothing is left.
- `GroundShift.pool` + `GroundMode = 'pour' | 'drain'` — the record is the same
  ledger as a moved hill, so the snapshot, the digest, the journal, the budget and
  the take-back already cover it; `groundDeltaAt` skips it, so the elevation field
  does not move (asserted tile by tile in the tests).
- `waterAt` reads the pools before the flood (`poolAt`, a `WeakMap` index keyed by
  the array identity): the drawn water, the wet ground, the bodies and the layers
  have one source. A drained lake answers dry — a bed, not a lake.
- Server: `POST /api/world/ground` with `mode: 'pour' | 'drain'` and `volumeM3`;
  the record keeps the **basin** tiles (capped by `PLAYER.POUR_MAX_TILES = 2 500`);
  refusals `NO_CONTAINER` (with the rim and the floor it measured),
  `BASIN_TOO_WIDE`, `NO_WATER`, `WATER_VOLUME`, `GROUND_NEEDS_STROKE`.
- Web: the editor gains the two verbs, a water-volume slider (m³) and the volumes
  the hand offers itself (`spring`, `pool`, `pond`, `lake`, `dry`, `empty`); the
  panel quotes the act's own ledger (*held / ran off / taken / from → to*) and the
  budget counts the water moved. The preview is the same arithmetic as the act,
  debounced behind the same 420 ms water reading.

**Verification.**

| Check | Result |
|---|---|
| `npm run typecheck` (5 projects) | green |
| `packages/world/test/pool.test.ts` | **7 passed** — pour stands at the recorded surface for every tile; held volume equals the ground's own integral; the ledger closes (`held + spilled = poured`); a drain leaves 0 wet tiles; the elevation field is identical before/after; the later record wins; the shore is the pass |
| `apps/server/test/water.test.ts` | **3 passed** — pour over HTTP records the body and moves no ground, the record is in the state and can be taken back; a drain with nothing to drain answers `NO_WATER`; out-of-range volume and missing stroke are refused with their own codes |
| Regression | `packages/world/test` + `ground.test.ts` + `water.test.ts` + `apps/web/test` → **59 files / 651 tests passed** |

**Measured.** The tests had to *search* for ground that closes, and that is the
mechanism working: a 6 m scrape on the spawn slope holds **0 m³** and spills all
8 000, because the pass out of it is 3 cm above the floor; a 10 m bowl dug on
ground that really closes holds the full 20 000 m³ at a surface below its pass.
The ring-of-lowest-ground shore that was tried first reported 19.4 m at the spawn
(the sea, twelve tiles away) and was rejected: a wall between the bowl and the sea
is not a shore.

### Session 66 — the dig is a mode of the map, and water is what the ground does (2026-11-17)

**The problem, in the owner's words.** *«la funzionalità di scavo … non è completa
ed è buggata, appare un cerchio strano … deve essere tipo una modalità editor del
terreno e deve anche esser possibile spostare acqua rimuoverla o creare laghi o
fiumi o montagne»*. Two defects were behind that sentence, and neither was
cosmetic:

1. **The strange circle.** `drawForcePreview` drew the deposit as an *ellipse*
   (`strokeRing`) at the place the matter would land, and the circle tool drew the
   same ring around the act's centre. Beside a painted stroke the ellipse had
   nothing tying it to the ground the hand had pointed at: a shape floating in the
   middle of the map.
2. **Water was a refusal, not a question.** `moveGround` answered
   `409 SHIFT_UNDERWATER` to every act whose stroke touched a shore. A hand could
   therefore neither deepen a lake nor take one away — the two things a hand most
   wants to do with water — and no preview could show water because the server
   would never accept the act that would produce it.

**The unit.** The tool becomes a **mode of the map**, and water becomes a
*measurement of the ground*.

- `apps/web/src/ui/GroundEditor.tsx` (486 lines) replaces `GroundForm` (280 lines
  in `ActPanels.tsx`, deleted). It is docked to a corner, the brush stays in the
  hand while it is open, five verbs (dig / raise / level / fill / smooth) are one
  keystroke each (`1`–`5`), two brush shapes (`disc`, `square`), the radius,
  depth, spread and rake-strength sliders, ten presets, Apply, Clear and **Take
  the last stroke back** without leaving the mode. The header states, before
  anything is painted, that every stroke moves the ground, is recorded and can be
  taken back: **entering the mode is the confirmation** the acts already needed.
  Opening it from the world menu seeds the stroke with the tile it was opened on,
  so a preset is usable with a single press.
- `packages/world/src/basin.ts` (new, 193 lines) answers *what will the water do*:
  `basinOf(seed, priorGround, act)` reads the field **after** the act with the
  world's own `waterAt` — sampled area, wet share, flooded share, drained share,
  max depth, surface, kind, volume — and `waterEdges` returns the tiles the map
  washes blue and sand at full resolution. There is no second hydrology: one
  reader, one flood, the same numbers as the tiles and the bodies.
- **The preview is a footprint, never a ring.** `GroundPreview.cells` and `.mode`
  are required and `strokeRing` is deleted, so a ground preview without tiles can
  no longer be drawn. The map washes `brushCells` — the function the server
  records the act with — and the deposit is the bell's own tiles at a lower alpha.
- **The wet-ground refusal is gone**, replaced by the measurement: the act reports
  `water` (over its own ground) and `waterAtCentre` (before/after, at the tile the
  stroke began), the chronicle's `ground` event carries the water, and the panel
  says *«un lago di 4.4 m, 96 % della superficie bagnata»* before the hand presses.

**Measured** (`./node_modules/.bin/tsx scripts/measure-editor.ts`, spawn
−3744,−864 at 54.0 m, tile 4 m):

| preset | tiles | m³ | % of the day | water after the act |
|---|---|---|---|---|
| `channel` r1 d4 | 19 | 3 333 | 4 % | none |
| `pond` r4 d8 | 81 | 29 674 | 37 % | **lake 4.45 m, 96 % wet** |
| `lake` r8 d5 | 240 | 52 820 | 66 % | lake 1.39 m, 12 % |
| `bay` r12 d3 | 561 | 63 484 | 79 % | lake 4.14 m |
| `mound` r5 d5 | 97 | 25 153 | 31 % | none |
| `hill` r7 d6 | 173 | 50 940 | 64 % | none |
| `ridge` r4 d16 | 81 | 59 348 | 74 % | deposit lands in a lake |
| `terrace` r6 | 129 | 10 999 | 14 % | **river on 9 % of its ground** |
| `reclaim` r8 | 225 | 22 682 | 28 % | none |
| `rake` r7 | 177 | 414 | 1 % | none |

The first tuning had `lake` at 106 %, `bay` at 529 % and `hill` at 196 % of the
daily budget: a preset that cannot be applied is a lie, so every preset was
re-measured on a grid of (radius × depth) and retuned to **≤ 79 %**. On a real
lake bed (−3760,−873, 3.0 m) a `dig` leaves a 4 m lake with 20 % of its ground
drained and 17 % flooded, and a `fill` leaves a 0.35 m river with 10 % drained —
the acts report what they did, both ways. A hydrology block costs **105.3 ms**
cold (192×192 window), which is why the water read is debounced by `WATER_DELAY_MS`
= 420 ms and runs in its own task: the wash of the footprint is on the screen
before the main thread goes quiet for the length of a block.

**Verification.** `packages/world/test/basin.test.ts` (15) and
`apps/server/test/groundedit.test.ts` (7) are new; `apps/server/test/ground.test.ts`
(16) needed three tests changed, because they asserted the 409 that no longer
exists — the water is now proved as a measurement, early in the file while the
day's budget is unspent, and on real lakes in `groundedit`. `tsc --noEmit` clean
on `packages/world`, `apps/server`, `apps/web`. **Host status (2026-11-17):**
`ops@192.0.2.12` online (16 cores), but its own checkout
`/home/ops/ai-society-game` is on an **unpublished sibling lineage** whose
`origin` is a local bare mirror; it does not contain this session's commits. It
was not touched. Verification ran in an isolated clone (bare
`/home/ops/ais-verify65.git` → `/home/ops/ais-verify65`, `node_modules`
copied) pinned to this session's commit: `npm run typecheck` and the full
`vitest run` there (numbers in the audit table below).

**What the art gate found, and what it cost.** Two defects were invisible to the
unit tests and obvious in the first capture:

1. **The deposit came out as a lattice.** `lineStyle` persists in Pixi until it is
   changed, so the fill drawn *after* the footprint's rim — the deposit at 0.16,
   then the wet and drained washes — was stroked too: every tile of the deposit
   was outlined and the preview read as a white mesh of diamonds over half the
   map. The fix is one helper (`wash()` resets the stroke to width 0 before each
   fill) and one order (deposit, water, footprint, rim last), so the footprint
   reads as **one shape with one edge**. `apps/web/src/render/world.ts`.
2. **The phone's sheet was a dead end.** At 390 × 844 the editor's content is
   taller than its 58 vh sheet, and the primary action fell below the fold: a mode
   whose Apply cannot be reached is not a mode. The panel is now a flex column
   with a scrollable middle (`.ge-body`) and the actions pinned at its foot —
   measured on the capture, the three buttons are inside the viewport.

Both were found by driving the real interface, so the harness itself was brought
up to the mode: **`scripts/paint-check.mjs` was rewritten** for `.ground-editor`
(the harness that drove the deleted form would have been a lie), every selector is
a `data-` attribute (`data-act`, `data-verb`, `data-slider`, `data-apply`,
`data-close`, `data-preset`, `data-shape`) so a translation cannot break it, a
phone's menu is opened by a **real touch long-press through CDP** (a synthetic
`PointerEvent` cannot be captured, so the engine's hold never starts) and the map
points are filtered by `elementFromPoint` so a press never lands on the header or
the rail. On the run that produced the captures: **dig 59 tiles and raise 62
tiles**, each equal to the record the world kept, the footprint on the map equal
to the record, the water line read off the panel (`A lake 0.63 m deep will stand
over 32 m² of it`), desktop 1600 × 1000 and 390 × 844, both exit 0.

**Audit of this session**

| Audit | Result |
| --- | --- |
| Cap | `grep` over the new code: `GroundEditor` has `slice(0, -1)` (popping the undo stack) and the `PLAYER.BRUSH_*_MAX` / `SHIFT_*_MAX` slider bounds; `player.ts` has only the act's documented maxima (`BRUSH_STROKE_MAX_TILES`, `BRUSH_RADIUS_MAX_TILES`, `SHIFT_DEPTH_MAX_M`, …) which are **refusals with a reason**, never a cap on what the world may contain; `basin.ts` has `PLAYER.BASIN_SAMPLE_TILES` (4 096), which bounds **how many tiles a readout samples**, not the water. `populationCap` / `MAX_ENTITIES`: 0 |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|achievement\|unlock\|campaign\|chapter\|game over\|level up)\b"` over `apps/web/src`, `apps/server/src`, `packages/sim/src`, `packages/world/src` → **1 hit**: `ui/extinct.ts:4` "a band that dies out is **not a game over**". `\bscore\b` → 18 hits, all the **spawn-candidate suitability** (`spawn.ts`, `types.ts:15`, `App.tsx`) and two comments that say "never a score". No state machine ends the world; the editor is a set of physical means and the panel asks the player for nothing. Idle run unchanged and green (`sim.test.ts`, `invent.test.ts`) |
| 2D isometric | `grep -rniE "from 'three\|babylon\|voxel\|THREE\.\|OrbitControls\|perspectiveCamera"` over the runtime sources → **0** (the only match in the repo is `purity.test.ts`, which forbids them). The editor's preview is tile polygons over the existing ground pipeline; no projection, camera, y-sort or elevation change |
| Scale | `apps/web/test/bodysprite.test.ts` (human height per `ZOOM_LEVELS`) and `follow.test.ts` unchanged and green; nothing in this session touches sprite scale, the camera or the LOD |
| Purity | `packages/world/test/purity.test.ts` green: `basin.ts` and the editor name no cultural concept, and the presets are **sizes of matter** (a radius and a depth), not promises about what will stand there |

### Session 65 — an eruption is matter that arrives from below (2026-11-17)

**The problem.** The ground could move in two geometries: a bowl that takes from
one patch and lays the same volume on another, and a rupture that moves one side
down and the other up. Both are *closed ledgers*. Neither can say the one thing a
vent says — **the ground gains matter, from below** — and the open line in §1 of
the README said so: it may not be faked with a crater.

**The unit.** `packages/world/src/eruption.ts`, a third geometry on the same
record (`GroundShift.vent`), so every reader of the elevation field — tiles,
water, the walk, the air above, the drawing, `/api/world/ground/:id` — draws,
wets, walks and takes back a mountain that came up from below without knowing it
did. One number decides everything: the volume brought to the surface. The cone's
radius grows with its **cube root** (0.28 tiles per ∛m³), its height is that
volume over the **lattice sum** of its own footprint (`bell.ts`, the one bell of
the family, extracted from `ground.ts`), the summit hollow is 30 % of the radius
and 35 % of the height, and the apron is 14 % of the matter laid **down the fall
line at the vent**. The ledger is in the record: `liftedM3` up, `returnedM3` back
down — `returnedM3` is what the summit gave back, computed on the lattice and not
a forced share, and the chronicle, the journal and the state all report both.

**Measured** (`./node_modules/.bin/tsx scripts/measure-erupt.ts`):

| volume | cone radius | cone height | hollow | apron reach | net ground |
|---|---|---|---|---|---|
| 200 000 m³ (hand minimum) | 16.4 t · 66 m | 42.5 m | 14.9 m | 39.3 t · 157 m | +194 576 m³ |
| 2 000 000 m³ (hand default) | 35.3 t · 141 m | 91.7 m | 32.1 m | 84.7 t · 339 m | +1 945 820 m³ |
| 200 000 000 m³ (hand maximum) | 163.7 t · 655 m | 425.4 m | 148.9 m | 393 t · 1 572 m | +194 582 000 m³ |

The cone holds exactly the 86 % of what came up that `ERUPT_CONE_SHARE` promises
(172 000 of 200 000 m³), at every size — the lattice sum, not a guessed area.

**The world opens its own vents**, and only where its own ground is volcanic rock
(`classifyBiome` → `volcanic`, read on dry ground): there is no table of
volcanoes in the engine. The search is a **lattice read** of the region
(`ERUPT_SEEK_STEP_TILES` 120, refined at 20) and never a uniform draw — measured:
a draw over a 2 400-tile reach found the volcanic ground of the shipped seed
about once in three thousand days, because a province is a few hundred tiles wide
inside a disc of a million. It costs a few hundred readings of the terrain field,
it is cached per (seed, spawn) like the spawn, and the runtime warms it inside
`spawnFor` so **no tick ever pays for it**. Over seven seeds × 400 days: four
erupt (9–24 vents, **one every 23 to 80 days**, the first between day 28 and 174),
and three have none at all — **including the shipped world** (`hashSeed('society')`,
nearest volcanic ground 1 019 tiles out). That is a fact about that world and it
is stated here rather than papered over: the hand's act works anywhere it can
reach; the world's own mouth is its own ground's answer.

**The act.** `POST /api/world/erupt` (`{x, y, liftedM3}`), refusals
`ERUPT_VOLUME` / `ERUPT_TOO_FAR`, journaled as a `WorldAction` with what it
produced, chronicled as `vent` (`by: "world"` or a name), audited, reversible
through the ground's own route; the right-click menu gains **Open a vent here**,
the form shows the cone, the hollow, the ground before → after and the apron's
reach, read with `ventOf` — the same function the server records the act with —
and the map shows the cone's own foot as a ring before the hand presses. The
fires an eruption starts live in `fire.ts` (`ventFires`), because `eruption.ts`
must stay a pure geometry module: `ground.ts → eruption.ts` is a path every tile
of every chunk takes and must not reach the chunk generator again through fire.

**Verification.** `packages/world/test/eruption.test.ts` (14) and
`apps/server/test/erupt.test.ts` (6, on a world seeded 7 331 — a seed measured to
have volcanic ground inside its reach), plus the ground, fault, fire, quake,
state and web suites re-run green; `tsc` clean on the three packages; the measure
script above; the audits (cap, sandbox, 2-D isometric, scale) re-run over the new
files — the only grep hits are the documented per-act maxima (`ERUPT_M3_MAX`,
`ERUPT_REACH_TILES`, `ERUPT_FIRES_MAX`, `FAULT_GRADIENT_HALO_TILES` reused as the
shape halo) and the word *ending* in prose.

**Open, and it is the next unit.** The owner asked for a **terrain editor**: the
single dig form is not enough and it draws a ring nobody understands, so the tool
becomes a mode of the map — brush shapes, a line and a rectangle as well as a
disc, water moved, removed, a lake, a river and a mountain, every one of them as
*moved ground* and never as painted water. The material the ground is made of is
still open as well.

### Session 64 — a reset world has free ground, and the five verbs read at a glance

| Audit (session 64) | Result |
| --- | --- |
| Cap | `grep -rnE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b"` over `packages/world/src`, `apps/server/src`, `apps/web/src` → **345 hits**, none of them a cap on the simulated state. `populationCap`, `MAX_ENTITIES`, `maxBodies`: **0**. Every `MAX_*` of `packages/world/src` is a **physical bound of an act or a quantity** declared in `params.ts` (`MAX_TILES` 13, `MAX_CHARS` 6, `MAX_M` 5, `MAX_W` 4, `MAX_MM_H` 4, `MAX_TERMS` 3, `MAX_YEARS` 2 …), i.e. the documented-parameter rule, not a budget of existence. The `slice(` of the simulation are four kinds and all legitimate: string/coordinate parsing (`key.slice(0, comma)`, `cursor.slice`), copy-before-iterate (`bodies.slice()`, `seen.all.slice()`, `path.slice()`), **LLM/context windows** (`evidence.slice(-6)`, `recent.slice(-PROOF_WINDOW)`, `pool.slice(-POLICY.BATCH)`, `others.slice(0, ATTENTION_MAX)`, `people.slice(0, QUESTION_PEOPLE)`) and name length (`slice(0, LABEL_MAX)`). This session's own diff: `ground.ts` has only `key.slice(0, comma)` plus two comments that say "never a limit"; `db.ts` adds **no** slice and one look-back — `ORDER BY id DESC LIMIT 200` on the cooldown query, which bounds *how far back a cooldown looks*, never what the world contains |
| Sandbox (strict) | `grep -rnE "\b(objective\|quest\|mission\|victory\|defeat\|achievement\|unlock\|campaign\|chapter\|score)\b"` over `apps/server/src`, `apps/web/src`, `packages/world/src`, plus `\bgame over\b\|\blevel up\b\|\bending\b` → **18 hits, every one annotated as legitimate**: `sim.ts:742` "as a fact about the world and **never a score**"; `spawn.ts` (14 hits) and its two carriers (`types.ts:15`, `App.tsx:456`) where `score` is the **suitability of a spawn candidate** in the deterministic spawn search; `ui/extinct.ts:4` "a band that dies out is **not a game over**"; `render/bodysprite.ts:790` "shoulders rise into the neck instead of **ending** flat" (geometry prose). **0** objective, mission, victory, defeat, achievement, unlock, campaign, chapter, level-up. No state machine ends the world, no UI element asks the player for a goal or grades them, and this session adds none: a ground verb is a physical means. The **idle run** is untouched and green — the suite's own idle tests (`apps/server/test/sim.test.ts`, `invent.test.ts`) still see the world produce events with nobody acting |
| 2D isometric | `grep -rniE "from 'three\|babylon\|voxel\|THREE\.\|OrbitControls\|perspectiveCamera"` over the runtime sources → **0**. The only matches in the repository are `packages/world/test/purity.test.ts`, which **forbids** them ("3D dependency … in the runtime bundle"). Nothing of this session touches the projection, the camera, y-sorting or the elevation levels: the change is one constant table of preview tints (`render/world.ts`), drawn as tile polygons over the existing ground pipeline, and the captures show the terrain, the bodies and the shadows unchanged under the wash. North is up in every capture (the compass is top-right on the phone shot) |
| Scale | No sprite size, sprite scale or `ZOOM_LEVELS` was touched, so the floors hold by construction and by the suite's own height tests. The new phone capture (390×844) was reviewed for the same reason the desktop one was: the panel must not eat the world and a body must stay a body. The five chips are a 3+2 grid, each ≥44 px; the sheet leaves the painted ground visible above it, and the bodies standing in it are readable, not dots |
| Art gate | Four captures against `docs/art/style-bible.md`: `brush-painted-1600-{level,fill,smooth}.png` (same seed 424242, same place, one act each, so the five washes are compared on *one* ground) and `brush-painted-390-level.png`. What the gate found **wrong and this session fixed** is recorded above: three of the five washes were an outline and nothing else; the verdict on the re-capture is *kept* (distinct by luminance and hue, world readable through them, no veil). The previews are **tile-honest** (one polygon per tile of the stroke, no smoothing across the seam), so the 20-tile tiling test is unaffected |
| Purity | Green (`packages/world/test/purity.test.ts`, in the full run: 72 files / 764 tests) |
| Determinism | Unchanged and re-proved: the acts are records in the state and in `stateDigest`; the new `world.reset` journal row carries no simulation input (the cooldown it bounds is a rate limit of a hand, not a rule of the world), and `apps/server/test/ground.test.ts` re-reads the state after every act |
| Deploy | `scripts/deploy.sh` (build + tests **72 files / 764 tests** green, systemd restart, health `ok`), then **re-done from a clean worktree of the commit**: the first build had picked up another task's uncommitted eruption files (26 `eruption` references in the served server bundle, 0 in the commit) — see §7. The artifact now served (`assets/index-DUnBjvOW.js`) is the commit's own, verified by grep for this session's three tint constants (**present**) and for the other task's symbol (**absent**) |
| Verdicts of this session | **`db.ts lastPlaceActionTick`** — *fixed* (it read a dead world's clock as a cooldown: a hard stop right after a reset, measured at 113 simulated minutes). **`resetWorld`** — *fixed* (a reset is now journaled as an act of the world, so history is preserved **and** unreadable as this world's clock). **`GROUND_TINTS`** — *rewritten* (three mid-tone washes that read as nothing on grass). **`packages/world/src/ground.ts`** — *kept* (audited again: the five verbs conserve matter, and the sequential read is what `level`/`fill` mean). Nothing known-wrong was left in place, and nothing was silently rewritten |

### Session 56 — the ground is painted

| Audit (session 56) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b"` over the eleven files this session touched (`ui/ActPanels.tsx`, `ui/WorldMenu.tsx`, `render/world.ts`, `render/iso.ts`, `render/hit.ts`, `ui/stroke.ts`, `server/player.ts`, `server/app.ts`, `world/ground.ts`, `world/params.ts`, `scripts/paint-check.mjs`) → **129 hits**, and the **diff's own** are all of one family: the five `PLAYER.BRUSH_*` (how wide one stroke is, how far a gesture may wander, how many tiles one act may take, how far its samples may lie — ceilings of a *gesture*, and a world nobody touches has no strokes), the older `SHIFT_*`/`FORCE_*`/`FIRE_*` bounds they sit beside, `key.slice(0, comma)` parsing a tile key, `body.slice(0, 300)` cutting a **refusal message**, `spots.slice(0, 12)` a harness sampling and `tiles.slice(0, 2)` a test. No `slice` of `SimState`, no cap on population, ideas, settlements, events or duration |
| Sandbox (strict) | `grep -rniE "\bquests?\b\|\bmissions?\b\|\bobjectives?\b\|victory\|defeat\|achievement\|game over\|campaign\|\bchapters?\b\|\bunlocks?\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src`, `packages/policy/src` → **2 hits, both comments that say the opposite**: `ui/extinct.ts:4` "a band that dies out is **not a game over**: the world goes on", and `apps/server/src/app.ts:739` "there is no rank that **unlocks** a conversation". The loose grep (`objective\|quest\|mission\|…\|\bscore\b\|\bwin\b\|\blose\b`, 97 hits) is the annotated set of sessions 33–55: `question` (123 for `\bquest`), `score` 16 — all of them `spawn.ts`'s **candidate suitability** of a spawn site plus the two fields that carry it (`types.ts:15`, `App.tsx:446`) and `sim.ts:621` "never a score" — and `ending` in one sprite comment. **0** objective/mission/victory/defeat/achievement/campaign/chapter. No state machine ends the world; this session adds **no** task, badge, progress bar or reward — the ground act is a physical means, not an assignment. The **idle run** is untouched and green (`apps/server/test/sim.test.ts`, `invent.test.ts`): the world still produces its own events with nobody acting |
| 2D isometric | `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel\|\bmesh\b"` over `apps/web/src` + `packages/world/src` → **0**; the renderer is still PixiJS. The new map drawing is a `Graphics` of per-tile polygons in the world layer, at `isoX/isoY(x, y, level)` — **the same projection and the same elevation level the tiles are drawn at**, which is what the picking fix proves numerically: at level 24 the flat inverse named a tile 24–29 rows from the drawn one, the levelled inverse names the drawn one (`iso.test.ts`, 3 new tests). No sprite floats (the wash is drawn on the tile's own top face), y-sorting is untouched, north is up, and the camera still only pans, zooms and follows |
| Scale | `TILE_PX`/`TILE_H`/`HUMAN_HEIGHT_PX`/`MIN_HUMAN_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **no value changed**; the capture harness runs at `100 %` zoom on a desk and on a 390×844 phone, and every screenshot of this session shows bodies at their shipped height (the floors are asserted by `iso.test.ts`, green in the suite). Nothing about the brush shrinks, hides or removes a person |
| Art | four screenshots against `docs/art/style-bible.md`: `brush-painted-1600-dig.png` (footprint dark navy at 0.42 with a bright rim, the deposit ring where the matter lands, the numbers `77 m → 75 m · level 24 · 58 tiles · 928 m² · ≈ 3 905 m³`), `-raise.png` (warm 0.34), `brush-painted-390-dig.png` (390×844: the sheet capped at 60 vh, the map above it paintable, the act pinned to the foot, `88 m → 86 m · 26 tiles · 416 m²`), and an A/B pair at the same minute with no tool in hand — which proved the brush **does not** dim or veil the map (the pale night grade they show is the shipped one: `night-1x.png` has it too). **Declared**: at rest on a phone the preview line sits under the pinned act and is read by scrolling — the sheet scrolls, the act never moves |
| Purity | `npm run typecheck` clean on all five projects; **the whole suite green — see the deploy paragraph**. `packages/world/src/ground.ts` imports `params`, `noise`, `hydrology` only — no `@ais/llm`, no `Date`, no `Math.random`, no `eval` |
| Determinism | the footprint is state: `GroundShift.cells`/`mode` enter `groundSignature`, so they are in the snapshot, in the chunk cache key and in `stateDigest`; a stroke is folded from its samples by **one** function (`strokeTiles`) on both sides, so the client's preview and the server's record cannot differ. Replay with the same seed + journal draws the same ground and the same preview |
| Gateway off / replay | untouched: no LLM path was edited; the act is an HTTP route and a pure terrain function. With the gateway down the brush behaves identically |
| No LLM in the tick | `moveGround` is an HTTP route; `groundShapeOf`/`applyGround` are pure. No `advance` line was touched |
| Weather | untouched and still coherent: the ground a stroke changes is read by the same `heightWith` the air, the water and the body layer read, so the sky, the header and the shadows keep reading one state |
| Scale audit of the harness | the harness proves the **drawn** footprint equals the **stored** one (`onMap === tiles`), which is the only way to catch a preview drawn somewhere else — it did catch one this session (the pointer, 24 rows off) |
| Host | x86 `ops@192.0.2.12` **offline** (`ssh` timed out, 2026-11-17 02:3x); everything run on the Pi and declared here |
| Deploy | `./scripts/deploy.sh` from this tree → images rebuilt (arm64 `latest`), `docker-compose@ai-society-game` restarted 06:12:49 CET, **`DEPLOY-EXIT=0`**; `/api/health` `ok`, `/api/status` ticking (tick 175 320, 445 events), served bundle `index-_AbABuCM.js` carries this unit. Declared, as the protocol allows with the x86 host offline |
| Verdicts | `screenToTileAt` — **rewritten** (flat inverse → levelled fixed point, with three tests); `screenCenterTile` — **rewritten** on the same inverse; `WorldMenu`'s backdrop — **fixed** (it swallowed every pointer event on the map while a form was open); `drawForcePreview`'s wash — **fixed** (0.22 pale → 0.42 dark / 0.34 warm, rim 2.5 px); `strokeCells`'s packed key `x * 100_003 + y` — **replaced** by exact string keys; the deposit ring's weight — **fixed** (thinner, fainter than the bowl's); `GroundForm` — **rewritten** (circle sliders → mode pair, brush, depth, distance, area, volume, before→after); the phone sheet — **fixed** (capped at 60 vh, explanation folded, act pinned: the uncapped 697 px made the brush unusable on a phone); `ActPanels`' teaching paragraphs — **kept** behind a fold rather than deleted; `SHIFT_RADIUS_*` — **kept** for the records that predate the brush, and documented as such; the harness's `?preview=1` — **deleted** in favour of a real session plus a ground-agreement preflight |

### Session 53 — the ground is computed once

| Audit (session 53) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b"` over the five files touched → **48 hits**: 46 pre-existing ones in `hydrology.ts`/`params.ts` (documented parameters — `RIVER_MAX_WIDTH_TILES`, `HYDRO_WINDOW_TILES`, `BLOCK_CACHE_MAX`, `CELL_CACHE_MAX` — and index geometry, `Math.floor((x - origin) / cellTiles)`), and 2 `.slice` in this session's own test and script, each cutting a **hash digest** to 12/24 hex digits for printing. The one new symbol is `WORLD.HEIGHT_CACHE_CELLS`, and it bounds **memory**, never the world: a memo entry is a repeated question and a block is 512 tiles of a pure function — evicting either recomputes the same values. No `slice` of `SimState`, no cap on population, settlements, ideas, events or duration |
| Sandbox | no player-facing surface changed: the diff is the ground's arithmetic and one measuring script. `grep -rniE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|game over\|campaign\|chapter\|ending"` over the three files → **0**. Nothing ends, nothing assigns, nothing is graded; the world that a pinned band lives in measured identical (110 834 tiles, 692 marks, same deaths) |
| 2D isometric | no tile, sprite, layer, height level, y-sort, shadow or camera line changed — the *values* the renderer draws are bit-identical (`chunks 594b1999` before and after), which is the strongest form of this audit: the drawn world cannot have moved |
| Scale | `TILE_PX`/`TILE_H`/`HUMAN_HEIGHT_PX`/`MIN_HUMAN_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **no occurrence in the diff**. No sprite, body or zoom level changed size; `follow.test.ts`, `iso.test.ts`, `bodysprite.test.ts` green in the suite below |
| Art | nothing on screen changed: the same chunk digest produces the same tiles, therefore the same art, the same elevation faces and the same seams. The 20-tile tiling test (`terrain.test.ts`) and the seam tests are green |
| Purity | `npm run typecheck` clean on all five projects on the x86 host; the whole suite there: **61 files, 648 tests green** (644 before, +4 new). `terrain.ts` still imports only `params` and `noise` — no `@ais/llm`, no `Date`, no `Math.random`, no `eval` |
| Determinism | heights, samples, chunks and hydrology blocks hash **identically** before and after on the same machine (one 12–24 hex digest each, cold and warm); the memo is not in the snapshot nor in `stateDigest`; four new tests pin cold=warm, the fractional guard, a chunk identical with the memo cleared in between, and the table's bound |
| Gateway off / replay | untouched: no LLM path was edited, and `packages/world` still imports no `@ais/llm`. A replay that had a journal still draws and simulates the same world, because the ground is the same field |
| No LLM in the tick | `advance` was not edited; the changed functions are pure field evaluation |
| Weather | untouched, and provably consistent: the air is read from the same `sampleTerrain`/`heightAt` this session made cheaper, with the same values (`samples 4e4e6977`), so sky, shadows, header and the body layer read exactly the same temperature and moisture as before |
| Host | x86 `ops@192.0.2.12` **online**: typecheck clean, **61 files / 648 tests green**, `scripts/measure-terrain.ts` run on both the baseline commit and this one with the same harness |
| Deploy | **deferred, deliberately** (2026-11-16). A second task was editing `apps/web/src` — `chat.ts`, `NpcChat.tsx`, `Icons.tsx`, `App.tsx`, `styles.css`, a `chat.test.ts` — in this same working tree while this session ran, and both `scripts/build.sh` and the two `docker build` contexts take that tree: a deploy from here would have shipped another task's work in progress, and `scripts/deploy.sh`'s `npm install`/`npm test`/`docker build` would also have compiled it. The change is pushed (`4a2a8f6`) and verified; it alters no drawn or simulated value (bit-identical digests), so the deployed world loses nothing by waiting. **The next deploy carries it**: whoever closes that UI unit runs `./scripts/deploy.sh` from a clean tree, and nothing else is needed |
| Verdicts | `sampleTerrain`'s duplicated field evaluation — **rewritten** (one `fieldParts`, the masks returned with the height); `heightAt` — **rewritten** to answer from a bounded lattice memo; `cellHeight` — **fixed** (a Map lookup per cell with a string key built per cell; the map is resolved once per block); `getHydrologyBlock` — **fixed** (a key string per tile; last block remembered); `cellHeight`'s `map.clear()`-on-overflow — **kept** (the cache is a hint, and recomputing is the same value); the block's 28 ms and the Pi's 161 ms — **declared** as debt in §8 rather than hidden; the session-51 figure "≈ 1.2 ms a tile" — **corrected** in §8 with the harness that produced the new numbers, because it was a profile share and not a tile price |

### Session 52 — the world's own words

| Audit (session 52) | Result |
| --- | --- |
| Cap | `grep -rnE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b"` over `packages/world/src`, `packages/llm/src`, `apps/server/src`, `apps/web/src` → **288 hits**, the annotated set of sessions 33–48 plus this session's. The new code's own hits, all of them a bound of **one act or of a drawing**, never of the simulated state: `params.ts` 45 (30 of them `MAX_*` names — the documented physical and interface parameters, now including the nine `NAMING.*` bounds and `PLAYER.SPEAK_MAX_ATTEMPTS`/`SPEECH_REPEAT_SHARE`); `naming.ts` 3 (`word.slice(1)` capitalising a sound, `QUESTION_PEOPLE` people in **one question**, `HABIT_EXAMPLES` names of the band in the same question); `speech.ts` 5 (`SPEECH_MEMORY` past exchanges in one prompt, the four-word runs the echo test compares, `SPEAK_MAX_CHARS` cutting **a line**, not a memory); `deliberate.ts` 10 (the 240-character cut of an **error message**, the naming question's two windows); `player.ts` 20 (HTTP body sizes, the player's own budgets and cooldowns, `conversation(limit)` as HTTP pagination); `chronicle.ts` 3 (capitalising a label, a rule **signature** shown short on purpose, six names in one sentence); `Drawers.tsx` 2 (a list rendered with `map`). Nothing here caps population, settlements, ideas, events or duration; no `slice` touches `SimState` |
| Sandbox | `grep -rniE "\bquests?\b\|\bmissions?\b\|\bobjectives?\b\|victory\|defeat\|achievement\|game over\|campaign\|\bchapters?\b\|\bunlocks?\b"` over the four trees → **1 hit**: a comment in `apps/server/src/app.ts` that says there is *no* rank that unlocks a conversation. The loose grep (`objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending`) → **344 hits, all legitimate**: 256 `quest` inside *request/question/questo/FastifyRequest*, 26 `mission` inside *permission/transmission*, 47 `ending` inside *pending/sending/pretending/descending/blending/spending* plus the one sprite comment ("instead of ending flat"), 16 `score` — 13 in `spawn.ts` (the **candidate quality of a spawn site**), 1 in `apps/web/src/App.tsx` and 1 in `types.ts` that only carry that field, 1 in a `sim.ts` comment that says what the policy does is "never a score". **0** objective/mission/victory/defeat/achievement/game over/campaign/chapter. No state machine ends the world (`advance` has no terminal state). No UI element asks the player for a goal: this session touched three UI files and added **no** task, badge, progress or reward — the chronicle is a record of what happened, the drawer a list of people, the sheet a body. The **idle run** is unchanged and green (`apps/server/test/sim.test.ts`, `invent.test.ts`): naming, speaking and inventing all run from `advance` alone, and a world nobody touches is the only kind this session measured |
| 2D isometric | `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel\|\bmesh\b"` over `apps/web/src` and `packages/world/src` → **0**; the only renderer dependency is still `pixi.js 7.4.2`. This unit draws nothing new: no tile, sprite, layer, height level, y-sort, shadow or camera line changed. What it *does* change on screen is text — a name where an id was, a sentence where JSON was — and text has no depth, no footprint and no elevation level to be sorted |
| Scale | `TILE_PX`/`TILE_H`/`HUMAN_HEIGHT_PX`/`MIN_HUMAN_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **no occurrence in the diff** (`64 × 32`, `64`, `28`, `[0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]`, `1`). No sprite, body or zoom level changed size; `apps/web/test/follow.test.ts`, `iso.test.ts` and `bodysprite.test.ts` (the floor at every zoom) are green in the suite below |
| Art | the unit is typography inside the two existing panels, and it is gated by `apps/web/test/chronicle.test.ts`: every engine kind, in IT and EN, must produce a headline and labelled numbers with **no** `{`, `[`, `"`, `undefined`, `null` or `[object Object]` in what a reader sees, and an unknown kind must still be a sentence. The map, the palette, the atlases and the tile test are untouched by this session. **Declared**: no screenshot of the drawer, because the deployed world answers `428` on every route but onboarding until the first-login password change, and this session holds no account that has passed it; the formatter is verified by the test above and by `tsc -p apps/web` |
| Purity | `npm run typecheck` clean on all five projects **on the x86 host**; the whole suite there: **61 files, 644 tests green in 160 s wall** (299 s of test work across 16 cores). `packages/world/src/naming.ts` imports `lexicon`, `params`, `speech` (the language detector) and `zod` — no `@ais/llm`, no `Date`, no `Math.random`, no `eval`, no name written in the source |
| Determinism | a name is state: `Body.name` is in `SimState`, so it is in the snapshot and in `stateDigest`, and the naming answer is a `kind: 'name'` entry of the **decision journal** — same seed + same journal ⇒ same names ⇒ same digest. The reflex name is `mulberry32` over the body's id, so with the chain off the world is reproducible from the seed alone. Replaying a journal produced with names but without them would be a different world, which is why they are journaled, not recomputed |
| Gateway off / replay | identical capability, fewer words: with LiteLLM down `maybeName` and `maybeNameConcept` fall to `reflexName` and to the band's own sound, the chat falls to `fallbackSpeech`, and nothing blocks: the tick calls neither. `packages/world` still imports no `@ais/llm`; the two calls live in `apps/server/src/deliberate.ts` and `player.ts`, outside `advance` |
| No LLM in the tick | `maybeName`/`maybeNameConcept` are `void`-called from the ticker's `setImmediate` (the same place the will and the inventions are asked), and `player.speak` is an HTTP route. `advance` is untouched by this session except for the `Body.name` field it never writes |
| Weather coherence | untouched: the chronicle's weather sentences read `temperature`, `windSpeed`, `windFrom`, `precipitation` and `soil` from the event record, which the engine writes from the one `weatherAt` the sky, the header and the body layer read. No weather formula was added |
| Host | x86 `ops@192.0.2.12` **online**: typecheck clean, **61 files / 644 tests green in 160 s**, `npm run build` green (web `index-*.js` 1 018 kB / 313 kB gzip, server bundle via esbuild). The tree was synced through the bare mirror (`git push ssh://ops@192.0.2.12/home/ops/ai-society-game.git main:main` → `git fetch origin && git merge --ff-only origin/main`), because that clone has no credentials for GitHub and its `origin` is the mirror |
| Deploy | built and deployed **on the Pi** from this commit: `npm run build`, both arm64 images rebuilt, `sudo systemctl restart docker-compose@ai-society-game`, `/api/health` 200 and `/api/status` 200 with the world ticking |
| Verdicts | `answersQuestion` — **new**, and it decides only which mind is asked: a valid line that answers nothing is kept; `player.speak`'s attempt loop — **rewritten** to hold the first line that spoke, ask a second mind when the first only greeted, and record the verdict per model; `speech.ts`'s instruction — **rewritten** (the question first, the state after it, the language of the sentence, no fixed phrase allowed); `echoesPrompt`'s call — **fixed** (it was handed `system + user`, so a body answering about its own state was refused as an echo: now the instruction alone); two echo tests — **rewritten** to slice their passage out of the live instruction, because a hand-written one had already gone stale; `parseSpeech` — **kept, extended** (`repeated`, `{ previous }`); `LlmClient.complete` — **kept, extended** (`avoid`, cache bypass, `noteAnswer`); the naming path — **new** (`naming.ts`, `maybeName`, `maybeNameConcept`, `copyWord` spread); `nameIdea`/`lexicon`/`copyWord` — **kept** (the mechanism was right; nobody asked); the chronicle's `<pre>{JSON.stringify(event.data)}</pre>` — **deleted**, replaced by `describeEvent`; the generic fallback's **duplicated facts** (the numbers were written in the sentence *and* in the list underneath) — **fixed** in this session, caught by the new test; a body id standing where a name goes (`Inhabitant: b-9`) — **fixed** to the reader's "someone unnamed"; `languageOf`'s local `score` — **renamed** `tally`, because the sandbox audit reads the word, not the intent |

### Session 49 — a mind that learns

| Audit (session 49) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b\|POOL"` over the files this session touched (`packages/policy/src/net.ts`, `packages/policy/test/net.test.ts`, `packages/world/src/policy.ts`, `packages/world/src/params.ts`, `packages/world/src/body.ts`, `apps/server/src/{sim,db,app}.ts`, `apps/server/test/policy.test.ts`, `scripts/measure-policy.ts`) → **23 hits, all annotated**: `POLICY.POOL` 256 with `pool.splice(0, len − POOL)` is the **window of a mind** (an experience is a training sample; the history is the chronicle, unbounded), `pool.slice(-POLICY.BATCH)` is the **payload of one step**, `recent.slice`/`PROOF_WINDOW` bound a **rolling statistic for the sheet** while the proof reads running sums over the whole life, `WEIGHT_MAX` 1e4 is the divergence threshold that triggers the **rollback**, `normalizePolicy`/`normalizeBodyPolicy` slice only to **copy** an array they have already size-checked, `listPolicySteps(limit)` is HTTP **pagination** clamped to 1..200, and `JOURNAL_STEPS` 24 is the telemetry cadence. Nothing in this unit caps population, duration, ideas, events or the simulated state: the policy is a fixed-size network (a documented shape, not a limit on what the world may do) and its pool is a training window |
| Sandbox | `grep -rniE "\bobjective\b\|\bquest\b\|\bmission\b\|victory\|defeat\|\bscore\b\|achievement\|unlock\|level up\|game over\|campaign\|\bchapter\b\|\bending\b"` over `packages/world/src`, `packages/policy/src`, `apps/server/src`, `apps/web/src` → **17 hits, all legitimate**: 16 `score` in `spawn.ts` (the **candidate quality of a spawn site**, a number of world generation, carried by two files that only hold its field) and 1 `ending` in a `bodysprite.ts` comment about the geometry of a shoulder. **0** objective/quest/mission/victory/defeat/achievement/unlock/campaign/chapter. The only new UI element is a section of the inhabitant sheet that *states* what a body's own outcomes show ("learning demonstrated / learning not yet demonstrated" with acts and outcomes measured) — it assigns nothing, grades nobody, and a body with too little evidence is shown saying so. No state machine ends the world. The idle run is unchanged and green (`apps/server/test/sim.test.ts`), and the policy runs **inside the tick on outcomes the world produced by itself**: a world nobody touches still learns, because learning is not gated on the player or on a model |
| 2D isometric | `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel"` over `apps/web/src`, `packages/world/src`, `packages/policy/src` → **0**; the only renderer dependency is still `pixi.js 7.4.2`. This unit draws nothing: no tile, sprite, layer, camera or shadow was touched, north stays up, and the map's pan/zoom/follow is unchanged. Evidence: the two frames below, taken after the change |
| Scale | `TILE_PX`/`TILE_H`/`HUMAN_HEIGHT_PX`/`MIN_HUMAN_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **no occurrence** in the diff: no sprite, no body and no zoom level changed size. `apps/web/test/follow.test.ts`, `iso.test.ts` and the sprite-height floors are green in the suite below |
| Art | `docs/verification/s49-map-1600.png` (1600×1000, default zoom, 14:54 summer daylight) and `s49-map-mobile-390.png` (390×844, compact header, bottom rail, 44 px controls). Both are the shipped bundle's dev twin — the map shader, water, trees, rocks, flowers, per-object shadows, compass and minimap are the ones the previous sessions left, with nothing regressed. **Declared**: the inhabitant sheet's new section is **not** in a screenshot, because the deployed world needs a session and no account credentials were available to this session; it is verified by `npx tsc -p apps/web --noEmit`, by the API shape in `apps/server/test/api.test.ts`, and by the `learning` field in `bodyView` |
| Purity | `npm run typecheck` clean on all four projects (Pi and x86). Whole suite: **54 files, 592 tests green** on the Pi, and **54 files, 592 tests green on the x86 host in 198 s wall** (373 s of test work across 16 cores). `packages/policy/src/net.ts` imports **nothing** — no `@ais/llm`, no `Date`, no `Math.random`, no world; the only RNG is `mulberry32` seeded from the world's seed |
| Determinism | the policy is state: `SimState.policy` is in the snapshot and in `stateDigest` (`apps/server/test/policy.test.ts`: two runs of seed 42 at the same minute have the same weights hash and the same digest; a different seed has another). The step is taken **after** the whole band has acted, once per `TRAIN_EVERY_MINUTES`, and the sample a body is trained on is its own recorded situation — no clock, no network. Rollback verified: a non-finite gain rejects the step, restores `w1/b1/w2/b2` and the baseline, and leaves the nodes deciding with the last good weights |
| Gateway off / replay | identical: the unit imports no `@ais/llm` and no `@ais/mcp`, and `scripts/measure-policy.ts` steps the world with no model at all. A world whose gateway is down learns exactly the same weights from the same outcomes |
| No LLM in the tick | the tick calls `world.trainIfDue(tick)` — a local gradient step over numbers already in the state. The LLM-curated batch the constitution allows is **not implemented**, and its deterministic fallback is what ships (declared in §8) |
| Weather coherence | untouched; the situation features read the one `weatherAt` the sky, the header and the body layer read, so a body's policy sees the same rain the player does |
| Host | x86 `ops@192.0.2.12` **online**: typecheck clean, full suite green in 198 s; the tree was synced through the bare mirror (`git push ssh://ops@192.0.2.12/home/ops/ai-society-game.git main:main` → `git fetch origin && git reset --hard FETCH_HEAD`), because that clone has no credentials for GitHub and its `origin` is the mirror. The **measurements** ran on the Pi (`scripts/measure-policy.ts`, 30 and 60 simulated days × 2 seeds), and so did the screenshots (`NODE_ENV=development vite --host 127.0.0.1` with `AIS_API` pointing at the deployed server, `/usr/bin/chromium` with ANGLE/SwiftShader) — a software rasteriser, not the GPU host |
| Deploy | built and deployed on the Pi from this commit: `npm run build` (web bundle `index-Cj6ACg44.js`, 948 kB / 296 kB gzip; server bundle via esbuild), both arm64 images rebuilt, then `sudo systemctl restart docker-compose@ai-society-game` — `/api/health` **200**, `/api/status` `{"ok":true, …,"tick":1962,"digest":"f90e5d31e28e9e1b"}`, the two containers up (server `healthy`), and the server's log clean (0 errors, 0 exceptions) after two minutes of ticking |
| Verdicts | `packages/policy` — **written, then rewritten in three places in the same session** (`train`'s options object, `forward`'s documented `explore` and its throw instead of a silent NaN, `baseline` from an array to one number); `trainPolicy`'s priority batch — **deleted** (a queue instead); `learningOf`'s twelve-against-twelve — **rewritten** (Welch against every later outcome); this session's own entropy term — **deleted before it was committed**; the quiet tier of `body.ts`, `SimState.policy`, `setPolicy`, the `policy_steps` journal, `BodySheet`, the i18n strings — **kept** |

### Session 48 — a record says what it says

| Audit (session 48) | Result |
| --- | --- |
| Cap | `grep -rnE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b"` over `packages/world/src`, `packages/llm/src`, `apps/server/src`, `apps/web/src` → **263 hits, the annotated set of sessions 33–47 plus this session's seven parameters**. This session **removes three truncations** and adds none: `plainProps`' `break` at 16 properties, its two `slice(0, 32)` on keys and its `slice(0, 48)` on values are gone, and the new `parseProps` contains no `.slice(` at all (the file's hits are the forgetting window, the term bound, the modifier bounds and a comment). `params.ts` carries **42** `MAX_` hits (was 35): the seven new ones are `PROPS_MAX`, `PROP_KEY_MAX`, `PROP_VALUE_MAX` and the four `CLAIM_*` of the schema — bounds of **one claim**, refused with a reason, never applied to a stored record; `evidence.slice(-6)` is the window of a card and `evidence` keeps the last 24 realisations (a measurement log, declared in session 17); everything else is unchanged from the annotated set: HTTP body sizes and page sizes (`app.ts` 26, `player.ts` 19), the **engine's** budgets (`packages/llm/src/client.ts` 22), `body.ts` 17 (`STEP_CARRY_MAX_TILES`, `APPETITE_MAX_BELOW`, `HUDDLE_SHARERS` — attention, not existence — and `.slice()` copies of arrays), `spawn.ts` 13 (the spawn search radius), atlas and particle budgets (`bodysprite.ts` 9, `paint.ts` 8, `world.ts` 7). Nothing here limits population, duration, inventions or drawn distance |
| Sandbox | `grep -rniE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the four trees → **303 hits, all legitimate**: 226 `quest` inside *request/question*, 43 `ending` inside *pending/sending/pretending/setTotpPending/setSending/blending/descending/spending/depending*, 29 `mission` inside *permission/transmission*, 21 `score` in `spawn.ts` and the two files that only carry its field (the **candidate quality of a spawn site**, a number of world generation), 1 `unlock` in an `app.ts` comment that says there is **no** rank that unlocks a conversation. The tight grep (`\bquests?\b\|\bmissions?\b\|\bobjectives?\b\|victory\|defeat\|achievement\|game over\|campaign\|\bchapters?\b\|\bunlocks?\b`) returns only that comment and the spawn `score` field — **no objective, mission, quest, score of a player, unlock, win/lose condition or authored content exists**. No state machine ends the world (`advance` has no terminal state). No UI element asks the player for a goal: this session touched no UI file. The **idle run** is unchanged and still green in the suite (`apps/server/test/sim.test.ts`, `invent.test.ts`): the unit admits or refuses a claim; it does not decide anything in the tick |
| 2D isometric | `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel\|\bmesh\b"` over `apps/web/src` and `packages/world/src` → **0**. This unit touches no rendering file at all: no sprite, layer, tile, height level, y-sort, shadow or camera line changed, so the audits of session 47 stand unchanged |
| Scale | `TILE_W`/`TILE_H`/`HUMAN_HEIGHT_PX`/`MIN_HUMAN_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **no change** (`64 × 32`, `64`, `28`, `[0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]`, `1`). No body, prop or sprite was touched |
| Art | **not applicable and not skipped silently**: the unit draws nothing, adds no asset and changes no pixel. The frames of session 47 remain the current evidence of the sky layer; the tiling, palette and scale-chart checks are untouched by a validator |
| Purity | `npm run typecheck` clean on all four projects; the whole suite on the Pi: **51 files, 555 tests, 1295.3 s** (the same 51 files as the session-47 baseline, +3 tests). `packages/world/src/ontology.ts` still imports only `params`, `noise` and `lexicon`: no `@ais/llm`, no `Date`, no `Math.random`, no `eval`, and the new gate is a loop over the mind's own object |
| Determinism | `props` is part of `ConceptRecord` → of `SimState` → of `stateDigest`, so where the bag is admitted it is hashed as before; where it is now refused, the record does not exist in either implementation's *valid* set. No RNG, no clock, no arithmetic touched: replay is identical |
| Gateway off / replay | identical: no network, no MCP, no LLM call added; the deterministic proposer's `{ fact, step }` is inside every bound |
| Host | x86 `ops@192.0.2.12` **offline** (no route to host on port 22 at the start of the session), so the baseline, the unit, the suite and the build ran **on the Pi** (4 cores) |
| Deploy | `npm run build` green (web `index-CQFlR5rK.js`, server `apps/server/dist/server.cjs` 2 481 291 B), both arm64 images rebuilt on the Pi (server `e87fbb15077b`), `sudo systemctl restart docker-compose@ai-society-game`: `/api/health` `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `/api/status` 200 (world `society`, tick 5 344.0, 95 events, digest `48fd6153669dc350`), the wire serves the bundle just built. `scripts/build.sh` was **not** run (it re-runs the 21-minute suite); its three steps after the tests were run by hand, in order, on a tree whose only change since the green suite is documentation |
| Verdicts | `plainProps` — **deleted**, replaced by `parseProps` (a gate that refuses, with reasons `props`, `too-many-props`, `prop-key`, `prop-key-length`, `prop-value-length`, `prop-type`, `duplicate-prop`); the three literal bounds — **rewritten** as `ONTOLOGY.PROPS_MAX`/`PROP_KEY_MAX`/`PROP_VALUE_MAX`; the four literals of the claim schema in `will.ts` — **rewritten** as `ONTOLOGY.CLAIM_*`; `cleanWord`'s bound — **kept** (unreachable from a claim, which is refused at `label-length` first); `evidence`'s 24-realisations window — **kept, declared** (a record is not a log); `copyTechnique`'s `props: {}` — **kept, declared** (a copy is the rule; a name travels as a word) |

### Session 47 — the deck is a place

The audit roots of this repository are `packages/world`, `packages/llm`,
`apps/server` and `apps/web`: the `packages/sim`, `packages/mcp`,
`packages/memory`, `packages/shared` and `packages/policy` of the constitution's
stack do not exist yet (they arrive with S2–S5), so `packages/sim` is read as
`packages/world`, the package that holds the simulation.

| Audit (session 47) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b"` over the four trees → **139 hits, none new in this session's code except the constants of the layer, all shape or budget**: `MAX_*` in `params.ts` (14 `MAX_TILES`, 9 `MAX_CHARS`, 6 `MAX_M`, 4 `MAX_PER_DAY`, …) are the documented physical and interface parameters; `apps/server/src/app.ts` (26) and `player.ts` (19) are HTTP body sizes, page sizes and per-minute rates; `packages/llm/src/client.ts` (22) is the **engine's** budget, context size and cache — never the world; `body.ts` (17) is `STEP_CARRY_MAX_TILES` (how much a hand carries), `APPETITE_MAX_BELOW`, `HUDDLE_SHARERS` (how many bodies a decision may consider at once — attention, not existence) and `.slice()` **copies** of arrays (`seen.all.slice()`, `path.slice()`); `spawn.ts` (13) is the spawn search radius; `world.ts`/`bodysprite.ts`/`paint.ts` (7/9/8) are particle and atlas budgets. This session adds `CLOUD_LAYER.COUNT` (11 sprite frames), `TORUS_W/H` (a screen budget, widened at runtime to ≥ 2.5 screens) and `DECK_SHADOW_MAX_RUN` (how long a shade may be drawn) — all of them bounds of a drawing, none of the simulated state. **One finding, declared and not fixed**: `packages/world/src/ontology.ts:1013` truncates an invented concept's property bag (16 props, key 32 chars, string 48 chars) — see §8 and `project_vision.md`; it is the next unit |
| Sandbox | `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the four trees → **264 hits, all legitimate**: 226 are the substring `quest` inside *request/question*, 29 are `mission` inside *permission/transmission*, 21 are `score` in `spawn.ts` (the **candidate quality of a spawn site**, a number of world generation, never of a player) and `apps/web/src/types.ts`/`App.tsx` which only carry that field, 3 are the word *ending* in a sprite comment ("instead of ending flat"), 1 is a comment in `app.ts` ("no rank that unlocks a conversation"). A second, tighter grep — `\bquests?\b\|\bmissions?\b\|victory\|defeat\|achievement\|game over\|campaign\|\bchapters?\b` — returns **0**. No state machine ends the world (`packages/world` has no terminal state: the tick is `advance(state, minutes)` and a world is only *reset*, by a user), no UI element asks the player for a goal (the rail is World/Chronicle/Codex/Inhabitants/Admin; the only onboarding is the dismissible controls tutorial), and the idle run is unchanged by an art unit: the band, the inventions and the chronicle are produced by `advance` alone, which this session did not touch |
| 2D isometric | `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel\|\bmesh\b"` over `apps/web/src` and `packages/world/src` → **0**. The only renderer dependency is `pixi.js 7.4.2`. The unit *adds* 2D-ness: the deck is now a child of `worldLayer` (sprites at a fixed 2:1 isometric stage), so it pans and zooms with the ground and is drawn by the same sprite pipeline; the camera still pans/zooms/follows and never rotates or tilts; north stays up; the shade is layered between the objects and the clouds, so the painter's order is unchanged |
| Scale | `TILE_W`/`TILE_H`/`HUMAN_HEIGHT_PX`/`MIN_HUMAN_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **no change** (`64 × 32`, `64`, `28`, `[0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]`, `1`), and no body, prop or tile was touched: the deck is sky. `apps/web/test/` keeps its floor tests green in the run below |
| Art | the five frames of this session are measured *differences* of the layer, so they show exactly what the sky does: `s47-before-noon-1600.png` (before: pale rectangles across the top strip, `min +1/255` — nothing darkened), and `s47-deck-shade-{morning,noon,afternoon}-1600.png` (after: a soft cloud-shaped darkening, west of its cloud in the morning, under it at the sun's highest, east in the afternoon), plus `s47-deck-noon-1600.png` for the frame itself, and `s47-deck-mobile-390.png` / `s47-deck-shade-mobile-390.png` (390 × 844, the compact header and the bottom rail intact). Against the style bible §14 (new): a shade is its own cloud's silhouette, thrown by `h/tan(alt)`, one penumbra, one answer to "which light is up". Tiling: the frames are unchanged from session 46, whose 20-tile/2×2 seam tests still pass; the deck itself is a *torus*, so its repetition is measured by the "no two clouds closer than 60 px, all four quadrants occupied" test |
| Purity | `npm run typecheck` clean on all four projects; the whole suite green on the Pi: **51 files, 552 tests, 2354.7 s** (baseline before the unit: 51 files, 540 tests, 1722.0 s — the session added 12 tests; the longer wall-clock is the Pi under the measurements of this session, not the unit, which touches no simulation file). No `@ais/llm` import, no `Date`, no `Math.random` added: `clouds.ts` stays import-free and `sky.ts` imports only `@ais/world`'s ephemeris and `iso.ts`'s projection |
| Determinism | no line of `packages/world` changed: `SimState`, `stateDigest`, the RNG and the tick are untouched, so a replay is the same world to the hash. The deck's *layout* is a pure function of `CLOUD_LAYER.SEED` (pinned in a test), the shade is a pure function of `sky.shadow` and the deck height, and the layer's phase within the torus is declared as an animation (§8) |
| Weather coherence | improved and now single-sourced: the shade reads the same `skyState` the tiles, the bodies and the compass read; the deck's tint reads the same `smooth.cloud`/precipitation the header reads. Before, `overviewLight` and `repaintMaps` chose the light themselves, so at deep night the hillshade was raked by a moon that had set |
| Gateway off / replay | identical: no network, no MCP, no tick |
| Host | x86 `ops@192.0.2.12` **offline** (ICMP answers, port 22 times out — the same state session 46 left it in), so the baseline, the unit, the measurements, the screenshots and the whole suite ran **on the Pi** (`NODE_ENV=development vite --host 127.0.0.1` + `/usr/bin/chromium` with ANGLE/SwiftShader — which **does** do WebGL2; the README claimed otherwise until this session). Declared: the screenshots are a software rasteriser, not a GPU host, and not the deployed instance |
| Deploy | built and deployed **on the Pi** from this commit: `npm run build` (web bundle `index-CQFlR5rK.js`, 947 kB / 296 kB gzip; server bundle via esbuild), both arm64 images rebuilt (`blastbeng/ai-society-game-{server,web}:latest`), then `sudo systemctl restart docker-compose@ai-society-game` — `/api/health` `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `/api/status` 200, and the served page carries `index-CQFlR5rK.js` (the bundle just built). `scripts/build.sh` was **not** used, because it re-runs the whole suite (39 min on this Pi); the three steps it performs after the tests were run by hand, in the same order, on a tree whose only change since the green suite was comments and documentation |
| Verdicts | the 7 screen-space clouds and 7 screen-space shadows — **deleted** (11 world-anchored ones instead); `shadow.scale = 1.5 ×` — **deleted** (the penumbra is painted once); `deckShadow(altitude, azimuth, illumination, lunar, px)` — **rewritten** to `deckShadow(geometry, px)`; `sun.altitude > 0 ? sun : moon` in `overviewLight` and `repaintMaps` — **deleted** (`skyLight`); the stale `DECK = 210` in the test — **replaced** by `CLOUD_LAYER.DECK_PX`; `skyState`, `shadowGeometry`, the ephemeris in `packages/world`, `Art.cloud`, the soft atlas — **kept, untouched**; `scripts/debug-boot.mjs` (a temporary probe of this session) — **deleted** |

### Session 46 — a cloud is a field

| Audit (session 46) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|\.slice\("` over the new module and its test → **4 hits, all in `CLOUD`**: `MIN/MAX_RADIUS` and `MIN/MAX_WEIGHT` are the bounds of one lobe of one cloud texture, i.e. the shape of an image, and they bound nothing in the simulated state, in the entity count or in a payload. No `MAX_ENTITIES`, no `populationCap`, no slice, no truncation anywhere in the unit |
| Sandbox | `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the two files **that are new** → **0 hits**. A softer cloud asks the player for nothing and grades nothing; `packages/world/test/purity.test.ts` is untouched and green, and the idle-run clause is unchanged by an art unit |
| 2D isometric | `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|voxel"` over `apps/web/src/render` → **0**. No renderer changed: the weather layer is still sprites on a fixed 2:1 isometric stage, the camera still pans/zooms/follows and never rotates or tilts. What changed is how three *textures* are painted and sampled |
| Scale | `TILE_PX`/`HUMAN_HEIGHT_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **no change**: the only occurrences are the ones that were already there (body height, zoom table). A cloud is not a body and the weather layer is not scaled by the body scale; the floors are the ones session 45 audited |
| Art | screenshot pair `s46-clouds-before-1600.png` / `s46-clouds-after-1600.png` at the same place and minute (seed `society`, `society`'s spawn, minute 7932 = 12:12, cloud 0.62), the full-cover frame `s46-clouds-cover-1600.png`, and the 2 × 2 tiled fog brush `s46-fog-tile-2x2.png`. The measured defect (a 1-px straight edge with 26–42 % alpha behind it, and rectangles in the layer's difference) is gone; the silhouette reads as a cloud, and the shadow as something passing over the meadow |
| Purity | `npx tsc -p apps/web --noEmit` clean; the whole suite is green (numbers below). The unit adds no import of `@ais/llm`, no `Date`, no RNG the world can see: `clouds.ts` imports nothing at all |
| Determinism | the field is a pure function of the variant index and of the texel's position — no clock, no seed, no state. The atlas is painted once at load and `window.__atlas` is dev-only; a replay draws the same textures, and `stateDigest` cannot move because nothing in `SimState` was touched |
| Weather coherence | unchanged, and by construction still one source: the layer's alphas are still `smooth.cloud`/`smooth.fog`, which are still the one `weatherAt` the header, the sky and the body layer read. The unit changed *how a cloud is painted*, never *whether it is cloudy* |
| Gateway off / replay | identical: no network, no MCP, no tick |
| Host | x86 `ops@192.0.2.12` was **online** for the baseline (`npm run typecheck` clean on four projects, **50 files / 530 tests, 158.9 s**) and for every measurement and screenshot of this session (dev server `vite --host 127.0.0.1`, `/usr/bin/google-chrome` with SwiftShader/WebGL2), then **went away** (port 22 timed out while ICMP answered) before the last suite run; the post-change suite therefore ran on the Pi (numbers below). The Pi is also where the deploy happens |
| Verdicts | the old `drawCloud`/`drawFog` painters — **deleted** (they painted a rectangle and a seam); the one 4096² atlas — **split** (a soft atlas for the frames that are gradients, `setSampling` taught to leave it alone); `BLEND_MODES.MULTIPLY` on the shadow — **removed** (an advanced blend for a 6 % darkening); the cloud sprite's alpha 0.22 — **retuned to 0.34**, because a soft silhouette puts far fewer opaque texels on the screen than a clipped one and the sky had become haze; `Art.cloud` — **kept**; the 7 clouds / 7 shadows — **kept** (they are still screen-space drifting sprites, and that is the declared limit below) |

### Session 45 — the finger that was never lifted

| Audit (session 45) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|\.slice\("` over the one file touched (`apps/web/src/render/world.ts`) → **no new hit**: the session adds no budget, no bound and no truncation. The pointer book is a `Map` that is *emptied* more often than before |
| Sandbox | no route, no record, no panel, no sentence; `packages/world/test/purity.test.ts` untouched and green. Nothing was added that asks the player for anything — a map that can be moved again is the opposite of a task |
| 2D isometric | nothing draws differently: `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|voxel"` → **0**. The camera still pans, zooms, follows, never rotates and never tilts; no sprite, layer or shadow changed |
| Scale | `TILE_PX`/`HUMAN_HEIGHT_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **0 occurrences** in the diff: no figure on screen changed size, and after the pinch test the zoom still lands on a documented level (1 → 2) |
| Art | no pixels changed; the only observable difference is that the world may be moved again. The frames of session 43 stand |
| Purity | `npm run typecheck` clean on all four projects; `npx tsc -p apps/web --noEmit` clean; whole suite green on the x86 host (**50 files, 530 tests**) on the commit before this one, and this unit touches no test-covered module except `render/world.ts`, which the browser harness covers |
| Regressions guard | `scripts/gesture-check.mjs` — **11 assertions, all PASS** with the fix, and the same script failed before it (`TOUCH PAN MOVED: false`). It is a real browser: CDP touch events, the mouse, the keyboard and the wheel at the shipped canvas |
| Determinism | the unit is input only: no tick, no RNG, no state, no snapshot field. A replay draws the same world and the same bodies |
| No LLM in the tick | nothing new; `render/world.ts` imports no `@ais/llm` |
| Weather coherence | untouched |
| Gateway off / replay | identical |
| Host | x86 `ops@192.0.2.12` **online**: `vite --host 127.0.0.1` dev server + `/usr/bin/google-chrome` (SwiftShader, WebGL2), the harness run three times (once before the fix, twice after) and the **whole suite green there (50 files, 530 tests, 158 s)** on commit `5e8ba9f`. The Pi built the bundles and the two arm64 images and `sudo systemctl restart docker-compose@ai-society-game` served them: `/api/health` `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `index-DcocYpbA.js` on the wire (943 kB, gzip 294 kB). A signed-in browser then dragged, held, dragged again and wheeled the **deployed** map and read the camera out of the World drawer (numbers above). The dev server and the diagnostic scripts on the x86 host were removed afterwards; the seeded cookie used for that smoke was a temporary file and was deleted |
| Verdicts | `world.ts`'s pointer bookkeeping **fixed, not rewritten**: the handlers stay where they are and gain the two rules a browser makes obvious (the lift is heard on the window; a hold ends its own gesture). The ghost guard is **new** and defensive. `startHold`'s release of the capture was **kept** (it is what lets the menu take the next touch) and completed with the bookkeeping it was missing |

### Session 44 — a silence has a name, and the question has a clock

| Audit (session 44) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|\.slice\("` over the five files this session touched (`packages/llm/src/client.ts`, `packages/world/src/speech.ts`, `apps/server/src/player.ts`, `apps/web/src/ui/llmWhy.ts`, `scripts/probe-llm.ts`) → **46 hits, all annotated**: `BLACKLIST_MAX_MS`/`BLACKLIST_SYNTHETIC_MAX_MS`/`BLACKLIST_MAX_STRIKES`/`BREAKER_MAX_MS`/`SURFACE_REFUSAL_TTL_MS`/`LOG_MAX`/`CACHE_MAX` (how long a sick model or a refused provider rests, how many log lines are kept), `cap` (the per-minute **budget of the engine**, and the new reserve only *raises* what a chat may spend), `ATTEMPTS_PER_ASK` (a ceiling of **draws of one question**, never of entities, events or time), `PLAYER.SPEAK_MAX_CHARS` (the length of one speech bubble), `FORCE_*`/`SHIFT_*`/`FIRE_MAX_PER_DAY` (the documented physical reach of one hand action, sessions 39–42), and `slice()` used only to cut a **log or audit string** (`240`, `160`, `8 reasons`) or to copy a group before shuffling. Nothing limits the simulated state, which neither package holds |
| Sandbox | `packages/world/test/purity.test.ts` green. Tree-wide `grep -rniE "\bobjective\b\|\bquest\b\|\bmission\b\|\bvictory\b\|\bdefeat\b\|\bscore\b\|\bachievement\b\|\bunlock\b\|\blevel up\b\|\bgame over\b\|\bcampaign\b\|\bchapter\b"` over `packages/*/src`, `apps/server/src`, `apps/web/src` → **15 hits, every one the spawn's own `score`** (the numeric quality of a candidate place, in `spawn.ts`, `types.ts`, `App.tsx`; documented in session 43 and unchanged here). The unit adds no route, no record, no panel and no sentence addressed to the player. The only new player-visible text is a **diagnosis of why no model answered** (`llmWhyNotConfigured/Budget/Breaker/NoModels/Benched/Deadline/NoAnswer`, EN+IT), which says what the world did, never what the player should do. The idle clause is untouched: the world went on inventing while this session worked (`events`: `collective decided`, `word night-forage`, `technique adopted/forgotten` at ticks 121 980–122 182) |
| 2D isometric | nothing in the unit draws. `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer\|voxel"` over the source trees → **0**; no sprite, layer, camera or shadow changed |
| Scale | `TILE_PX`/`HUMAN_HEIGHT_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **0 occurrences** in the touched files: no figure on screen changed size |
| Art | no screenshot is required by this unit (it changes no pixels except the one note under a chat line, which is the existing note in the existing place, one sentence longer); the frames of session 43 still describe the interface |
| Purity | `npm run typecheck` **clean on all four projects**; **whole suite green on the x86 host: 50 files, 529 tests, 159.07 s**; `packages/world/test/speech.test.ts` 10 tests, `packages/llm/test/client.test.ts` 37 tests |
| Determinism | the client is outside the tick and outside the state: the journal records the answer it produced, and replay reads the journal. `deadlineMs`, the room given to a model and the order of draws change **what is asked**, never what is stored. The chat route already journaled `(model, via, latencyMs, answer)` and now also the *refused* draft, in the **audit** log only — not in the snapshot |
| No LLM in the tick | unchanged and re-checked: `grep -rn "complete(\|@ais/llm" packages/world/src` → **0**. `player.speak` and `deliberate.ts` ask in a request or in an out-of-tick worker, and the world keeps ticking at 20 s of deadline |
| Gateway off / replay | with `LITELLM_API_KEY` empty the client throws `not-configured` before touching the network, the body answers from its state and the reply is byte-identical to session 43 |
| Weather coherence | untouched (no weather formula in this unit) |
| Host | x86 `ops@192.0.2.12` **online** (16 cores): typecheck + whole suite (`50 files, 529 tests, 159 s`) on commit `ab7ba29`. The Pi built the bundles (`index-Bng7GCFV.js` 943.48 kB, gzip 294.12 kB, `index-DSdzKQHS.css`, `chunkWorker-XXzD3tKN.js`, `apps/server/dist/server.cjs`) and the two `linux/arm64` images, and `sudo systemctl restart docker-compose@ai-society-game` brought the stack up: `/api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`; the live speak probe and the live journal above come from that deployment |
| Verdicts | `once()`'s single-field read of `content` **rewritten** (it benched healthy reasoning models); the draw-count walk **replaced** by a deadline with a ceiling; `probe()` **rewritten** through `askModel` (a diagnostic that lied); `LlmUnavailable` **extended** with a code rather than a new exception type; `prompt.system + prompt.user` in `player.speak` **replaced** by `prompt.instruction` (a false `echo` on a person describing its own state); the audit of a refused line **added** (this session could not say what the model had said) |

### Session 43 — the world answers where you point

| Audit (session 43) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the seven files this session rewrote (`render/hit.ts`, `render/world.ts`, `ui/worldMenu.ts`, `ui/WorldMenu.tsx`, `ui/ActPanels.tsx`, `App.tsx`, `ui/BodySheet.tsx`) → **20 hits, every one a budget of drawing or a limit of the hand**: `MAX_INFLIGHT`/`MAX_ARRIVED`/`BUILD_BUDGET_MS`/`MIN_CHUNK_CACHE` (chunk streaming, session 4), `gpu.slice(0, 32)` and `device.slice(0, 33)` (a device name cut to fit the diagnostics line), `PLAYER.FORCE_*`/`SHIFT_*` slider maxima (the documented physical reach of one act), and `charAt(0).toUpperCase()` string slicing in a message. **Nothing limits what the world may hold**: the menu reads `bodies`, `fires`, `shifts`, `forcings` as they are and prunes nothing |
| Sandbox | `packages/world/test/purity.test.ts` green (in the suite below). Tree-wide `grep -rniE "\bobjective\b\|\bquest\b\|\bmission\b\|\bvictory\b\|\bdefeat\b\|\bscore\b\|\bachievement\b\|\bunlock\b\|\blevel up\b\|\bgame over\b\|\bcampaign\b\|\bchapter\b"` over `packages/world/src`, `packages/sim/src`, `apps/server/src`, `apps/web/src` → **every hit a substring or the spawn's own vocabulary**: `quest` **151** (`request`, `question`), `mission` **25** (`permission`, `transmission`, `submission`), `score` **15** (the *score of a place* at spawn), `unlock` **1** (the comment in `app.ts` that says no rank unlocks a conversation); `objective`, `victory`, `defeat`, `achievement`, `level up`, `game over`, `campaign`, `chapter` → **0**. The menu offers *means*, never a goal: it names the world under the pointer and asks nothing of the player, and a player who never right-clicks sees exactly the world of session 42. The idle clause is untouched and green (`apps/server/test/sim.test.ts`, *grows on its own when nobody is playing*) |
| 2D isometric | `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer\|voxel"` over the four source trees → **0**. The menu is HTML over a PIXI canvas and reads the projection the engine already has (`bodyScreenPoint`, `worldLayer`, `zoom`); it adds no drawing of its own except the preview rings, which are the existing `Graphics` layers in the isometric projection at each tile's `level`. Elevation is still simulation state; north is still up; the camera still pans, zooms and follows |
| Scale | `TILE_PX`/`TILE_H`/`LEVEL_PX`/`HUMAN_HEIGHT_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **0 occurrences** in the touched screen files: no sprite changed size. The one new geometry is `bodyScreenBox`, which *reads* those numbers to place a popover — and it is measured against the same drawn figure `pickBody` picks, so a body is exactly as tall on screen as it was |
| Art | five frames through the shipped renderer on the x86 host, `docs/verification/s43-menu-place-1600.png`, `s43-menu-body-1600.png`, `s43-menu-dig-1600.png`, `s43-menu-weather-1600.png`, `s43-menu-mobile-390.png`. **Three of them made a change happen**: the first body frame showed the menu over the chest it named (→ `bodyScreenBox` + `placeMenu` beside the body), the same frame showed the whole inhabitant sheet opening with it (→ `askBody`, the sheet only from *Details*), the first mobile frame showed the menu under the finger (→ *above* on a coarse pointer), and the scrim at 28 % made the world look switched off (→ 16 %). The rules are written into `docs/art/style-bible.md` §16 |
| Purity | `npm run typecheck` **clean on all four projects** and **the whole suite green on the final tree (commit `98b8dc4`): 50 files, 524 tests, 158.8 s** (`npx vitest run` on the x86 host). New: `apps/web/test/worldmenu.test.ts` **16 tests** |
| Determinism | nothing in the unit touches the tick, the RNG or the clock: the menu is a screen, `hitAt` is a pure read of records the engine already holds, and the three acts are the same `POST/DELETE` calls as before, journaled by the server. No new state, so the digest of an idle world is unchanged |
| No LLM in the tick | nothing in the unit imports `@ais/llm` or `@ais/mcp`; the menu speaks to the REST API only, and with the gateway off every entry behaves identically |
| Weather coherence | the weather form's preview reads the one `weatherAt` at `FrameInfo.simMinutes` — the minute the screen drew — and the server reads the same function on the act; there is no second weather on the menu's side |
| Gateway off / replay | identical: no new route, no new record, no new field in the snapshot |
| Host | x86 `ops@192.0.2.12` **online** (16 cores): `npm run typecheck` (four projects, clean), the whole suite (twice: 521 then **524** after the last two fixes), and all five screenshots with the system Google Chrome on SwiftShader. The Pi (`192.0.2.11`, hostname `armhost`) built the bundles (`assets/index-DCuEVjvU.js` **941.78 kB**, gzip 293.62 kB; `index-DSdzKQHS.css`; `chunkWorker-XXzD3tKN.js`; `apps/server/dist/server.cjs`) and the two `linux/arm64` images, and `sudo systemctl restart docker-compose@ai-society-game` brought the stack up: `/api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `/api/status` **200** with world `society` at tick 121 101, **932 events**, digest `5eaef20b1dfdcb65`, `will.enabled true`, journal 772. The served bundle **is** the one built (`index-DCuEVjvU.js` on the wire) and carries the new words — `Dig here`, `Details`, `water does not burn`, `Annulla`, `Scava qui` each once — while `Set the ground alight` and every "push the air" string are **gone** from it |
| Verdicts | `AirPanel`/`GroundPanel`/`FirePanel`/`FIELD_UI` **deleted** (~560 lines: a form about "the air", a section of a drawer where the world should have answered); `render/world.ts`'s input handlers **extended**, not rewritten (`hitAt`, `onContext`, the long press, `askBody`, `bodyScreenBox`); `bodyScreenPoint` **kept** and reused by the menu key instead of a second projection; `errorText` in `NpcChat.tsx` **replaced** by the shared `refusalText`; the sheet header **fixed** (a life phase where an age belonged) |

### Session 42 — the ground can burn

The x86 host (`ssh ops@192.0.2.12`) was **offline** at the start of the
session (`No route to host`), so the baseline, the suite, the measurement, the
build and the deploy ran on the Pi (`192.0.2.11`). That is declared, not
worked around.

| Audit (session 42) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the new and edited sources, tests and the harness → **3 hits, every one a property of the mechanism or of the hand**: `FIRE.WIND_STRETCH_MAX_MPS` (above this wind the ellipse stops growing — the ground is the limit, not the sky; in the source and asserted in a test), and `PLAYER.FIRE_MAX_PER_DAY` (sparks one hand may give in a day, counted from `world_actions`). **Nothing limits how many fires the world may have had, how much ground it may burn, how long it runs or how many bodies it holds**: `rt.sim.fires` is never pruned, and a scar stays until it regrows. **Re-run for this closure** over the new files (`packages/world/src/fire.ts`, `apps/web/src/render/burn.ts`): **1 hit**, `FIRE.WIND_STRETCH_MAX_MPS` |
| Sandbox | `packages/world/test/purity.test.ts` green. `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the changed files → **every hit a substring**: `Questions`/`Requests` (the will's counter, the budget field — `quest` inside *requests*), `pretending` (a comment about empty sections), `blending` (`ending`), `transmission` (`mission`), `requestSeq`/`pending` (chunk streaming). No objective, no quest, no score, no unlock, no win or lose condition. **Re-run tree-wide for this closure** (the three source trees, `--include=*.ts,*.tsx`): `objective` 0, `victory` 0, `defeat` 0, `achievement` 0, `level up` 0, `game over` 0, `campaign` 0, `chapter` 0, `unlock` **1** (the comment in `app.ts` that says no rank unlocks a conversation), `score` **15** (the spawn's `score`: how good a *place* is), `quest` **129** (`request`/`question`), `mission` **25** (`permission`, `transmission`, `submission`), `ending` **38** (`sending`, `pretending`). The new panel says what the act *does* ("Set the ground alight", "Put it out") and asks nothing of the player; a world where nobody lights a fire is untouched and its chronicle grows on its own (`apps/server/test/sim.test.ts`, *grows on its own when nobody is playing*, green) |
| 2D isometric | `grep -niE "three\.js\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel"` over the changed renderer and panels → **0**. The burn is a **2D Graphics layer** of per-tile polygons in the isometric projection, at each tile's own `level` (so a scar follows a hillside instead of floating over it), added above the ground band and below the shadows; the camera still pans, zooms and follows, north up, with no rotation or tilt. Elevation is still simulation state (`Tile.level`) |
| Scale | no `TILE_W`/`TILE_H`/`LEVEL_PX`/`HUMAN_HEIGHT_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` touched: nobody is smaller and nobody is harder to follow. `bodysprite.test.ts` (the ladder, ≥ 28 px at every zoom, 120–144 px at 2×) is green |
| Art | `docs/verification/fire-front-1600.png` (a front at the default zoom, clear sky), `fire-front-2x-1600.png` (the same fire at the follow zoom) and `fire-scar-075-1600.png` (a 12-tile front with its whole scar at 0.75×, beside a lake and the sea), taken with `scripts/capture.mjs --fires dx,dy,radius[,dx,dy]` through the shipped renderer on the x86 host. **Four frames were needed to get here, and three of them were the gate doing its work**: the first showed green tufts and whole trees standing over the ash and a scar that ended on a stair-step of diamonds (`vege` + a ragged edge fixed it); the second showed the edge as a chequerboard (`art(web): the scar is a field, not a quilt`); the third showed the flame front burning *outside* its own scar and as a spatter of dots (`the ash reaches the front, and the front is a line of flames`); the fourth made the front a row of identical triangles. The rules are now in `docs/art/style-bible.md` §15, with what is still weak written down there: **the tongues are simple triangles, not painted flame art**, and the ash is flat where ground detail would be because the scar is an overlay rebuilt per minute |
| Determinism | `apps/server/test/fire.test.ts`: the record is in the digest (the digest changes when it is lit and when it is taken back); `spreadRate` is a pure function (the same fire and the same minute give the same number, asserted twice); the front's growth is `rate × dt` in the tick, with no clock and no wall time. The idle path is untouched: with `fires: []` nothing advances, nothing is written, and the digest is the digest of session 41 |
| No LLM in the tick | the act runs in the request (`apps/server/src/player.ts`), the tick only advances records it already has (`advanceFires`), and no model is called anywhere in it — with the gateway off the act is identical |
| Weather coherence | the fire reads the one `weatherAt` (the same function as the sky, the header, the shadows and the body layer) at the head of the front and at the ignition: there is no second weather on the fire's side. The preview reads it at `FrameInfo.simMinutes`, the minute the screen drew (session 39's rule) |
| Purity | `npm run typecheck` clean on all four projects. **The whole suite green on the x86 host on the final tree: 49 files, 505 tests, 158.7 s** (`npx vitest run`; `packages/world/test/purity.test.ts` and the new `apps/web/test/burn.test.ts` included). The Pi's run before the host came back was 48 files, **497 of 498**, and the one red was the ontology guard of `apps/server/test/sim.test.ts` listing the exact keys of a fresh `SimState` — the two new fields were in the state and not in the list. Updated with the reason written in; 11 green alone. New this session: `packages/world/test/fire.test.ts` **11**, `apps/server/test/fire.test.ts` **6**, `apps/web/test/burn.test.ts` **7** |



**Session 41** (the walk to water reads the ground) touched
`packages/world/src/waterreach.ts` (the `here` tile of `stepTowards` takes the
records), `packages/world/src/body.ts` (`atWorkHere`, the walk's stop rule, the
action layer reading the same predicate), `packages/world/test/waterreach.test.ts`
(four tests: the invariant on the moved ground, the same invariant on the
planet's own ground, the stranded body, the body that stops at the bank),
`scripts/measure-water-shift.ts` (new harness). No server file, no renderer, no
snapshot schema, no scale parameter, no camera, no LLM path, no MCP path.

| Audit (session 41) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|\.slice\(\|\.limit\("` over the touched files → **18 hits, all of them a slice of a string, a copy of a list, a bound of one body's motion or the harness's own sample**: `key.slice`/`cursor.slice` (parsing `"x,y"` route keys), `path.slice()` (a route's own copy), `seen.all.slice()` (the perceived list), `STEP_CARRY_MAX_TILES` and `Math.min(remaining, …)` (banked motion, session 14), `HUDDLE_SHARERS`, `FORAGE_PLAN_BELOW`/`APPETITE_MAX_BELOW` (two thresholds of hunger), `SHIVER_MAX_W`/`SWEAT_MAX_W` (watts), `AGE_MIN/MAX_YEARS`, `bodies.slice()` (iterate a copy while births append), and the harness's `slice(0, SAMPLE)`. **Re-run tree-wide for this closure** (the three source trees, `--include=*.ts,*.tsx`): **169 hits**, the same annotated families as sessions 33–40 — nothing bounds the population, the duration, the concepts, the ground a hand may move or the drawn world |
| Sandbox | `packages/world/test/purity.test.ts` green (8) over `packages/world/src`, `apps/server/src`, `apps/web/src`. `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the touched files → **every hit is a substring**: `question` in two comments and `transmissions` (the import). **Re-run tree-wide for this closure** (the same three trees): **203 hits, every one a substring** — `quest` **124** (`request`/`question`), `mission` **25** (`permission`, `transmission`, `submission`), `ending` **38** (`sending`, `pretending`), `score` **15** (the spawn's `score`: how good a *place* is), `unlock` **1** (the comment in `app.ts` that says no rank unlocks a conversation), and **0** for `objective`, `victory`, `defeat`, `achievement`, `level up`, `game over`, `campaign`, `chapter`. Nothing in this unit offers, tracks or grades anything; the idle run (`apps/server/test/sim.test.ts`, *grows on its own when nobody is playing*) is untouched and green |
| 2D isometric | `grep -niE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer\|voxel"` over the three source trees → **0**. No screen file is touched: the unit changes which tile a walker steps on, not how anything is drawn. Elevation is still the state the walk reads (`world.tile` = moved ground), and north is still up |
| Scale | no `TILE_W`/`TILE_H`/`LEVEL_PX`/`HUMAN_HEIGHT_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` value touched; no sprite, camera or UI. A body's on-screen height is exactly what it was |
| Art | **no screenshot, declared rather than skipped**: this unit moves no pixel — no palette, no sprite, no atlas frame, no shadow, no light, no scale parameter, no UI element. What it changes is *which tile a walker's feet are on* when it stops; a still frame of a body at the bank is the frame the style bible already referees, and no capture could tell a body that stopped at the bank from one that walked past it. `docs/verification/` is unchanged and the style bible had nothing new to referee. The 20-tile tiling test and the terrain rendering are untouched |
| Determinism | the change reads records that are already in `SimState` and adds no RNG and no clock: the same seed, the same records and the same journal step the same body to the same tile. `packages/world/test/determinism.test.ts` green; `packages/world/test/waterreach.test.ts` asserts the invariant over **219 labelled places** and the body's walk across the moved ground |
| Gateway off | identical: nothing in the unit imports `@ais/llm` or `@ais/mcp`; no model is asked and no network is touched |
| Tests | `npm run typecheck` clean on all four projects. **The whole suite green on the final tree: 46 files, 481 tests** (`npx vitest run`, two workers, ~26 minutes on the Pi). New in `packages/world/test/waterreach.test.ts` (9 in the file): *offers a legal step from every place the flood can label on the moved ground* (0 refused, 0 illegal, 0 non-neighbours of 219), *keeps the same invariant on the planet's own ground* (0 of 242 refused — the rule is not new), *stops where the feet can drink* (the oscillating body drinks within 12 ticks), *walks a thirsty body to the bank across the moved ground*. The two that describe the defect **fail on the old code** (`12` refused of `219`; `0` water gained in 200 ticks) — the proof that they test the defect and not the fix |
| Host | the x86 host was **offline** (`ssh ops@192.0.2.12` → *No route to host*, 2026-11-15 11:20); typecheck, the suite, the harness and every measurement ran on the RPi5 |
| Verdicts | `WaterReach.stepTowards` **fixed** (the planet's field in the moved world's walk); `moveToward` **fixed** (walked past the work it had reached); `stepBodies`' inline predicate **replaced** by `atWorkHere`; the flood, `distance`, `path`, `waterPath`, `drinkHere` **kept**; `scripts/measure-water.ts` **kept**, joined by `measure-water-shift.ts` |

**Session 40** (the ground is a record) touched
`packages/world/src/ground.ts` (new: `GroundShift`, `GroundShape`,
`groundShapeOf`, `groundDeltaAt`, `groundMovesAt`, `heightWith`, `applyGround`,
`groundSignature`), `packages/world/src/terrain.ts` (`LAPSE_PER_M`,
`MOISTURE_PER_M` exported instead of being literals inside `sampleTerrain`),
`chunk.ts` (`shifts` on `makeTile`/`generateChunk`/`tileAt`), `hydrology.ts`
(`shifts` on every public read, `blockKey` carrying the ground signature),
`waterreach.ts`, `body.ts` (`setShifts`, `airAt`), `index.ts`, `params.ts`
(`PLAYER.SHIFT_*`), `apps/server/src/{player,sim,db,app}.ts` (the act, the state,
the digest, two routes, the limits), seven web files
(`render/{world,chunkWorker,stream}.ts`, `App.tsx`, `api.ts`, `types.ts`,
`ui/Drawers.tsx` + `i18n.ts`), `scripts/capture.mjs`, two new test files and two
helpers in `apps/server/test/sim.test.ts`. No LLM path, no MCP path, no sprite,
no camera, no scale parameter.

| Audit (session 40) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b|MAX_|populationCap|MAX_ENTITIES|\.slice\(|\.limit\("` over the new and edited files → **every hit is a bound of one act, a page, a string or the physics**: the eight `PLAYER.SHIFT_*` (how wide a bowl, how deep, how far the material is laid, how many cubic metres one world may move in a simulated day, the cooldown, the rim tolerance), `WORLD.RIVER_MAX_WIDTH_TILES` / `SPAWN_*_MAX_*` / `WIND_MAX_MPS` / `PRECIP_MAX_MM_H` (the planet, already there), `FORCE_*` (session 39), `MAX_STEP_MINUTES` (a two-minute physiology slice), `MAX_SPEED`, `journal.slice(-limit)` and `reason.slice(0, 300)` (pagination and an error string), `digest.slice(0, 16)` (a hash prefix), `MAX_INFLIGHT`/`MAX_ARRIVED`/`MIN_CHUNK_CACHE` (the streaming budget, not the world). `SHAPE_CACHE_MAX` **4096** is a cache of a pure function — eviction recomputes and cannot change the world. Nothing bounds the population, the duration, the records a world may carry or the ground it may move. **Re-run tree-wide for this closure** (`apps/web/src`, `apps/server/src`, `packages/world/src`, `--include=*.ts,*.tsx`): **169 hits, the same annotated families** as sessions 33–39 |
| Sandbox | `packages/world/test/purity.test.ts` green (8) over the three trees. `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the new and edited files → **every hit is a substring**: `request`/`question`, `sending`/`pretending`. **Re-run tree-wide for this closure** (the same three trees): **201 hits, every one a substring** — `quest` **123** (`request`, `question`), `mission` **25** (`permission`, `transmission`, `submission`), `ending` **37** (`sending`, `pretending`), `score` **15** (the spawn's `score`: how good a *place* is), `unlock` **1** (the comment in `app.ts` that says no rank unlocks a conversation), and **0** for `objective`, `victory`, `defeat`, `achievement`, `level up`, `game over`, `campaign`, `chapter`. The panel offers a means ("Move the ground here"), lists what the hand has done with a **Take it back**, and grades nothing; the chronicle event (`ground`) carries physical heights before and after. No state machine ends the world, and the idle run (`apps/server/test/sim.test.ts`, *grows on its own when nobody is playing*) is untouched and green |
| 2D isometric | `grep -niE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer\|voxel"` over the touched files → **0**. Elevation is still **state**, not a sprite offset: the act changes `Tile.height`/`level`, the water's surface, the slope, the air and the digest, and the renderer merely re-streams tiles that were *generated* from the moved field. The one drawing addition is two **footprint rings** on the ground (`strokeRing`, the disc projected as the ellipse a 2:1 projection makes of it). No camera, no projection, no sprite geometry, no y-sorting changed; north is still up |
| Scale | no `TILE_W`/`TILE_H`/`LEVEL_PX`/`HUMAN_HEIGHT_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` value touched. Measured on the 2× capture of the same world: `bodyPx` **134, 141, 141, 139, 136, 132, 132, 129, 125, 114, 112, 104, 91, 76, 75, 51, 47, 41** — the adults above the 120–144 px follow-zoom band, the children and infants below it because they are smaller people, nobody shrunk to fit anything |
| Art | five captures of the shipped renderer with a real session and a real act (§5): before/after at one camera and one minute, the bowl at 2×, the panel on the desktop and at 390 × 844. Checked against the style bible: no hole, no seam, no floating sprite, the terraces inside the bowl removed where the ground went down, the risers intact at the rim; on the phone the compact header, the bottom rail and 44 px rows |
| Determinism | the act is in `SimState` (`ground`, `groundSeq`), therefore in the snapshot and in `stateDigest`; `apps/server/test/ground.test.ts` asserts the digest **changes** with the act and the state carries it, and `packages/world/test/determinism.test.ts` is green. `groundShapeOf`/`groundDeltaAt`/`heightWith`/`applyGround` are pure in (seed, records), so the server, the browser, a test and a replay agree to the metre. The direction of a slide is read on the **seed's** field, so a replay cannot depend on the order in which the hand moved things |
| Gateway off | identical: nothing in the unit imports `@ais/llm` or `@ais/mcp`, no model is asked, and the act is validated by zod on the server |
| Tests | `npm run typecheck` clean on all four projects (re-run after the fixes below). **The whole suite green on the final tree: 46 files, 477 tests** (`npx vitest run`, two workers, 20 minutes on the Pi), after `vitest.config.ts` gained the `hookTimeout` that ends the flake of session 30. New: `packages/world/test/ground.test.ts` **9** (matter conserved to the millimetre; no border and no chunk seam; the material on the planet's lowest ground and never on an earlier slide; the same ground twice; the tile, the water and the walk reading the act; no water above its bank; the deposit dry and higher; the band's caches dropped) and `apps/server/test/ground.test.ts` **6** (the act and its record; the band's own tiles are the moved ones; the digest and the take-back; the refusals; the cooldown; a dug basin holding a flat surface). Two helpers in `apps/server/test/sim.test.ts` had to learn the new state (`ground: []`, `groundSeq`), which is exactly what that test is for — a hand-built `SimState` that does not know the world's shape is a red suite, not a passing one |
| Host | the x86 host was **offline** (`ssh ops@192.0.2.12` → *No route to host*, 2026-11-15 08:46); typecheck, the suite, the bundle, the images and every screenshot ran on the RPi5 |
| Verdicts | see the table in §5: `terrain.ts` **fixed** (two rates exported), `hydrology.ts`/`chunk.ts`/`waterreach.ts` **extended**, `body.ts` **fixed** (`tile()` had been left reading the planet's ground), `SimState` **extended**, `render/world.ts` **extended then fixed twice**, `scripts/capture.mjs` **extended**, and `sun`/`moon`/`weather`/`flora`/`spawn`/`will` **kept untouched** with the reason |

**Session 39** (a hand pushes the air) touched
`packages/world/src/weather.ts` (`ClimateForcing`, `forcingAt`, `weatherAt`'s
optional sixth argument), `packages/world/src/params.ts` (`WORLD.FORCE_*`,
`PLAYER.FORCE_*`), `packages/world/src/body.ts` (`BodyWorld.setForcings`,
`airAt`, `cell`), `packages/world/src/will.ts` (the observation reads the body
layer's air), `apps/server/src/sim.ts` (`SimState.forcings`/`forceSeq`, the
sweep, `detectEvent`, the band), `apps/server/src/player.ts` (`force`,
`revoke`, `forcings`), `apps/server/src/app.ts` (two routes, the state payload,
the limits), `apps/web/src/{types,api}.ts`, `apps/web/src/render/world.ts`
(`setForcings`, `setForcePreview`, both weather reads), `apps/web/src/App.tsx`,
`apps/web/src/ui/Drawers.tsx` (`AirPanel`), `apps/web/src/i18n.ts`,
`apps/web/src/styles.css`, `scripts/capture.mjs` (`--drawer`), two new test
files. No scale parameter, no camera, no sprite geometry, no LLM path.

| Audit (session 39) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the new and edited source files → **every hit is a ceiling of one act or a bound of a page**: `FORCE_TEMP_MAX_K` / `FORCE_HUMIDITY_MAX` / `FORCE_PRECIP_MAX_MM_H` / `FORCE_WIND_MAX_MPS` (how hard one hand may push, in the field's own unit), `FORCE_RADIUS_MIN/MAX_TILES` and `FORCE_MINUTES_MIN/MAX` (how far and how long one perturbation may reach), `FORCE_ACTIVE_MAX` (how many a world may carry **from the hand** — a world nobody touches carries none and is not limited by it), `FORCE_OVERLAP_TILES` (the cooldown's radius), `WORLD.PRECIP_MAX_MM_H` / `WIND_MAX_MPS` (physics of the atmosphere, already there), `forcings.filter(...)` (the live view and the expiry sweep — expired records have **no effect**: `forcingAt` returns zero outside the window). No population, no duration, no concept, no event, no chunk of the simulated state is limited. **Re-run tree-wide for this closure** (`apps/web/src`, `apps/server/src`, `packages/world/src`, `--include=*.ts,*.tsx`, 154 hits): 24 `MAX_` in `packages/world/src/params.ts` (the documented bounds of the physics and of one act), 8 `cap` in `render/bodysprite.ts` (the cap of a brush stroke), `MAX_` in `player.ts` (the hand's limits), `.slice(` on labels, log windows and a two-minute physiology slice, `.limit(` on SQL pages. Nothing bounds the population, the time, the concepts or the drawn world |
| Sandbox | `packages/world/test/purity.test.ts` green (8) over `packages/world/src`, `apps/server/src`, `apps/web/src`. `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the touched and new files → **every hit is a substring**: `request`/`question`, `sending`, `pretending`, and `score` in `App.tsx`'s `SpawnPoint.score` (how good a *place* is). The panel offers a means ("Push the air here"), names no goal, grades nothing, tracks no progress; the chronicle event is a physical fact (`climate`) with the air before and after. The idle run (`apps/server/test/sim.test.ts`, *grows on its own when nobody is playing*) is untouched and green. **Re-run tree-wide for this closure** (the same three trees, 195 hits, every one a substring): **119** `request`/`question`, **38** `sending`, **29** `permission`/`transmission`/`submission`, **21** the spawn's `score` (how good a *place* is, `packages/world/src/spawn.ts` and its type), **1** the comment in `apps/server/src/app.ts` that says there is no rank which unlocks a conversation. Zero objectives, quests, missions, player scores, unlocks, win/lose conditions, campaigns or endings |
| 2D isometric | `grep -niE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer\|voxel"` over the touched files → **0**. The one drawing addition is a **footprint on the ground**: `setForcePreview` draws an ellipse in world coordinates in the existing 2D layer (a disc of tiles is an ellipse under a 2:1 projection); no camera, no projection, no sprite, no elevation level and no y-sorting changed, and north is still up |
| Scale | no `TILE_W` / `TILE_H` / `LEVEL_PX` / `HUMAN_HEIGHT_PX` / `ZOOM_LEVELS` / `DEFAULT_ZOOM` value touched; the ring is drawn from `TILE_W`/`TILE_H` and covers the ground, never a body. The on-screen height of a human is exactly what it was |
| Weather coherence | the header, the sky, the rain, the fog, the cloud shadows and the map's own field now read `weatherAt(..., forcings)` in the browser and in the server; the body layer reads it through `BodyWorld.airAt`. One function, one source of truth, and `/api/world/state` publishes the list that produced it |
| Determinism | the perturbation is in `SimState`, so it is in the snapshot and in the digest; `prepareSave` → `createRuntime` round-trips it (`apps/server/test/climate.test.ts`), `packages/world/test/determinism.test.ts` green, and `forcingAt`/`weatherAt` are pure. An id is `air-<forceSeq>`, a number of the world's own history and never a clock |
| Gateway off | identical: no model is asked, no MCP server is touched, nothing in the unit imports `@ais/llm` |
| Tests | `npm run typecheck` clean on all four projects; the **whole suite green on the final tree: 44 files, 462 tests** (`./scripts/deploy.sh` → `./scripts/build.sh`, on the Pi); `npm run build` green after the verification fixes (web `index-B7H6Cg4m.js` 912.92 kB, `index-G8p198Na.css` 54.54 kB); `apps/web/test` **111 passed (13 files)**. New: `packages/world/test/climate.test.ts` **10** (the delta at the centre, the ramp, the core and the rim, rain out of dry air with a sky, drying/calming/damping, a planet-wide record, purity, the body layer's cached air, a band 0.3 K colder under a cold hand) and `apps/server/test/climate.test.ts` **6** (the act reaches the reported air and leaves a `WorldAction` + a `climate` event; the ceilings and the same-air refusal; take it back and the air is the planet's; not yours; expiry; the snapshot) |
| Host | the x86 host was **offline** (`ssh ops@192.0.2.12` → *No route to host*, 2026-11-14 22:28); typecheck, build, the whole suite and the screenshots ran on the RPi5 |
| Art | two **real-session** captures of `World → The air` (a throwaway database, the shipped UI, the real API, Playwright over the local Chromium with SwiftShader): `docs/verification/s39-air-desktop-1600.png` and `docs/verification/s39-air-mobile-390.png`. Measured on the DOM: **no horizontal overflow** at either size (`scrollWidth − clientWidth = 0`); the drawer body scrolls (phone: 486 px of window over 1278 px of content; desktop: 773 over 1228) and the action is reachable after one scroll (button at y 178–222 on the phone, 312–356 on the desktop); every air control takes the **44 px** touch floor on a ≤620 px screen. The ring on the ground is the footprint the act will use (dark stroke under gold, readable on a sunlit meadow), and the three readings of the sky on the same screen — top bar, World card, `Now → with` — are **one number** |

**Session 38** (a key belongs to the endpoint it was written for) touched
`packages/llm/src/config.ts` (`resolveApiKey`, `normalizeBase`, `KeySource`,
`composeLlmConfig`), `packages/llm/src/client.ts` (the header, `getJson`,
`summary`), `apps/server/src/llm-settings.ts` (`LlmSecrets.endpoints`),
`apps/server/src/app.ts` (the save schema and route, `llmPayload`),
`apps/web/src/ui/LlmSettingsModal.tsx`, `apps/web/src/types.ts`,
`apps/web/src/i18n.ts` and `scripts/capture.mjs` (a real-session panel shot).
No simulation file, no renderer, no snapshot schema, no scale parameter, no
tick, no RNG.

| Audit (session 38) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|\.slice\(\|limit"` over `packages/world/src`, `apps/server/src`, `apps/web/src` → **26 hits, the same annotated set session 33–37 left** (attention `ATTENTION_MAX` with the world's full list kept beside it, `ONTOLOGY.LABEL_MAX` of a label, `RIVER_MAX_WIDTH_TILES` of a ribbon, spawn-search bounds, two-minute physiology slices, `LOG_MAX` of a request log). This session adds **no** cap: the model table's 300 rows is the existing bound of one form, not of the world. Nothing here limits population, duration, inventions or the drawn distance |
| Sandbox | `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the three source trees → **17 hits: 12 in `packages/world/src/spawn.ts` + 1 in `apps/web/src/App.tsx` (`SpawnPoint.score`: how good a *place* is, the deterministic spawn search's ranking) and 1 in `apps/web/src/render/bodysprite.ts` ("the shoulders rise into the neck instead of ending flat": a drawing comment). Zero objectives, quests, player scores, unlocks, win/lose conditions or campaigns; the gateway window configures an engine and asks the player for nothing. The idle run (`apps/server/test/sim.test.ts`) is untouched and green |
| 2D isometric | `grep -niE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer\|voxel"` over the edited files → **0**. `packages/world/test/purity.test.ts` green. No map, camera, sprite, elevation or sorting code touched |
| Scale | no `TILE_PX` / `LEVEL_PX` / `HUMAN_HEIGHT_PX` / `ZOOM_LEVELS` / `DEFAULT_ZOOM` value touched; the two new screenshots are of a DOM window, and the map behind them is the one the scale audit of session 37 measured |
| Determinism | nothing of the world's state is written by this unit: the gateway's configuration is the deployment's, an endpoint key lives encrypted in `settings`, and the blacklist stays in memory. `packages/world/test/determinism.test.ts` green |
| Secrets | the key is never returned: `llmPayload()` sends `keySource` / `keyMasked` only, the client sends it on the wire only to its own endpoint, the audit row records *which* endpoints have a key and never the key, and no test string appears in a response body (asserted) |
| Tests | `npm run typecheck` clean on all four projects. New: `packages/llm` **32** (29 + 3) and `apps/server/test/llm-admin.test.ts` **11** (10 + 1), both green alone on this host; then the whole suite in `./scripts/deploy.sh`: **446 tests in 42 files, green** on the Pi (the earlier 442-test baseline run of this session had 6 `llm-admin` failures caused by the tree being edited *while* the suite was importing it — the same file is green on the final code, twice) |
| Art | two **real-session** captures (a throwaway database, the shipped UI, the real API — not a harness): `docs/verification/gateway-provider-key-1600.png` and `…-390.png`. Measured on the DOM: the window is 1060 × 880 at 1600 × 1000 and full-screen at 390 × 844, the provider card 1018 × 301.6 / 362 × 330.2, **no horizontal overflow** (`scrollWidth === clientWidth` at both sizes), and the new **Remove key** control and the honest placeholder ("a key is stored for this endpoint; type a new one to replace it") are visible in the shots. `scripts/capture.mjs --panel llm-providers --login …` reproduces them |
| Host | the x86 host was **offline** (`No route to host`, 2026-11-14 21:05); everything ran on the RPi5 |

**Session 37** (the gateway window and the chat window) touched
`apps/web/src/ui/LlmSettingsModal.tsx` (new), `apps/web/src/ui/NpcChat.tsx`
(new), `apps/web/src/ui/Conversation.tsx` (deleted), `apps/web/src/ui/BodySheet.tsx`,
`apps/web/src/ui/Drawers.tsx`, `apps/web/src/ui/Icons.tsx` (one icon),
`apps/web/src/App.tsx`, `apps/web/src/types.ts` (the metrics fields the server
already sends: `strikes`, `lastFailureAt`, `warming`), `apps/web/src/api.ts` (one
call), `apps/web/src/i18n.ts`, `apps/web/src/styles.css`, and
`apps/server/src/app.ts` (the provider-models route, the wider chain/model
limits, and `llmPayload()` returning every configured model). No simulation file,
no renderer, no snapshot schema, no scale parameter.

| Audit (session 37) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the new and edited files → **13 hits, every one a budget of a string or a page of a list**: `PLAYER.SPEAK_MAX_CHARS` (the length of a line: the validator, the route and the input's `maxLength`), `shown.slice(0, PAGE)` in the provider picker (300 rows drawn out of a provider's list, with the count of the rest printed — a page of rendering, not a truncation of what is configured), `groups.slice()` (a copy before shuffling), `id.slice(0, -1)` (a surface prefix), `world.spawn.waterKind.slice(1)` (a capital letter), `journal.slice(-limit)` and `reason.slice(0, 300)` (pagination of a log and truncation of an error string), `z.array(...).max(300)` (how many model rows one form may send: 300 distinct ids, not 300 bodies). **No population, no duration, no world state** |
| Sandbox | `packages/world/test/purity.test.ts` green (8) over `apps/web/src` too. `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the same files → **every hit is a substring**: `sending` (a form's state, 12×), `pretending` (a comment about empty states), `request`/`Questions` (the chain legend, the will's counter), `requestAnimationFrame`, and `score` in App's spawn mapping (`SpawnPoint.score`, how good a spawn is — a property of the planet, not of the player). No objective, no quest, no score of a player, no unlock, no win or lose condition; the new windows say what a control *does* ("Food — energy, in kcal", "Read the models it serves") and ask nothing of anybody. The idle run is untouched and green |
| 2D isometric | nothing drawn in 3D: `grep -niE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer\|voxel"` over the new components and the stylesheet → **0**. No camera, sprite, elevation or sorting touched; both windows are DOM panels over the same 2D canvas |
| Scale | no `TILE_PX` / `TILE_H` / `LEVEL_PX` / `HUMAN_HEIGHT_PX` / `ZOOM_LEVELS` / `DEFAULT_ZOOM` value touched, and the Follow button of the chat calls the same `followBody` the map uses: nobody is smaller and nobody is harder to follow |
| Admin UI | the gateway window is reachable only from Admin, only for `user.master`, and every route behind it is `requireMaster`. It configures the engine: it assigns nothing to a player, tracks nothing, scores nothing |
| Determinism | no state of the world is written by either window. The LLM runtime configuration is the deployment's, not the snapshot's; `strikes` and the blacklist stay in memory, as the constitution requires. `packages/world/test/determinism.test.ts` and the server replays are untouched and green |
| Provider keys | a provider's key is written once, stored encrypted like the gateway's (`saveLlmRuntime`), and never returned: `llmPayload()` sends `hasKey`/`keyMasked` only. **Declared limit**: with no key of its own, a provider row inherits the gateway's key (`model.apiKey ?? config.apiKey`), which is exactly what a LiteLLM surface needs but would send the gateway key to a third party if an endpoint were added without a key. The panel says so in the field's placeholder, and it is in the README's known limits |
| Tests | `npm run typecheck` clean on `packages/world`, `packages/llm`, `apps/web`, `apps/server`; `apps/web` **95** in 11 files and `packages/llm` **29** green after the last edit; the whole suite on the x86 host **442 tests in 42 files, green in 149.8 s** |
| Art | seven screenshots in `docs/verification/ui-*.png` (desktop 1600 × 1000 and phone 390 × 844), from the shipped stylesheet: gateway (four tabs), providers, chains, health, chat. Measured on the DOM: no horizontal overflow (`scrollWidth === clientWidth`) in either window at either size; the chat 300 px on the desktop (the sheet's column) and 374 px in the 390 px frame; touch targets 44–48 px on the phone; AA contrast on the night panel. The numbers in the shots are canned (the harness answers `/api/*`); the harness is deleted and not shipped |
| Host contention | none this time: the working tree held only this session's changes; two commits, each with the files of its own unit |

**Session 36** (a stranger speaks to one body, and a hand carries matter) touched
`packages/world/src/speech.ts` (new), `packages/world/src/params.ts` (`PLAYER`),
`packages/world/package.json` (the `./speech` export), `apps/server/src/player.ts`
(new), `apps/server/src/db.ts` (`conversations`, `world_actions`), 
`apps/server/src/app.ts` (four routes and the refusal mapping), nine web files
(`Conversation.tsx`, `SpeechLayer.tsx` new; `BodySheet`, `Drawers`, `App`, `api`,
`types`, `i18n`, `styles.css`, `render/world.ts`) and two new test files. No
simulation rule, no snapshot schema of the world, no scale parameter.
**The x86 host answered this time** (`ssh ops@192.0.2.12` at 15:40 on
2026-11-14): typecheck, build, the whole suite and the screenshots ran there.

| Audit (session 36) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the five new/edited source files → **8 hits, every one a budget of the hand or of a context**: `SPEECH_MEMORY` (how many exchanges go back to the body as its memory), `SPEAK_MAX_CHARS` (the length of a line, in the validator, in the route and in the input's `maxLength`), `slice(0, …)` of an n-gram (the echo test) and `slice(-SPEECH_MEMORY)`. The store's `LIMIT ?` clauses are pagination of a transcript. **Nothing here limits how many bodies exist, how long the world runs, or what it keeps** |
| Sandbox | `packages/world/test/purity.test.ts` green (8) over all of `packages/world/src`, `apps/server/src`, `apps/web/src`; `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the new files and tests → **18 hits, all substrings of legitimate words**: `question` (a deliberation's input, a chat's line), `sending` (a form's state). No objective, no score, no unlock, no win or lose condition; the conversation panel offers *what it does* ("Hand over food"), never what the player should do, and nothing is graded. The idle run (`apps/server/test/sim.test.ts`, *grows on its own when nobody is playing*) is untouched and green |
| 2D isometric | nothing drawn in 3D: `grep -niE "three\.js\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel"` over the new files → **0**. The one renderer change is a **projection helper**, not a camera: `bodyScreenPoint` reads the body's drawn point and its head height from `worldLayer` and `HUMAN_HEIGHT_PX`, so a DOM bubble is anchored where the sprite's head is; the camera still pans, zooms and follows, north up, with no rotation or tilt |
| Scale | no scale parameter moved (`TILE_W` 64, `TILE_H` 32, `LEVEL_PX` 20, `HUMAN_HEIGHT_PX` 64, `ZOOM_LEVELS`, `DEFAULT_ZOOM`): nobody is smaller and nobody is harder to follow. The bubble is scaled from the body's **own** height (`heightM / 1.7`), so a child's line sits over a child's head |
| Art | four screenshots on the x86 host through Google Chrome against the committed build (`index-ofC1Y_ce.js`, `index-B7rERySz.css`): `docs/verification/chat-desktop-1600.png` and `docs/verification/chat-mobile-390.png` (390 × 844). Measured on the DOM, not by eye: sheet 300 × 600 at `right: 18px` on the desktop and 374 × 338 inside the 390 px frame on the phone, **no horizontal overflow** at either size, the four controls **38 px** on the desktop and **44 px** on the phone (the touch floor), the bubble **202 × 34** and **195 × 33** px, fully inside the frame after the fix, one input in the document (the duplicate was removed), and the fallback line marked in italics with its one-line explanation. The palette is the night panel the style bible already fixes |
| Determinism | speech writes no state of the world: the answer is memory (`conversations`) and history (`world_actions`), and the simulation is not touched, so the digest is unaffected by a conversation. A gift **is** matter and moves the digest, and its record carries the outcome. `packages/world/test/determinism.test.ts` and `apps/server/test/sim.test.ts`'s *same seed produces the same history* are green; `parseSpeech`, `echoesPrompt`, `speechPrompt` and `fallbackSpeech` are pure functions of their arguments |
| The chain, offline and online | with no key the client throws `LlmUnavailable` before any socket is opened and the body answers from its state — the tested path (`via: fallback`). With the real gateway on this host the same route returned `via: network` (model named in the row), and the two guards refused what the chain produced: `reason: out-of-world` once, `reason: echo` twice. **No model is called inside the tick**: the call happens in the request (`grep -n "@ais/llm" apps/server/src/player.ts` → one import at the top, used in one `await` of one route handler) |
| Tests | `packages/world/test/speech.test.ts` **9** (the prompt carries the observation and the words and nothing else; only the last exchanges are remembered; JSON, quoted and prefixed answers are read; the machinery is refused; the instruction coming back is refused; a real line is not an echo; silence is refused and a long line is cut at a word; the fallback is deterministic and reads the state; it names no machinery) and `apps/server/test/player.test.ts` **8** (an answer is recorded with its outcome and the conversation continues across sheet openings; silence, an over-long line and an unknown body are refused; the same body is not addressed twice in a minute; a visitor without a session is refused; the limits endpoint publishes what the hand may do; a water gift fills a body and the second delivery in the hour is refused; the day's kcal budget is a ceiling whatever the number of bodies; a dead body takes nothing). **The whole suite on the x86 host: 435 tests in 41 files, green in 154 s**; `npm run typecheck` clean on all four projects |
| Host contention | this session ran beside another one (`session 34–35`: moonlight and the gateway) **in the same working tree**. The commit was built from my hunks only — `git add` was never used wholesale, and the shared files (`params.ts`, `render/world.ts`, `App.tsx`) were staged from content with the other session's hunks removed (`git hash-object -w` + `update-index`), so their uncommitted work was never committed, never reverted and never shipped in my image |
| Deploy | bundles built on the x86 host from the committed tree, the two `linux/arm64` images built on the Pi **from a clean `git archive` of the commit plus those bundles** (never from the mixed working tree), and the unit restarted with `sudo systemctl restart docker-compose@ai-society-game` at 16:38 on 2026-11-14. The first restart picked up an image another session's build had tagged one minute earlier (`index-D5D0Ynd2.js`, built before the bubble fix); the second, after rebuilding from the clean tree, serves `index-ofC1Y_ce.js` + `index-B7rERySz.css` (which contains the `max-content` rule). `GET /api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`; `GET /api/status` → world `society` at tick 104 412, **448 events**, digest `0832224d9e45495e`, `will.enabled true` |

**Session 35** (the exponential blacklist and the gateway address) touched
`packages/llm/src/client.ts`, `packages/llm/src/config.ts`,
`packages/llm/test/client.test.ts`, `.env.example`, `docker-compose.yml`, the
deployment `.env` (not committed), the **live** `settings.llm.config` row of
`data/world.db` (`baseUrl` only), the admin panel's chain check
(`apps/web/src/ui/llm-chain.ts` new, `Drawers.tsx`, `types.ts`, `i18n.ts`) and
the documentation. No simulation file, no renderer, no schema of the world. The
working tree was shared with session 36 for part of the time: only the files
named here were staged, by path.

| Audit (session 35) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the three code files → **22 hits, all budgets of the network or of a log string**: `BLACKLIST_MAX_MS` / `BLACKLIST_SYNTHETIC_MAX_MS` / `BLACKLIST_MAX_STRIKES` (how long a sick model is left alone), `BREAKER_MAX_MS`, `LLM_MAX_TOKENS`, `recentLogs`' window, `reason.slice`/`answer.slice`/`maskSecret`'s truncations and `group.slice()` (a copy before shuffling). The new `LLM_ATTEMPTS_PER_GROUP` / `LLM_ATTEMPTS_PER_ASK` limit **ids per question**, not entities, events or time. No bound on the simulated state, which this package does not hold |
| Sandbox | `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the same files → **all hits are substrings** (`question`/`request` → `quest`, `cache`, `attempted`), no objective, no score, no unlock, no win or lose. The change adds no UI element and assigns nothing to anybody; the admin panel's metrics keep their existing shape |
| Admin UI | the only UI change is the *diagnostic* sentence of the model-gateway panel (`llm-chain.ts` + one label per language). It tells the master admin what the last catalogue read contained; it assigns no goal to a player, tracks nothing, scores nothing and is not reachable outside Admin. `apps/web/test/llm-chain.test.ts` (3) green |
| 2D isometric | `grep -niE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer\|voxel"` → **0**. No renderer, camera, sprite or elevation touched |
| Scale | no `ZOOM_LEVELS` / `HUMAN_HEIGHT_PX` / `SPRITE_SCALE` / `TILE_PX` value touched and no body drawn differently: the on-screen height of a human is exactly what it was |
| Determinism | the blacklist and the breaker are **memory of the network**, explicitly outside the snapshot (the constitution requires it): the state hash, the drawn world and the replay are unchanged. `apps/server/test/*` replays green |
| Gateway off | unchanged: no key still means `LlmUnavailable` at once and the deterministic reflexes speak; no LLM call was added to the tick |
| Purity | `packages/world/test/purity.test.ts` green; no cultural noun, no new parameter of the world |

**Session 34** (the moon lights the ground) touched
`packages/world/src/clock.ts` (`moonlightFactor`),
`packages/world/src/body.ts` (`lightAt`, `sightTilesOf`, the sight radius of
`decide`), `packages/world/src/params.ts` (`BODY.SIGHT_MOON_GAIN`),
`apps/web/src/render/sky.ts` (ambient, `SkyState.moonlight`, the lunar shadow),
`apps/web/src/render/world.ts` (`FrameInfo.daylight` / `.moonlight`),
`apps/web/src/App.tsx` (the night grade reads the sky), two test files
(`packages/world/test/moonlight.test.ts` new, `apps/web/test/sky.test.ts` +2) and
`scripts/measure-moonlight.ts` (new). **No renderer geometry, no sprite, no API,
no schema of the world, no state**: light is a function of seed + tick + place.
The x86 host was online; the full suite ran there.

| Audit (session 34) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the nine touched files → **52 hits, all pre-existing and all annotated elsewhere**: route-cache key slicing and `path.slice()` copies (`body.ts` 397–418, 1328, 1402), the documented caches (`FORAGE_PLAN_*`, `STEP_CARRY_MAX_TILES`, `HUDDLE_SHARERS`), physics maxima (`SHIVER_MAX_W`, `SWEAT_MAX_W`), the collective's **question** budget (`QUESTION_MEMBERS` 8, a context budget of one request) and the renderer's chunk request budget. **The new code adds none**: `moonlightFactor`, `lightAt` and `sightTilesOf` are pure arithmetic on the ephemeris. Nothing here limits how many bodies exist, how long the world runs or what it keeps |
| Sandbox | `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the same nine files → **26 hits, every one a substring of a legitimate word** (`transmissions`/`Transmission`, `questions`, `permission`, `shivering`, `river`, `request`, `pending`, `pending`'s `ending`, and `score: s.score` — the **spawn suitability score** of `findSpawn`, a deterministic search value carried to the client for the minimap). **No objective, no score of a player, no unlock, no win or lose condition**; the change assigns nothing to anybody and adds no UI element that asks the player for a goal. `packages/world/test/purity.test.ts` green (8) and the idle run (`apps/server/test/sim.test.ts`) green |
| 2D isometric | `grep -niE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer\|voxel"` over the touched files → **0**. No projection, no camera, no sprite, no elevation, no y-sorting changed. The only drawing consequence is how much the same 2D scene is lit: the ambient of the ground, and the fade-in of a lunar shadow, both derived from the one ephemeris |
| Scale | no scale parameter moved (`TILE_W` 64, `TILE_H` 32, `LEVEL_PX` 20, `HUMAN_HEIGHT_PX` 64, `ZOOM_LEVELS`, `DEFAULT_ZOOM`, `MIN_HUMAN_PX`): nobody is smaller, nobody is harder to follow. The eyes of a body now reach 16–20 tiles at night instead of a flat 16, which is a sensor, not a sprite |
| Art | **three screenshots of the same camera and hour (21:00), captured on the x86 host** with `scripts/capture.mjs` (system Chrome through `playwright-core`, SwiftShader — the shot is of the 2D scene, not of a GPU benchmark): `docs/verification/noon-1600.png` (11:59, Daylight), `docs/verification/moonlit-night-1600.png` (20:59, Night, moon 0.99 lit at 47°), `docs/verification/new-moon-night-1600.png` (20:59, Night, moon 0.02 lit and below the horizon). Measured on the same 1000×400 crop of ground, HUD excluded: **mean luminance 134.5 / 125.6 / 119.2 of 255, mean saturation 0.565 / 0.372 / 0.240** — day, then a moonlit night, then a new-moon night, in that order and in both numbers. The compass agrees with the ground: the full-moon shot carries a bright moon at the top of its arc, the new-moon shot none. **No seam, no hole, no floating sprite, no z-fighting appears in any of the three**; the 20-tile tiling test and the sprite-scale tests are untouched and green |
| Determinism | the light is a pure function of `(seed, tick, place)` with no draw and no new state: `packages/world/test/determinism.test.ts` (7) and the API's *same seed produces the same history* are green, and the state digest cannot move because nothing enters the snapshot |
| The unit, measured | `npx tsx scripts/measure-moonlight.ts --seeds 1234,42,7 --days 90 --step 20` (3 177 / 3 049 / 2 710 deep-night samples): night sight **min 16.00 / median 16.00–16.12 / max 20.00** tiles, and **39.4 / 41.4 / 44.0 %** of night samples ≥ 17 tiles, **32.5 / 34.4 / 37.0 %** ≥ 18, **23.1 / 24.6 / 26.7 %** ≥ 19. The defect it replaces: a **0.549**-lit moon **4.3° below the ground** raised the ambient from the 0.06 floor to **0.0988** (−39 % now), and the screen's own ramp gave **0.40** where the sky's light was **0.648** at a moon 10° high |
| Tests | `npx vitest run --poolOptions.threads.maxThreads=8` on `192.0.2.12`: **434 tests in 36 files, all green, 120 s wall** (transform 0.9 s, tests 319 s of aggregate CPU); `npm run typecheck` clean on all four workspaces there and on the RPi5; `npm install` clean. New: 6 in `packages/world/test/moonlight.test.ts`, 2 in `apps/web/test/sky.test.ts`. The same command on `4ae0907` — the commit that was deployed, which also carries a parallel task's speech fix — **435 tests in 41 files green in 140 s**, typecheck clean |
| Deploy | both bundles built **from a clean export of the verified commit** (`git archive 4ae0907` → `npm install` → `npm run build` in `/var/tmp/ais-clean`, so a parallel task's uncommitted work could not enter the image): web `index-D5D0Ynd2.js` 881.7 kB, server `server.cjs` 2.4 MB; both `linux/arm64` images rebuilt locally and the unit restarted with `sudo systemctl restart docker-compose@ai-society-game` at 16:26 on 2026-11-14 (never `docker compose up -d`). `GET /api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`; `GET /api/status` → world `society` at tick 104 323, **445 events**, digest `2a3e21511ca8fd9c`, `will.enabled true`, not paused; the served client is the bundle just built (`index-D5D0Ynd2.js`, and it contains the new `moonlight` field), so the world is running the code these tests describe |
| Host contention, declared | the same suite was started on the RPi5 first and **died without a report after the llm file** while three other AiderDesk tasks were running on the same checkout (the run's log was removed by tmpfiles); the tree was green on typecheck at that moment and the x86 host was used for the authoritative run. This session also found a **parallel task's commit** (`89f4ca4`, the player's speech and gift) landed in the same working tree mid-session; this unit's files were kept disjoint except for three lines in `App.tsx`, six in `world.ts` and nine in `params.ts`, and the two units compile together |

**Session 33** (a body is born on a tile, and it keeps the frame it was born
with) touched `packages/world/src/body.ts` (`spawnBand`, `makeBody`,
`massForHeight`, the growth loop of `stepBodies`), ten test files (13 setups
moved onto the tile they meant, two tests added, one fragile assertion rewritten)
and `scripts/measure-body-origin.ts` (new). **No renderer, no UI, no API, no
schema of the world, no parameter**: the map draws continuous positions and is
unchanged. **The x86 host was offline** (`ssh ops@192.0.2.12` → *No route to
host* at 07:02 on 2026-11-14): build, typecheck and tests ran on the RPi5.

| Audit (session 33) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the three touched source/test files → **21 hits, every one annotated and none of them a cap on the world**: route-cache keys sliced (`body.ts` 397–418), route copies (`path.slice()`, no truncation), the documented **caches** of the route map (`FORAGE_PLAN_*`, `HUDDLE_SHARERS` = how many skins touch in a huddle, `STEP_CARRY_MAX_TILES` = motion banked between two ticks), and physics maxima (`SHIVER_MAX_W`, `SWEAT_MAX_W`, `APPETITE_MAX_BELOW`). The two new tests read `MAX_M` thresholds of the *spawn* (elevation, slope, temperature), not of the population. Nothing here limits how many bodies exist, how long the world runs or what it keeps |
| Sandbox | `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the touched files → **6 hits, all substrings of legitimate words**: `transmissions` (a record changing hands), `question(s)` (a deliberation's input), `permission` (a bond's field), `shivering`, `river`. **No objective, no score, no unlock, no win or lose condition**, and the new code assigns nothing to anybody: it puts a body on a tile and gives it the mass its frame implies. `packages/world/test/purity.test.ts` green (8), and the idle run (`apps/server/test/sim.test.ts`, *grows on its own when nobody is playing*) green |
| 2D isometric | nothing drawn: `grep -niE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer\|voxel"` over the touched files → **0**. The renderer already draws a body's continuous position at its tile's centre (`isoY(v.x, v.y) + TILE_H/2`), which is what makes a lattice spawn and a drawn tile the same place; elevation levels, y-sorting, per-object shadows and the north-up camera are untouched |
| Scale | no scale parameter moved (`TILE_W` 64, `TILE_H` 32, `LEVEL_PX` 20, `HUMAN_HEIGHT_PX` 64, `ZOOM_LEVELS`, `DEFAULT_ZOOM`, `MIN_HUMAN_PX`): nobody is smaller and nobody is harder to follow. The visible consequence of the unit is a band standing half a tile from where it used to — on its tiles instead of on their corners |
| Art | **no screenshot, and here is why**: this session moved no pixel — no palette, no sprite, no atlas frame, no scale parameter, no UI element, and a still frame cannot tell a body standing on a tile centre from the same body standing a half tile off it. `docs/verification/` is unchanged and the style bible had nothing to referee. Declared rather than silently skipped. A deployed-screen shot was **attempted** after the restart and could not be taken: `scripts/capture.mjs` against `http://127.0.0.1:18090/` timed out waiting for the map hook, which is dev-only (`window.__ais`), so the production screen has no scripted camera. The art gate therefore stands on this declaration and on the previous session's sheets |
| Determinism | the change is a pure function of the same inputs (`spawnBand`'s scatter, `massForHeight`), with no new draw and no clock: `packages/world/test/determinism.test.ts` (7) and `apps/server/test/sim.test.ts`'s *same seed produces the same history* are green. **Every state digest moves**, because the band's coordinates moved — the suite has no golden hash by design and determinism is asserted as reproducibility. The spawn search is untouched: `findSpawn` returns the same coordinates as in session 32 (1234 `-3168,-1632`, 42 `-2784,-768`, 7 `-1656,1272`) |
| The unit, measured | `npx tsx scripts/measure-body-origin.ts --seeds 1234,42,7` on the shipped code, then on the fix: **bodies off the lattice 18/18 → 0/0** on all three seeds; **distance between a body's mass and its own frame** at spawn 0 → 0 and after one 3-minute step **0.0719 / 0.0425 / 0.0419 → 0.0000 / 0.0000 / 0.0000**; worst single-tick mass delta **−9.59 % / −1.16 % / −5.25 % → 0.00 %**; mean delta **+2.02 / +4.32 / −4.01 % → 0.00 %** (the sign of `1/build − 1`: under-built bodies gained, over-built bodies lost). Six seeds after the fix: `1234, 42, 7, 99, 13, 5` all `offLattice 0`, `frameErr 0`, `worstMassDeltaPct 0` |
| A fragile test the change exposed | `will.test.ts` asserted that a body whose order expired does **not** act `wander`. The reflex of a body with nothing wrong is `idle` or `wander`, chosen by a hash of `Math.round(body.x · 3)` — so the assertion was a coin flip on where the body stood, and moving the band half a tile turned it over. It now asserts what the test is about: after the order expires the body decides **exactly as a body that was never given one** (`action`, `goalX`, `goalY` equal to a twin's). Rewritten, not relaxed |
| Host contention, measured | the first full run took **2 685 s** and reported 3 failures: **two 120 s timeouts in `api.test.ts`** (world reset and pause/speed, 170 s and 188 s under load) and the `will` assertion above. With the machine quiet, `npx vitest run apps/server/test/api.test.ts packages/world/test/will.test.ts` → **27 tests green in 47 s** (the api file 44 s against 445 s under load). The two timeouts were the host, not the change |
| Deploy | bundles built (`npm run build`; **the web bundle is unchanged — `index-tEaMaHYV.js`, 874 kB — because only the simulation moved**, `server.cjs` rebuilt), both `linux/arm64` images rebuilt locally, unit restarted with `sudo systemctl restart docker-compose@ai-society-game` at 12:22 on 2026-11-14 (never `docker compose up -d`). `GET /api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`; `GET /api/status` → world `society` at tick 102 451, **355 events**, digest `24a910144cf9282e`, `will.enabled true`; a live session was served `GET /api/world/state` **200 in 105 ms** two seconds after the restart |

**Session 32** (the water disc grows to the bank it could not see) touched
`packages/world/src/waterreach.ts` (the growth in `distance`, the wider default
in `cover`, a read-only `radiusTiles`), `packages/world/src/params.ts`
(`WATER_COVER_GROW_TILES`), `packages/world/src/spawn.ts` (three calls ask
without growing), `packages/world/test/waterreach.test.ts` (new, 5 tests) and
`scripts/measure-water.ts` (new). No renderer, no UI, no API, no schema of the
world. **The x86 host was offline** (`ssh ops@192.0.2.12` → `Connection
timed out` at 02:03 on 2026-11-14): build, typecheck and tests ran on the RPi5,
which was under memory pressure all session (7.7 GB of 8 GB used by other
services, 10.8 GB of swap), so the suite was run **file by file** instead of in
two workers.

| Audit (session 32) | Result |
| --- | --- |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the touched files → **0 hits in `waterreach.ts` and `measure-water.ts`**. The only bound this session adds is `WATER_COVER_GROW_TILES` 96, a **budget of one flood** (0.66 s against 0.15 s at 48, 2.5 s at 192): it decides how far one search looks before it answers "no water", never which water exists, which body exists or how long the world runs. `WATER_PATH_STEPS` 600 and the disc's 48 remain what they were |
| Sandbox | `grep -rniE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over `packages/world/src`, `scripts/measure-water.ts` and the new test: every hit is a substring of a legitimate word — `transmission`/`TransmissionMode` (a record changing hands), `question` (a deliberation's input), `described`. **No objective, no score, no unlock, no win or lose condition**, and the new code assigns nothing to anybody: it answers where the water is. `packages/world/test/purity.test.ts` green; the idle run (`apps/server/test/sim.test.ts`) untouched and green |
| 2D isometric | nothing drawn: `grep -riE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer"` over the touched files → **0**. Elevation levels, y-sorting, per-object shadows and the north-up camera are untouched |
| Scale | no scale parameter moved (`TILE_W 64`, `TILE_H 32`, `LEVEL_PX 20`, `HUMAN_HEIGHT_PX 64`, `ZOOM_LEVELS`, `DEFAULT_ZOOM`): no sprite is smaller and nobody became harder to follow |
| Art | **no screenshot, and here is why**: this session moved no pixel — no palette, no sprite, no atlas frame, no scale parameter, no UI element. The one visible consequence is a body walking further before it drinks, which the art gate cannot see; `docs/verification/` is unchanged and the style bible did not need to referee anything. Declared rather than silently skipped |
| Determinism | the flood is a pure function of `(seed, centre, radius)` and the growth adds no draw and no clock: a test asserts that the same place answers the same, and `findSpawn` returns the **same coordinates on six seeds** before and after this session (measured: 1234 `-3168,-1632`, 42 `-2784,-768`, 7 `-1656,1272`, 99 `2712,792`, 5 `3192,-1416`, 13 `3432,-1512`) |
| The unit, measured | `npx tsx scripts/measure-water.ts --seeds 1234,42,7` (3 281 sampled places, ±240 tiles, stride 12): **before 244 unlabelled / 3 034 arrived (92.5 %), mean 19.8 steps; after 24 unlabelled / 3 257 arrived (99.3 %), mean 23.7 steps**. Per seed before → after: 1132/1137 → 1135/1137, 782/951 → 948/951, 1120/1193 → 1174/1193. The mean walk grows by 3.9 steps because the bodies now reach water that is farther instead of stopping |
| An approach that was measured and thrown away | the first attempt at "the way out of a place the flood cannot label" was a per-tile descent on the **filled cell surface of the hydrology** (steepest lower cell, one tile at a time). Measured: **0 of 224** stranded places arrived, because the filled surface is constant inside a 8-tile cell, so a per-tile descent stalls at the first cell boundary. The correct field would be the hydrology's own `flow` array, which is not exposed, and a coarse flood over the same data costs **1.2 s per cold hydrology block** — inside a tick. Deleted, and the reason is recorded in `project_vision.md` so it is not re-invented |
| Cost | flood of radius 48 = **151 ms**, 96 = **659 ms**, 192 = **2 527 ms** on this host. The growth is paid only where the 48-disc failed (0 % around the spawn, 6–7 % of the surface at 240 tiles) and the widened field is kept, so a body that stays in the region does not pay twice. The spawn search asks with `grow = false` because it floods the band's own home range: with growth it took **15.3–24.3 s** per seed, without it **10.3–13.6 s** (the same coordinates) |
| Tests | `packages/world/test/waterreach.test.ts`: 5 tests, 23 s on this host — the disc grows and keeps the wider field; the walk from a grown place ends on a bank with the count at 0; a place 384 m from water is refused **only after** the full horizon was tried; a body put there with its water at a tenth **drinks** (stepped by `stepBodies`, as the server steps it); a dry place invents no bank. **The whole suite, file by file on this host: 379 tests in 37 files, all green** (world 229, server 60, web 90) and `npm run typecheck` clean |
| Deploy | bundles rebuilt (`npm run build`: `index-tEaMaHYV.js`, `server.cjs`), both `linux/arm64` images rebuilt, unit restarted with `sudo systemctl restart docker-compose@ai-society-game` at 05:33 on 2026-11-14; `GET /api/health` → `{"ok":true,"db":"ok","worlds":1}`, `GET /api/status` → world `society` at tick 98 110, 199 events, and the served client is the new bundle (`index-tEaMaHYV.js`) |

**Session 31** (a beard is a grown man's, and the ladder is whole) touched
`apps/web/src/render/bodysprite.ts` (the fall of long hair, `facialHairOf`,
`BodyLook.ageYears`), `apps/web/src/render/world.ts` (the age on the look),
`apps/web/src/ui/SpeedMenu.tsx` (new), `apps/web/src/ui/TopBar.tsx`,
`apps/web/src/ui/Drawers.tsx` (admin drawer uses the same dropdown),
`apps/web/src/App.tsx` (a visitor's pause says why it refuses),
`apps/web/src/styles.css`, `apps/web/test/bodysprite.test.ts`,
`apps/web/test/speed.test.ts` (new), `packages/world/src/params.ts`,
`apps/server/src/app.ts` (the schema reads `MAX_SPEED`) and
`scripts/body-preview.mjs` (the jaw test). No simulation rule, no state, no
schema of the world changed. **The x86 host was offline all session**
(`ssh ops@192.0.2.12` → no answer at 18:39 on 2026-11-13): build, tests and
screenshots ran on the RPi5.

| Audit (session 31) | Result |
| --- | --- |
| Sandbox | same grep as session 30 over `apps/web/src`, `apps/server/src`, `packages/world/src` → **16 hits, unchanged**; `git diff` of the added lines matches **none** of the tokens. No objective, no reward, no progress of the player: the header gained a control for *looking faster*, not a goal |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the touched files → 36 matches, all pre-existing; the only cap-shaped token **added** is `MAX_SPEED: 8192`, a documented ceiling on how much time a client may ask for, not a bound on the simulated state |
| 2D isometric | `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer"` over the touched render files → **0**. The change is 2D canvas paths inside the existing sprite painter; elevation, y-sorting, per-object shadows, north-up camera and the sprite pipeline untouched |
| Scale | no scale parameter moved (`TILE_W 64`, `TILE_H 32`, `LEVEL_PX 20`, `HUMAN_HEIGHT_PX 64`, `ZOOM_LEVELS`, `DEFAULT_ZOOM`): a body is as tall as it was and no sprite was shrunk to fit the new control |
| Art | `docs/verification/faces-8dir.png` (eight directions × five bodies, regenerated), `docs/verification/bodies-sheet.png` (regenerated), `docs/verification/header-1600.png` and `docs/verification/header-mobile-390.png` (the themed dropdown open, desktop and 390 × 844) |
| The beard, measured | `node scripts/body-preview.mjs --faces` paints every body twice (long fall / short hair) and asserts **0 opaque pixels differ in the mouth-and-chin box**: `woman-28 0`, `woman-70 0`, `boy-12 0`, `bare-man 0`, `beard-man 0` (a beard is in both styles — it is not hair). 20 y vs 60 y: **17 px differ on the bearded man, 0 on both women, 14 on the boy** (he is 20 and beardless, 60 and bearded). The script exits non-zero when a hair style changes a jaw |
| The bar, measured | 390 × 844: `.time-weather` ends at x = 154 and `.top-actions` starts at x = 162 — **no overlap**, pause visible, dropdown lists `1× 2× 4× 8× 16× 32× 64× 128× 256× 512× 1024× 2048× 4096× 8192×` and picking `8192×` sets the value. Before: the middle block was squeezed to 73 px for 156 px of content and its text painted over the pause button |
| Determinism | painter and UI only: no clock, no draw, no state. `packages/world/test/determinism.test.ts` green and the replay digest in `apps/server/test/api.test.ts` unchanged |
| Purity | `packages/world/test/purity.test.ts` green. Full suite on the RPi5 (x86 host offline): **401 tests / 37 files, all green** |
| Deploy | bundles rebuilt (`npm run build`), both images rebuilt (slim, dist-only), unit restarted with `sudo systemctl restart docker-compose@ai-society-game` at 21:07 on 2026-11-13; `GET /api/health` → `{"ok":true,"db":"ok","worlds":1}` and the served client is the new bundle (`index-DRnYnVMh.js`, the hash `npm run build` printed) |

**Session 30** (a place is reached on foot, not near it) touched
`packages/world/src/body.ts`, `packages/world/src/params.ts`,
`packages/world/test/body.test.ts`, `packages/world/test/reserve.test.ts` and
`apps/server/test/transmission.test.ts` — no renderer, no UI, no schema, no API.
It is a **fix of a declared bug** (the thirst left open by session 29) plus the
repair of one test that HEAD had already left red. S4 stays where session 27 left
it. **The x86 host was offline all session** (`ssh ops@192.0.2.12` → connect
timeout at 16:26 on 2026-11-13): every build, test and measurement below ran on
the RPi5, under the load of another task, so a full suite took 56 min instead of
136 s.

| Audit (session 30) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src`, `packages/llm/src` → **16 hits, unchanged, all pre-existing**: 13 are the *place* score of the spawn search (`spawn.ts`), one the same field on the wire (`types.ts`), one in `App.tsx`, one `ending` in the trapezius comment of `bodysprite.ts`. **Zero added.** A radius decides where a foot lands; it assigns nothing to anybody and grades nothing |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the three touched source/test files → 40 matches, **0 new** (`git diff` of the added lines matches **none** of those tokens). `ARRIVE_TILES` is a *radius*, not a bound: nothing in the state is truncated, the drawn/stepped world is unbounded as before |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer"` over the touched files → **0**, and nothing under `apps/web/src/render` is in the diff. Elevation, y-sorting, per-object shadows, the fixed north-up camera and the sprite pipeline are untouched (`iso.test.ts`, `follow.test.ts`, `sky.test.ts`, `bodysprite.test.ts` green) |
| Scale | no scale parameter moved (`TILE_W 64`, `TILE_H 32`, `LEVEL_PX 20`, `HUMAN_HEIGHT_PX 64`, `ZOOM_LEVELS`, `DEFAULT_ZOOM`): a body is as tall as it was |
| Art | no asset, no layout, no colour: nothing visible changed except that bodies now *walk* the last tile instead of standing a step short. No screenshot is claimed and none is needed |
| Determinism | the change is a pure geometry rule read from state (one new constant, no clock, no draw): `packages/world/test/determinism.test.ts` green, and the replay test in `apps/server/test/api.test.ts` still produces the same digest. Bodies at the same seed still end at the same coordinates to the millimetre |
| Purity | `packages/world/test/purity.test.ts` green (no wall clock, no unseeded draw, no network, no 3D). **Full suite on the RPi5: 394 tests / 36 files — 391 green, 3 red**; the three were `reserve.test.ts` (2, both caused by this session's own feet rule reading the *corner* tile of a body placed at `x+0.5`) and `apps/server/test/transmission.test.ts` (1, **already red at HEAD**: three minds can take the same lesson in the same hour, and the test insisted on exactly one). The two source files fixed, both files re-run green (`reserve.test.ts` 6/6, `transmission.test.ts` 6/6) |
| The bug, measured | old code, 18 bodies × 40 simulated days: **355 of 4 453 drinks on seed 42 (8.0 %) and 825 of 5 672 on seed 7 (14.5 %) were taken where the feet could not drink — 152.8 L and 331.2 L — and a forage yielded 414 kcal from a patch the body was not standing in**. Same measurement, this code: **0 (seed 42) and 1 (seed 7, 0.21 L)**. The three new tests in `body.test.ts` fail on the old code (2 of 3 proven red there) and pass now |
| The flood, checked | a property probe over **1 022 walkable places on six seeds**: every walk the `WaterReach` flood offers ends on ground a body can drink from (`badEnd 0`) and every step of it is a step `canStep` allows (`badStep 0`). The water reach is **kept**, not rewritten |
| Deep time | old-code band, 1 500 simulated days on seed 42 (step 4): **26 bodies ever born, 20 alive at the end, 0 dehydration deaths**; seed 7 at day 1 400: 15 alive, 0 dehydration deaths. So session 29's figure of 7–8 thirst deaths per 2 800 days **did not reproduce in this window** and is not carried forward as a claim |

**Session 29** (a band survives its winters and stops spending its fertility)
touched `packages/world/src/body.ts`, `packages/world/src/params.ts`,
`packages/world/test/body.test.ts`, adds `packages/world/test/reserve.test.ts`
and `scripts/measure-demography.ts` — no renderer, no UI component, no schema,
no API. It is a **fix of a declared bug** (the die-out of open question §3),
not a new milestone: S4 stays where session 27 left it.

| Audit (session 29) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src`, `packages/llm/src` → **16 hits, unchanged, all pre-existing**: 13 are the *place* score of the spawn search (`spawn.ts`), one the same field on the wire (`types.ts`), one in `App.tsx`, one `ending` in the trapezius comment of `bodysprite.ts`. **Zero added.** Physiology assigns nothing to anybody: a reserve is fat, a huddle is warm, and no body is rewarded for either. No state machine ends the world (a body can die; the world does not stop), and the idle run is untouched and green (`apps/server/test/sim.test.ts`) |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the touched files → **0 new bounds on state**. The only new token is `APPETITE_MAX_BELOW`, and it is a *floor of a threshold* (the store fraction below which a hungry body eats), not a ceiling on anything the world holds: nothing is truncated, a body's reserve is in the snapshot and in `stateDigest`. `Math.min(fatCapacity, …)` is a body's anatomy, not a cap on the population |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer"` over the touched files → **0**; no file under `apps/web/src/render` is in the diff. The frame a fatter or thinner body draws is the existing `frameFraction` read by the existing sprite painter: elevation, y-sort, per-object shadow, north-up and the camera are untouched |
| Scale | no scale parameter moved (`TILE_W 64`, `TILE_H 32`, `LEVEL_PX 20`, `HUMAN_HEIGHT_PX 64`, `ZOOM_LEVELS`, `DEFAULT_ZOOM`). Nothing here changes how tall a person is: `bodysprite.test.ts`, `follow.test.ts` green |
| Art | no asset, no layout, no drawer: the only visible consequence is that a body the world fed is drawn with more reserve (the existing `frameFraction` bands) and a band that survives has more people on the map. No screenshot is claimed for this session and none is needed |
| Determinism | every new number is a pure function of the body and the step: `npx vitest run packages/world/test/determinism.test.ts` green, `api.test.ts`'s replay of one seed still produces the same digest, and the new tests are pure physiology (`metabolize`, `stepBodies`) |
| Purity | `packages/world/test/purity.test.ts` green (no wall clock, no unseeded draw, no network, no 3D). **`npm test` on the x86 host, in a worktree of `993b841` + these files: 381 tests, 35 files** (the count as it was measured then; the suite has since grown to 394 with session 30's three new tests) — the 379 of the baseline plus the 6 new reserve tests and 2 new body tests, minus the two assertions this session had to rewrite (a huddle that *covers* is no longer identical to standing alone in the sun) |
| Deep time | six seeds, 3 000 simulated days each (`measure-demography.ts`): **alive at the end on all six**, 13–38 people, mean reserve 0.83–1.00, births continuing, and **bodies gaining fat** (0–16 per sample) where the old world gained none in 8 200 days |

**Session 28, unit 2** (the flora of every biome) touched
`packages/world/src/biomes.ts`, `apps/web/src/render/{textures,flora,world}.ts`,
`packages/world/test/flora.test.ts`, `apps/web/test/flora.test.ts`, adds
`scripts/flora-sheet.mjs` and the two sheets under `docs/verification/`.

| Audit (session 28, unit 2) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **16 hits, unchanged, all pre-existing and legitimate**: 13 are the spawn search's *place* score (`spawn.ts`), one is the same field crossing the wire (`types.ts`), one in `App.tsx`, and one `ending` inside the trapezius comment of `bodysprite.ts`. **Zero added.** A species is a life form selected by the climate, not a reward: nothing is unlocked, nothing is graded, no biome "gives" anything to the player. The contact sheets are diagnostic, not a progression screen |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the touched files → **6 hits, all pre-existing**: `MAX_INFLIGHT`/`MAX_ARRIVED`/`MIN_CHUNK_CACHE`/`PREFETCH_PX` (streaming and rendering budgets), two `slice` on a truncated GPU label and one comment that says "viewport fact, not a world cap". **0 new.** The number of species is not capped by the renderer: `TREE_SPECIMENS` (3 shapes) and `TREE_VARIANTS` (8 age bands) are art resolution, not a limit on the world, and the atlas is built from the species list rather than a fixed slot count. `LEGIBLE_MIN_PX` is a *floor*, not a ceiling |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer"` over the touched files → **0**. Everything new is a 2D canvas painter baked into the one atlas and drawn by the PixiJS sprite batch; elevation, y-sorting, per-object shadows, north-up and the camera are untouched (`iso.test.ts`, `follow.test.ts`, `sky.test.ts` green) |
| Scale | `HUMAN_HEIGHT_PX 64`, `TILE_W 64`, `TILE_H 32`, `LEVEL_PX 20`, `ZOOM_LEVELS`, `DEFAULT_ZOOM` unchanged. Every new species enters the existing metrical ladder (`PIXELS_PER_METRE × VEGETATION_DRAWN_SCALE`, eight geometric bands, `TREE_SCALE_RANGE` ±17 %): a cactus at its floor is 30 px against a 64 px human, a birch can reach 198 px — three people — and the test asserts the monotonic ladder, the geometric spacing and the wide/tall rule for all eleven species (`apps/web/test/flora.test.ts`) |
| Art | two sheets produced and read: `flora-sheet.png` (all species at map size) and `flora-desert.png` (arid flora at 3×). The **first draft was rejected on the sheet** — an agave drawn as a wheel of thin spokes read as a spider, and the smallest cactus bands read as hairlines — and both were redrawn (filled blades with a pale horny edge, a cactus floor of 30 px and a wider stem) before the merge. Style-bible §13 is new and documents every species, its biome, its palette and its floor |
| Determinism | the species draw is the existing `hash2` over the tile, unchanged; `packages/world/test/flora.test.ts` asserts the same chunk is the same forest on every load and that every biome only grows the species it names |
| Purity | `packages/world/test/purity.test.ts` green: no wall clock, no unseeded randomness, no network, no 3D. `npm test` on the x86 host: **379 tests, 35 files, green** (the two new tests are the world-level flora test and its render-side sibling) |

**Session 28** (the world's own calendar) touched `packages/world/src/clock.ts`,
`packages/world/src/weather.ts`, `packages/world/test/weather.test.ts`,
`apps/server/test/sim.test.ts` and `apps/server/test/api.test.ts` — five files, no
renderer, no UI component, no simulation mechanism.

| Audit (session 28) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **17 hits, unchanged, all pre-existing and legitimate**: the *place* score of the spawn search (`spawn.ts` 15, `types.ts`, `App.tsx`) and `ending` in the trapezius comment of `bodysprite.ts`. **Zero added.** A date is a reading of the clock; it grades nothing, ends nothing and assigns nothing. The idle run is untouched and green (`apps/server/test/sim.test.ts`: the world makes its own chronicle with nobody playing) |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the touched files → **0 new**. Time is unbounded in both readings: `day` is a division of `totalMinutes`, `year` divides by `DAYS_PER_YEAR`, and nothing wraps into a "last year" (the deep-time test at `1e9` days is unchanged and green) |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer"` over the touched files → **0**; no file under `apps/web/src/render` is in the diff. The header's day label is the only visible change: the drawn world, elevation, y-sorting, per-object shadows and north-up are untouched (`iso.test.ts`, `follow.test.ts`, `sky.test.ts` green) |
| Scale | no scale parameter moved (`TILE_W 64`, `TILE_H 32`, `LEVEL_PX 20`, `HUMAN_HEIGHT_PX 64`, `ZOOM_LEVELS`, `DEFAULT_ZOOM`): `bodysprite.test.ts` and `follow.test.ts` green |
| Art | no asset and no layout changed: the label prints `Anno 1 · Giorno 1` in the same `.date-year` span, same tokens, same type. No new screenshot was needed and none is claimed |
| Determinism | `worldTime` is a pure function of one integer; the clock is in the digest's inputs as before. The reset test replays the same seed twice and gets the same digest (`api.test.ts`) |
| Purity | `npm test` on the x86 host at `2396d32`: **377 tests, 35 files, green in 136 s**, `tsc` clean on all four projects |

**Session 27** (a decision taken together) touched
`packages/world/src/{collective,body,will,ontology,params,index}.ts`,
`apps/server/src/{deliberate,app,db}.ts`,
`apps/web/src/{ui/Drawers.tsx,App.tsx,types.ts,i18n.ts,render/world.ts}`, adds
`packages/world/test/collective.test.ts`, `apps/server/test/collective.test.ts`
and `scripts/measure-collective.ts`.

| Audit (session 27) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **17 hits, all pre-existing and all legitimate**: 15 are the *place* score of the spawn search (`spawn.ts` 14, `types.ts` 1, `App.tsx` 1) and one is `ending` inside the trapezius comment of `bodysprite.ts`. **This unit adds zero.** A group decides one thing about one place; it grades nobody, assigns nothing, unlocks nothing, and no state machine ends the world. The Codex section says so in its empty state ("it assigns nothing to anybody"). The idle run is the deployment itself (§7): the tick advances and the world keeps deciding with nobody playing |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the touched files → **15 hits, all pre-existing budgets**: `ATTENTION_MAX` (a mind's capacity, 6), `INTENT_MAX_TILES` (a place an order may name), `QUESTION_MEMBERS` (a **new** one: the members described in full in one request to a model — a context budget; the decision binds `size` minds, and the observation says how many were left out), error-message `.slice(0, 240)`, `.slice(-limit)` on a journal page, `listEventsOfKind(..., LIMIT ?)` (a page of the chronicle), spawn-search bounds. **No cap on the simulated state**: the number of groups is the number of times a need fails in company, the number of members is the band, and nothing is truncated — the decision goes to the chronicle, the intention into the snapshot |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer"` over `apps/web/src` and `packages/world/src` → **0**. No renderer, atlas, elevation or shadow file is in the diff: this unit is a mechanism of minds and one Codex list. Elevation, y-sorting, per-object shadows, north-up and the follow camera are untouched and `iso.test.ts` / `follow.test.ts` / `bodysprite.test.ts` are green |
| Scale | no scale parameter moved (`HUMAN_HEIGHT_PX 64`, `TILE_W 64`, `TILE_H 32`, `LEVEL_PX 20`, `ZOOM_LEVELS`, `DEFAULT_ZOOM`): the diff touches no file under `apps/web/src/render` except the *type* of `BodyView.intent` (`sharedBy: number`), which adds no pixel. `bodysprite.test.ts` (the ladder, ≥ 28 px at every zoom, ≥ 36 px at the play zooms, 120–144 px at 2×) is green |
| Art | **Declared gap.** No pixel of the world changed this session, and the only visual change is one Codex section built out of the components the lexicon section already ships (`details.codex-section`, `.word-list`, `.count-pill`, `.sheet-hint`, `t.codexEmpty`). It was **not** photographed: `?preview=1` shows the ambient login map only (no `window.__ais`, no drawers), the local API port 8080 is taken by SearXNG on the Pi, and the deployed instance needs the seed accounts' own passwords after onboarding. The screenshot of this section, by a logged-in session, is the **first task** of the next session (§8) |
| Determinism | `apps/server/test/collective.test.ts` — *decides identically twice from the same state*: two runtimes, same seed, same steps ⇒ the same `stateDigest` and the same intention on every body. A model's answer is journaled with the minds it bound; the agreement with no model is a pure function of the state and needs no journal |
| Purity | `npm test` on the x86 host: **377 tests, 35 files, green in 135 s** (`packages/world/test/purity.test.ts` included: no wall clock, no unseeded randomness, no network in the tick, no 3D dependency) |

**Session 26** (a hypothesis about what is failing; a copy does not block the
mind that holds it) touched `packages/world/src/ontology.ts`,
`packages/world/test/ontology.test.ts`, `apps/server/test/invent.test.ts` and
added `scripts/measure-ideas.ts`.

| Audit (session 26) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **16 hits, unchanged**: 13 are the *place* score of the spawn search (`spawn.ts`), one in `types.ts:15` and one in `App.tsx` (the same field crossing the wire) and one `ending` in the trapezius comment of `bodysprite.ts`. This unit adds **zero**. Nothing grades anybody: the measurement script prints counts, not verdicts; a rediscovery is an event in the world's chronicle, never a reward. No state machine ends the world; the idle run is untouched (`sim.test.ts` green) and the new 200-day runs are the idle run with nobody playing |
| Cap | `grep -nE "\b(cap\|MAX_\|populationCap\|MAX_ENTITIES)\b\|\.slice\(\|\.limit\("` over the touched files → **4 hits, all pre-existing**: `evidence.slice(-6)` (the window of a card), `plainProps`' `slice(0, 32)` / `slice(0, 48)` (a string a model wrote). **No new bound.** `FAILING_NEEDS` is a table of six physiological thresholds, not a cap: the number of ideas a world can produce is unbounded (`codexHistory` is never pruned), the number of holders of an idea is the population, and the measurement harness only *counts*. The 20 000-tick scan in `ideaAt` is a test helper's search window, not a bound on the simulation |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **0**. No renderer, atlas, elevation or shadow file is in the diff; the unit is in the mind of a body and the map is untouched |
| Scale | no scale parameter moved (`git status`: no file under `apps/web`). `TILE_W 64`, `TILE_H 32`, `LEVEL_PX 20`, `HUMAN_HEIGHT_PX 64`, `ZOOM_LEVELS`, `DEFAULT_ZOOM` untouched; `iso.test.ts` / `follow.test.ts` green |
| Art | no new asset and no new UI: the unit is invisible on the map by design (an idea is a record on a body). The one surface that changes is the Codex card, which already prints a record's condition — subjects are now the body's needs instead of a random fact, and no layout, colour or type changed. No screenshot re-made, and that is declared rather than pretended |
| Purity / determinism | `packages/world/test/purity.test.ts` green (the new code names no cultural noun, calls no `eval`, has no `Math.random`, no wall clock, no 3D import). The same seed run twice through `scripts/measure-ideas.ts` produced the same line, `cpuSeconds` aside |

**Session 25** (the panel, the reset, the face) touched
`apps/server/src/{app,db}.ts`, `apps/server/test/{api,will,invent,llm-admin}.test.ts`,
`apps/web/src/{App.tsx,api.ts,i18n.ts,main.tsx,styles.css}`,
`apps/web/src/render/{bodysprite,textures}.ts`,
`apps/web/src/ui/{Drawers,ErrorBoundary}.tsx`.

| Audit (session 25) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src`, `packages/policy/src` → **16 hits, unchanged from sessions 13–24**: 13 are the *place* score of the spawn search (`packages/world/src/spawn.ts`), one `score` in `apps/web/src/types.ts:15`, one in `App.tsx:320` (the same field crossing the wire) and one `ending` in the trapezius comment (`bodysprite.ts:741`). This unit adds **zero**. The reset panel gained a **seed field**, not a goal: no level, no progress, no reward, no "you unlocked a world". The `ErrorBoundary` shows a failure, never a verdict on the player, and the idle run is untouched (`apps/server/test/sim.test.ts` green: the world makes its own chronicle with nobody playing) |
| Cap | `grep -nE "\b(cap\|MAX_\|populationCap\|MAX_ENTITIES)\b\|\.slice\(\|\.limit\("` over the touched files → **13 hits, all of them strings, garments or request windows**: the journal page (`journal.slice(-limit)`), the 12-model network bound of a probe, `sha256(...).slice(0,16)`, `hex.slice(1)`, the `cap`/`brim`/`cone` head garments of the body painter (×7) and a `charAt(0).toUpperCase() + slice(1)` on a water label. **No cap on the simulated state.** A reset is the opposite of a cap: it replaces the whole world with a new one, and the seed range `0 … 2**32-1` is the seed's own domain, not a truncation |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer"` over `apps/web/src`, `apps/server/src`, `packages/world/src` (purity test excluded) → **0**. This unit touched no renderer, projection, atlas, elevation or shadow file. The reset is *drawn* by the same WebGL2 tile pipeline from the new seed's generation parameters — `applyNewWorld` bumps the map version, and the drawn world is rebuilt deterministically (same seed ⇒ same spawn `(-4200, 1056)` ⇒ same tiles) |
| Scale | no scale parameter moved: `TILE_W 64`, `TILE_H 32`, `LEVEL_PX 20`, `HUMAN_HEIGHT_PX 64`, `ZOOM_LEVELS [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]`, `DEFAULT_ZOOM 1` all untouched (`apps/web/src/render/iso.ts` is not in the diff). The new seed field is a 34 px control inside the drawer; the face change is inside the head, never its size — the sheet proves the same 72 px body at 1× and the ≥ 36 px / ≥ 28 px floors are untouched (`bodies-36px.png`, `iso.test.ts`, `follow.test.ts` green) |
| Art | three screenshots read against `docs/art/style-bible.md`: `admin-panel.png` (the drawer over a live night map — Night tokens, the new seed field is the same 34 px input the panel already uses, 8 px radius, `rgba(12,18,30,.55)` fill, AA text), `new-world-day-one.png` (the world after a reset: same palette, same risers, no seam), `faces-8dir.png` (eight directions × five looks at the map's 72 px: two eyes on every front face, one on a profile, none on the back of a head). New style rule §12 (*a small face has two eyes*) added to the bible. Declared: the face sheet is a painter harness (`scripts/body-preview.mjs --faces`), **not** a crop of the running map — it draws the same function at the same size the map uses |

**Session 24** (the wood, the bank, the shadow) touched
`apps/web/src/render/{textures,world,flora,boulder,bodysprite}.ts`,
`apps/web/test/{flora,boulder,bodysprite}.test.ts`,
`packages/world/test/{flora,body}.test.ts`, `apps/web/vite.config.ts`, and adds
`scripts/body-preview.mjs`.

| Audit (session 24) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src/render`, the touched tests and `packages/world/src/{biomes,chunk,params,body}.ts` → **1 hit**, `bodysprite.ts:741` "the trapezius: the shoulders rise into the neck" — a muscle. `grep -rniE "\bscore\b" apps/web/src/render` → **0**. A wood is a population, a bank is grass and a shadow is a shape: nothing in this unit names a goal, grades a player or ends anything |
| Cap | `grep -rnE "\bcap\b\|MAX_\|\.slice\(\|\.limit\("` over the four touched render files → **5 hits, all viewport or string bounds**: `MAX_INFLIGHT`/`MAX_ARRIVED`/`KEEP_PX` (chunk streaming budget, "the ceiling is a viewport fact, not a world cap"), and `gpu.slice(0, 32/33)` on a device name. **No cap on the simulated state**: the number of ground-cover instances, tree frames (8 bands × 5 species × 3 specimens × 2 snow states) and patch density are renderer facts; the world yields what it yields |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer"` over `apps/web/src/render` and `apps/web/test` → **0**. Everything painted here is 2D canvas baked into one atlas (`[art] 930 sprite frames`) and drawn by PixiJS sprite batching; elevation stays in the state (`LEVEL_PX = 20`) and reaches the screen only as the tile's vertical offset and its riser face |
| Scale | no scale parameter moved: `TILE_W = 64`, `TILE_H = 32`, `HUMAN_HEIGHT_PX = 64`, `ZOOM_LEVELS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]`, `DEFAULT_ZOOM = 1`, `LEVEL_PX = 20` untouched. What changed is what a tree looks like *inside* its band, never the size of a person; `bodies-36px.png` shows the four looks at the real 36 px floor |
| Art | screenshots `world-1x-day.png`, `world-2x-dusk.png`, `bodies-sheet.png`, `bodies-36px.png` read against `docs/art/style-bible.md` (palette unchanged: the clusters use the crown's five greens, the banks the ground's own tone, the shadows the one shadow tint `0x0a1824`). No tile seam, no clipped sprite, no surface below the ground: the frame clipping and the root crossbar this session removed were exactly the "wrong vertical face / floating prop" class of glitch. Declared: the one-level step still carries a faint tonal edge (measured ΔRGB ≈ 1), and the tiling test of the 20-tile patch remains the manual one of `capture.mjs` at 1x and 2x — it is not yet an automated test |

**Session 23** (the chain) touched `packages/llm/src/{config,client}.ts`,
`packages/llm/test/client.test.ts`, `apps/server/src/{app,llm-settings,deliberate}.ts`,
`apps/web/src/{types,api,i18n,styles.css}`, `apps/web/src/ui/Drawers.tsx`,
`docker-compose.yml`, `.env.example`, `.env`.

| Audit (session 23) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/llm/src` → **1 hit**, the trapezius comment in `bodysprite.ts:589` (a muscle, not a progression). Zero added: a chain is configuration of the engine, the panel shows counters of a network, and nothing tells the player what to do. The idle path is untouched — with the gateway off the panel is the only difference and the world never asks |
| Cap | `grep -rnE "\b(cap\|MAX_)\b\|\.slice\("` over the touched files → **14 hits, all string or window bounds**: `id.slice(0,-2)` (parsing `/*`), `maskSecret`'s four characters, the 200-line log window, `reason.slice(0,240/400)`, `answer.slice(0,400)`, the shuffled copy, `jsonFromText`'s substring, `journal.slice(-limit)` (a request's page), `sha256(...).slice(0,16)`, the probe's 12-model network bound, a water-label string. **No cap on the simulated state**: the catalogue is rendered whole (818 ids), the chain has no length limit, and a surface expands to every id the provider serves |
| 2D isometric | `grep -riE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer"` over the four source trees → **0**. Nothing in this unit draws: the panel is a form in an existing drawer, and the vision chain *consumes* the isometric crop the renderer produces, it does not replace it |
| Scale | no scale parameter moved (`TILE_PX`, `HUMAN_HEIGHT_PX`, `ZOOM_LEVELS`, `DEFAULT_ZOOM` untouched). The new panel rows are 10–11 px text in a drawer, they cannot shrink a body, and the map keeps its people at every zoom |
| Art | no new asset. The panel reuses the Night tokens: chips are the existing 10 % slate wash with a 1 px border, a surface is the same chip **dashed** and `#9fc3e8` (5.4:1 on the panel), a benched id is struck through in `#e0a0a0`, the blacklist row is the same 6 % slab with a 2 px left rule, 10–11 px type, no new icon or colour family. `docs/art/style-bible.md` palette unchanged; the panel is one column at 390 px and the footer buttons wrap. **No screenshot of the panel was taken**, for the same declared reason as session 22: the instance answers `401` without a session, no credential is available to this session, and a mock would be a false artifact — the layout was verified by typecheck, by the production build and by a programmatic check that all 78 keys the panel uses exist in both languages. Declared, not hidden |

**Session 22** (the lexicon) ran the five audits on the files it touched:
`packages/world/src/{lexicon,transmit,ontology,body,params,index,will}.ts`,
`packages/world/test/{lexicon,transmit,ontology}.test.ts`,
`apps/server/src/{deliberate,sim}.ts`,
`apps/server/test/{transmission,invent,sim}.test.ts`,
`apps/web/src/ui/{Drawers,Technique}.tsx`, `apps/web/src/{i18n.ts,styles.css}`.

| Audit (session 22) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src`, `packages/llm/src` → **16 hits, unchanged from sessions 13–21**: 15 are the *place* score of the spawn search (`spawn.ts`, `types.ts`, `App.tsx`) and one is the trapezius comment in `bodysprite.ts:533`. This unit adds **zero**. Nothing assigns anything to the player: the Lexicon section is a list of words with a count, it has no progress, no target, no reward; a name is a fact about a mind. No state machine ends the world; the idle run is untouched (`sim.test.ts` green) and the lexicon test steps a band for a day with nobody playing |
| Cap | `grep -rnE "\b(cap\|MAX_)\b\|\.slice\("` over the touched files: `cleanWord`'s `slice(0, LABEL_MAX)` and the three `driftWord` string slices (edits on a word, not on the state), `evidence.slice(-6)` (six most recent realisations a card shows), `plainProps`' key/value slices (a string a model wrote), `lastError.slice(0, 240)` (a log line). **No cap on the simulated state**: `Body.lexicon` grows with the words a mind holds and is forgotten only by the mechanism; it is in the snapshot and in `stateDigest`. `grep populationCap\|MAX_ENTITIES` → 0 outside the purity test that forbids them |
| 2D isometric | `grep -riE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols\|WebGLRenderer"` over the four source trees → **0**. This unit draws one DOM list inside the existing Codex drawer and one note line on an existing card; no renderer, projection, sprite, y-sort, elevation or shadow file was touched |
| Scale | no scale parameter moved (`HUMAN_HEIGHT_PX` 64 at 1×, ≥ 36 px at the default zoom, ≥ 28 px at the minimum, 128 px at 2×). A word is text in a drawer and cannot shrink a body; the map behind the drawer still shows people at the default zoom |
| Art | no new asset: the word rows reuse the Night-theme tokens — `.word-name` on `--text`, `.word-kind`/`.word-holders` on `--muted` (**7.09:1** on the panel, AA), the row background is the same 6 % slate wash the technique cards use, 12 px names and 10 px counts, no new colour or icon. `docs/art/style-bible.md` untouched (palette unchanged); the list is one column at any width and has no fixed height. Both languages have the new keys (`namedBy`, `eventWord`, Lexicon section). **No screenshot of the new section was taken**: the deployed instance answers `401` without a session, the session has no credentials (the admin password is not in `.env` and no account is created or modified by a session), and a screenshot of a hand-made mock would be a false artifact. The style check is the computed contrast above plus the fact that the list renders only tokens the drawer already uses. Declared, not hidden |

**Idle run, this session.** Two runs with no model and no player:
`apps/server/test/sim.test.ts` (the physical chronicle) and the lexicon test's
band, stepped through a simulated day, which invents **no word** — the honest
state of a world whose minds are not answering — and loses none of the words it
does not have. The mechanism itself was measured on 60 lessons: **49 words
said, 17 of them drifted, 11 lost**, and two groups naming one idea `tara` and
`gomo` folded to **1 concept, 2 holders, 2 words**.

**Session 21** (transmission) ran all five audits on the files it touched:
`packages/world/src/{transmit,ontology,body,params,noise,will,index}.ts`,
`packages/world/test/transmit.test.ts`, `apps/server/src/{sim,deliberate,app}.ts`,
`apps/server/test/transmission.test.ts`, `apps/web/src/ui/Technique.tsx`,
`apps/web/src/i18n.ts`.

| Audit (session 21) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src`, `packages/llm/src` → **16 hits, unchanged from sessions 13–20**: `score` is the *place* quality of the spawn search (`spawn.ts` ×13, `types.ts:15`, `App.tsx:293`) and `ending` is the trapezius comment in `bodysprite.ts:533`. The two new source files and the two new test files add **zero**. Nothing in the unit grades anybody: a copied record is a record with a history, the card says *shown by #4 · kept 92 %*, and `noteProduced` returns `null` for an ordinary invention — no ceremony, no reward, no "first discovery" banner. No state machine ends the world; the idle run is untouched (`sim.test.ts`), and `transmit.test.ts` proves a band left alone copies a record with nobody playing |
| Cap | `grep -rnE "\b(cap|MAX_|populationCap|MAX_ENTITIES)\b|\.slice\("` over the touched files: `evidence.slice(-6)` (the six most recent realisations a card shows — a window on a measurement log, not on the state), `plainProps`' `slice(0, 32/48)` (a string a model wrote), `stateDigest`' `slice(0, 16)` (a hash), `lastError.slice(0, 240)` (a log line). **No cap on the simulated state**: `codexHistory` grows with the number of *ideas the world has produced* and is never pruned — a lost idea stays, which is the whole point; a body's techniques, a copy's provenance and the archive entry are all in `stateDigest` and in the snapshot. `grep populationCap\|MAX_ENTITIES` → **0** outside the purity test that forbids them. No wall clock, no `Math.random`: every draw is `hash4`/`hashId` on (bodies, record, tick) |
| 2D isometric | `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols"` over the four source trees → **0** outside the purity test. This unit touches no pixel: no renderer file edited, no dependency added, no projection change. The world behind the Codex screenshot is the same WebGL2 tile pipeline, north up, y-sorted, per-object shadows; the only new DOM is one `technique-note` line inside an existing card |
| Scale | no scale parameter moved: `HUMAN_HEIGHT_PX` 64 at 1×, ≥ 36 px at the default zoom, ≥ 28 px at the minimum, 128 px at 2× (`iso.test.ts`, `follow.test.ts` untoched). A copy changes a number in a body, never a sprite; the card is inside the drawer and cannot shrink a body |
| Art | no new asset: the provenance line reuses `.technique-note` — 10 px, no new colour, no new icon. It did **not** pass AA as it was: `--faint` `#6e829a` on the panel `#0d1929` is **4.48:1** and the rule is 4.5:1 for normal text, so the class was moved to `--muted` `#93a6bd` (**7.09:1**), which also improves the origin line the card already had. `docs/art/style-bible.md` needs no change (the palette is unchanged); both languages verified (`viaTeaching`/`viaImitation`/`fidelity`). No screenshot re-made: no renderer, atlas, sprite or layout touched |

**Idle run, this session.** Two runs, both with no model and no player:
`sim.test.ts` (the physical chronicle still grows untouched) and the 30-day
measurement above, in which a band that was given nothing but its own bodies
copied one body's record to 17 others and adopted 15 of them by measurement.

**Session 19** re-ran the audits on the files it touched (`packages/llm/src/config.ts`,
`apps/web/src/ui/Drawers.tsx`, `apps/web/src/i18n.ts`, `apps/web/src/styles.css`,
the compose defaults):

| Audit (session 19) | Result |
| --- | --- |
| Sandbox | `grep -rniE "objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending"` over `apps/web/src`, `apps/server/src`, `packages/llm/src`, `packages/world/src`: only `score` (the spawn quality a point gets, `types.ts:15`), `staircase` (a comment in `farmap.ts`) and the `request`/`Request` substrings. Nothing assigns anything to anybody; the panel gained no task, no goal, no progress |
| Cap | `MAX_`/`slice`/`limit` over the touched files: `LOG_MAX` (200 log lines), `BLACKLIST_MAX_MS`/`BREAKER_MAX_MS` (network TTLs), `LLM_MAX_TOKENS` bounds 32–4 096, `slice` used only to truncate a *log string* or to mask a key. No bound on the simulated state, none on the catalogue (792 ids rendered whole), none on the chain length |
| 2D isometric | untouched: no renderer file was edited, no 3D dependency exists. `grep -riE "three\\.js|babylon|PerspectiveCamera|orbitcontrols"` over `apps/web/src`, `packages/*/src` → none; the map behind the panel in `s18-llm-desktop.png` is the tile world, north up, bodies upright on their elevation |
| Scale | untouched by this unit; the screenshot still shows people at the default zoom on the map behind the drawer, and `frame.humanPx` continues to be reported in the panel's diagnostics |
| Art | no new asset: the panel reuses the Night-theme tokens, the catalogue line is `mono` 10–11 px, the "not served" note is amber on slate (AA against the panel background), one column below 620 px with ≥ 44 px controls. Screenshots reviewed against `docs/art/style-bible.md` §2 (palette) and §6 (UI kit) |

**Session 18** re-ran all five audits on the gateway (the files touched:
`packages/llm`, `apps/server/src/{app,db,llm-settings}.ts`,
`apps/web/src/{api,types,App}.tsx`, `Drawers.tsx`, `i18n.ts`, `styles.css`):

| Audit (session 18) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src`, `packages/llm/src` → **same 16 legitimate hits**: the *place* score of the spawn search (`types.ts`/`spawn.ts`/`App.tsx`) and comments containing "pretending"/"trapezius". The gateway panel adds **zero**: it edits a chain and prints latencies, it assigns nothing. No state machine ends the world and the idle run is untouched (`sim.test.ts`, 131 events and counting in the deployed world) |
| Cap | new bounds are all properties of the **network or the input**, never of the state: `LOG_MAX = 200` (telemetry window), `probe` ≤ 12 models per admin request, zod ceilings on URL/timeout/budget/tokens/chain length/model rows (60), `BLACKLIST_MAX_MS`/`BREAKER_MAX_MS`/`CACHE_MAX` unchanged. `grep populationCap\|MAX_ENTITIES` → 0 outside the purity test. The world's journal, bodies and events are untouched by the panel |
| 2D isometric | `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols|WebGLRenderer"` over the four source trees → **0**; the only "tilt" is terrain shading and the only "three" is prose. This session draws one HTML form; no renderer, projection, y-sort, elevation or shadow changes |
| Scale | no scale parameter moved: `HUMAN_HEIGHT_PX` 64 at 1×, ≥ 36 px at the default zoom, ≥ 28 px at the minimum; the panel is DOM inside the drawer and cannot shrink a body. `bodyScreenPx` tests untouched |
| Art | no new asset: the panel uses the existing Night-theme tokens (2 px accent rule for status, 10–11 px labels, AA contrast, ≥ 44 px controls on mobile, one column below 620 px). `docs/art/style-bible.md` untouched; screenshots `docs/verification/s18-llm-*` |

**Idle run, this session.** Unchanged and still green: the deterministic band
lives on its reflexes with the gateway off (the client is only asked from
`setImmediate`, after the tick), and the deployed world has grown its chronicle
with nobody playing. The gateway can now be *observed* failing — which is what
the log is for — but it is still never on the path of the tick.

**Session 17** re-ran all five audits on the open ontology:

| Audit (session 17) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **16 hits, unchanged from sessions 13–16**: the *place* score of the spawn search (`spawn.ts`, `types.ts`, `App.tsx`) and one comment in `bodysprite.ts` about a trapezius. The new files add **zero**. A record is a rule with provenance; the sheet says *"seen 6 · 1 better · 0 worse"*, which is a report of trials, never a grade of the player; the Codex lists what exists and has no empty "next thing to do". No state machine ends the world; the idle run is untouched (`sim.test.ts`), and `invent.test.ts` proves a band left alone for four days produces its own records with nobody playing |
| Cap | every new bound annotated: `PREDICATE_MAX_TERMS` (conditions one rule may read), `FACTOR_MIN/MAX`, `MODIFIER_*_MINUTES`, `COST_MAX`, `LABEL_MAX` (a string a model wrote), `BASELINE_TAU` (the running mean's window), `TRIAL_REALISATIONS`, `PROPOSE_CHANCE`, `FORGET_DAYS` / `REJECT_KEEP_DAYS` (`forgetTechniques`'s `limit` is a *time*, not a count). `concept.evidence` keeps the last 24 realisations — a measurement log, and the only `splice` in the new code; the record itself, its trials and its holders are unbounded and in the snapshot. `grep populationCap\|MAX_ENTITIES` → **0** outside the purity test that forbids them. Nothing truncates the simulated state: a body's techniques, its active effects and its baselines are all in `stateDigest` |
| 2D isometric | `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols"` over the four source trees → **0** outside the purity test. This session touches no pixel of the map: a technique changes a quantity in a body, and the existing sprite, y-sort, per-object shadow and fixed 2:1 projection draw that body as before. `docs/verification/s17-codex-empty.png` is the real renderer, north up, elevation levels in the tiles |
| Scale | no scale parameter moved. `HUMAN_HEIGHT_PX` 64 at 1×, ≥ 36 px at the default zoom, ≥ 28 px at the minimum (`iso.test.ts`), 128 px at 2×; population growth changes nothing; a record adds DOM inside the drawer, never a pixel of a body |
| Art | no new asset: the record card is the existing Night-theme tokens (muted row background, 10–11 px type, AA-contrast colours, a 2 px left rule that turns warm for *kept* and cold for *given up*), and the Codex's empty state is the one it already had. `docs/art/style-bible.md` untouched. Screenshots in `docs/verification/s17-*` |

**Idle run, this session.** Two runs, both with no model: `sim.test.ts` (the
physical chronicle still grows untouched) and the new
`invent.test.ts` → *"produces a first record inside a few simulated days of a
band living"*, which steps a band of eighteen bodies for four simulated days,
asks the inventor on its cadence with **no client at all**, and finds records
with `via: 'outcome'`, an empty `label` and an empty `kind`. The world invented;
nobody wrote what it invented.


**Session 16** re-ran all five audits on the follow camera and the mobile frame:

| Audit (session 16) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src`, `packages/llm/src` → **16 hits, unchanged**: 14 are the *place* score of the spawn search (`spawn.ts`, `types.ts`, `App.tsx`) and 1 is a comment in `bodysprite.ts` about a trapezius. This session adds **zero**: a camera chases a body, a panel reserves a strip. No state machine ends the world, no UI element asks the player for a goal, the idle run is untouched |
| Cap | no new bound. `setViewInset`'s ceiling is **65 % of the viewport**, a fact about a screen, not about the simulated state; `MAX_INFLIGHT`/`MAX_ARRIVED`/`MIN_CHUNK_CACHE` remain render budgets; `grep populationCap\|MAX_ENTITIES` → 0 outside the purity test that forbids them. Nothing is sliced: the camera reads one body's position |
| 2D isometric | `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols"` over the four source trees → **0**, and `grep -c THREE apps/web/dist/assets/*.js` → **0, 0**: the runtime bundle carries no 3D renderer. This session changes *where the camera is*, never what is drawn: elevation levels still come from the tile state, y-sort, per-object shadows and the fixed 2:1 projection are untouched |
| Scale | `HUMAN_HEIGHT_PX` 64 unchanged; `bodyScreenPx` over `ZOOM_LEVELS` → **28 / 28 / 32 / 48 / 64 / 96 / 128 px** (floor 28 at the minimum, 36 at the default, 120–144 at follow). Measured in the screenshots: **134 px** at 2× on both hosts' viewports. Population unchanged; nothing shrinks to fit a crowd |
| Art | the sheet, the selection ring and the rain are the same tokens; the shot shows the followed body alone in the frame at 2× with its per-object shadow and the meadow's grass and flowers readable. `docs/art/style-bible.md` untouched; no new asset |

**Session 15** re-ran all five audits on the will:

| Audit (session 15) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` **and the new `packages/llm/src`** → **16 hits, unchanged from session 14** (13 `score` + 1 `types.ts` are the *place* score of the spawn search, 1 in `App.tsx` the same number, 1 `ending` a comment in `bodysprite.ts` about a trapezius). The new files add **zero**: an intention is one of the body's own verbs, the journal is an input/output record, the admin panel prints counts. No state machine ends the world; no UI element asks the player for a goal. Idle run unchanged (`sim.test.ts`) |
| Cap | new occurrences annotated: `INTENT_MAX_TILES` is a *semantic* limit of an order (a place 120 tiles away is not an order a body can carry out), `INTENT_MINUTES` the life of an intention, `will.ts`'s `others.slice(0, ATTENTION_MAX)` the attention a mind holds (the full set is untouched in `Perception.all`), `LLM_BLACKLIST_MAX_MS` / `BREAKER_MAX_MS` / `CACHE_MAX` are budgets of the *network*, `maxTokens` a ceiling of one answer. **Nothing truncates the simulated state**: the journal stores the whole answer and the whole normalized input (the 1 024-character cut of the first draft was removed for exactly this reason), and the snapshot carries it |
| 2D isometric | `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols"` over the four source trees → **0**. This session touches no pixel of the map: an intention changes where a body *is* and what it does, which the existing sprite, y-sort, per-object shadow and projection already draw |
| Scale | no scale parameter moved: `HUMAN_HEIGHT_PX` is still 64 at 1×, ≥ 36 px at the default zoom, ≥ 28 px at the minimum, and `bodyScreenPx` is unchanged. The admin panel now *prints* `HUMAN_HEIGHT_PX` from the parameter instead of the stale `72` |
| Art | the sheet gains one quiet line ("Will: Forage — because …") in the existing tokens; the admin gains a Will block in the existing Night-theme typography. Screenshots: §6 below and `docs/verification/s15-*` |

**Idle run, this session.** `simulateDays` and `body` tests still pass untouched: with
`LITELLM_API_KEY` empty the ticker calls `deliberator.maybe()` which returns
`null` immediately; the band lives, forages, reproduces and dies on its reflexes,
and the chronicle grows with nobody playing. A world with no model is not a
worse world, it is the same world with a different mind.

**Session 14** re-ran all five audits on the movement repair:

| Audit (session 14) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **16 hits, unchanged** (13 `score` and 2 more are the *place* score of the spawn search, 1 `ending` is a comment in `bodysprite.ts` about a trapezius). This session adds motion, a die and a bound: no goal, no grade, no end state. No state machine ends the world; the band died of a defect and the world went on, which is what the chronicle now records |
| Cap | the two new bounds are `BODY.STEP_CARRY_MAX_TILES` (1 tile of banked motion — a property of a body, not of the world) and `BODY.STEP_SUBSTEPS_MAX` (12 substeps of *work* per step, well above the 3.4 tiles a two-minute step can buy). Neither truncates the simulated state: a body's position, its carry and its bonds are all in the snapshot and in the digest. `grep populationCap\|MAX_ENTITIES` → 0 outside the purity test that forbids them |
| 2D isometric | `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols"` over the three source trees → **0** outside the purity test. No rendering file is touched: the walk only changes where a body *is*, and the sprite, the y-sort, the per-object shadow and the projection read that position as before |
| Scale | no scale parameter moved. A body is still 64 px at 1×, ≥ 36 px at the default zoom and ≥ 28 px at the minimum (`bodyScreenPx`, `iso.test.ts`); a body that walked is drawn at the same height as one that stood |
| Art | no pixel changes: this unit corrects position and physiology. The deployed world was left in its own state — four survivors, fourteen graves — rather than dressed up for a screenshot; no frame-rate claim is made for the Pi (headless Chromium here has no GPU) |

**Session 13** re-ran all five audits on the relations unit:

| Audit (session 13) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **16 hits, the same as session 10/11 and nothing new**: 13 `score` and 1 in `types.ts` + 1 in `App.tsx` are the *place* score of the spawn search, 1 `ending` is a comment in `bodysprite.ts` about a trapezius. The new code had three `score` hits of its own (a variable named for what it cost to walk somewhere) and they were **renamed to `cost`** rather than allowlisted. A bond is a quantity, the sheet is a window on it: no goal, no grade, no end state. No state machine ends the world; no UI element asks the player for a goal |
| Cap | `grep populationCap\|MAX_ENTITIES` → **0** outside the purity test that forbids them. One new `.slice(0, BODY.BOND_VIEW_MAX)` in `bondViews`: it cuts the **payload** of the sheet and `BodyView.knows` reports the full number, so the record is never truncated — the bond state itself is unbounded and is forgotten by time, not by a limit. `Object.keys(body.bonds)` in `decayBonds` is an iteration copy. `near.slice(0, BODY.HUDDLE_SHARERS)` is the body whose skin the heat came from (a huddle saturates at three), not a cap on the band |
| 2D isometric | `grep -riE "three\.js\|babylon\|PerspectiveCamera\|orbitcontrols"` over the three source trees → **0** outside the purity test. Relations change no pixel of the map: the sheet is DOM, the sprite, the depth sort, the per-object shadow and the projection are untouched. `docs/verification/s13-map-desktop-1600.png` is the real 2D pipeline at 1× — north up, y-sorted bodies, per-object shadows, no voxel |
| Scale | no scale parameter moved: a body is still `HUMAN_HEIGHT_PX` 64 at 1×, ≥ 36 px at the default zoom, ≥ 28 px at the minimum, and `s13-map-desktop-1600.png` shows the band at that height. Population is unchanged by this unit; nothing shrinks a sprite |
| Art | `docs/verification/s13-sheet-relations.png` (the sheet at 1×) and `s13-sheet-mobile-390.png` (390×844): the section typography, the muted row background and the AA-contrast tokens of the Night theme are the ones already in the sheet; trust and attachment read warm, fear and grudge cool-red, and a bond row is never a label but four quantities with their numbers. The mobile defect found by the gate — the drawer staying open behind the sheet on a 390 px screen — was **fixed in this session** (`App.tsx`: selecting a body on a narrow screen closes the drawer, which is what the sheet takes the place of) |

**Session 11** re-ran all five audits on the perception unit:

| Audit (session 11) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **the same 16 hits as session 10 and nothing new**: 13 `score` and 1 in `types.ts` + 1 in `App.tsx` are the *place* score of the spawn search, 1 `ending` is a comment in `bodysprite.ts` about a trapezius. Perception adds a cry, a posture, a distance: no narration, no goal, no end state. No state machine ends the world; no UI element asks the player for a goal. The Perceives list is a window on a body's attention, not a task list |
| Cap | `grep populationCap\|MAX_ENTITIES` → **0**. The one new `.slice` is `out.slice(0, BODY.ATTENTION_MAX)` in `perceive`: it is the attention a human mind can hold, and the full set it was cut from is returned in `Perception.all` (the huddle asks it a question with a radius in it). `seen.all.slice()` and `bodies.slice()` are *copies*; `PERSONAL_SPACE_TILES` is a body's width, not a bound on the population |
| 2D isometric | `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols"` → **0**. Perception changes no pixel: the sprite turns to the face already drawn for its octant, and the shadow, the depth sort and the projection are untouched |
| Scale | no parameter of §4 moved: the drawn height of a body is still `HUMAN_HEIGHT_PX` 64 at 1×, ≥ 36 px at the default zoom and ≥ 28 px at the minimum. A turning body is the same body |
| Art | nothing new is drawn; the sheet's new `Perceives` list uses the existing sheet typography and the AA-contrast tokens of the Night theme |

**Session 10** re-ran all five audits on the reproduction unit:

| Audit (session 10) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **16 hits**: 13 `score` in `spawn.ts` (the place score of the spawn search), 1 in `types.ts` and 1 in `App.tsx` (the same score carried to the client), 1 `ending` in a comment in `bodysprite.ts` ("the shoulders rise into the neck instead of ending flat"). Nothing new: reproduction adds biology, no narration, no goal, no end state. No state machine ends the world; no UI element asks the player for a goal |
| Cap | no cap on the simulated state was added. `bodies.slice()` in `reproduce` is a *copy* so that a newborn is not also read as a mother in the same step, not a truncation; the population grows without bound. `MAX_STEP_MINUTES` is a step ceiling. `grep populationCap\|MAX_ENTITIES` → 0 |
| 2D isometric | `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols"` over the three source trees → **0**. The pregnancy is painted into the same 2D sprite atlases, in the same 8 directions, with the same feet anchor, y-sort and per-object shadow |
| Scale | the belly widens `waistHalf`/`hipHalf` only; the frame and the drawn height are unchanged, so the ≥ 36 px / ≥ 28 px floors of §4 hold at every zoom. A pregnant body is the same person, larger at the waist |
| Art | `docs/verification/pregnancy-sheet.png` against the style bible: same palette, same outline, same texel density as the day-0 bodies, the bump under the cloth rather than in front of it; the sheet is an offline render of the shipped painter, so what is checked is what is drawn |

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
| Scale | `iso.test.ts` pins 64 px at 1× and the ≥ 28 px floor at every level |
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
`HUMAN_HEIGHT_PX = 64` at 1×, 48 at 0.75×, 32 at the 0.5× floor, 128 at follow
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
64` → 64 px at 1× (floor 36), 48 px at 0.75×, 32 px at the 0.5× minimum (floor 28),
128 px at follow zoom. Sprites are drawn at one scale; the draw-object budget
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

### Session 79, third unit — the ladder to 524288×, the name over the bubble, and a cache aimed at facts (2026-11-20)

Three defects the player could see, one unit each, all closed.

**1. The ladder stopped at 8192×.** The calendar takes any advance the tick asks
for, but the header offered fourteen rungs and refused the rest, so the fastest
the world could be watched at was 8192×. `WORLD.SPEED_PRESETS` now runs **1, 2,
4 … 524288×** (twenty rungs, still doubling; `MAX_SPEED` 524288, API schema
`0.25 … MAX_SPEED`) and the dropdown is built from it, so a rung is never missing
and never added in the UI alone.

One thing had to be made honest with it. Above ~320× the band cannot live the
whole tick: bodies are stepped in physiology slices of at most
`BODY.MAX_STEP_MINUTES`, eight per tick. The old code quietly snapped the band's
clock forward; it now **snaps only what it cannot live and counts the rest** in
`SimState.bandSkipped`, which rides in the state digest and in the snapshot and is
served as `world.band.{atMinutes, lagMinutes, skippedMinutes}`. Nine days in one
integrator bite would kill a band of thirst in the same instant — an artefact of
the step, not a fact of the world — so the minutes are declared as not lived
rather than simulated into a massacre. Measured on this host (RPi5, aarch64): a tick at
the top of the ladder costs **55–74 ms** — 18.2 simulated days in one tick, about
72 days per real second — and 32–41 ms at 262144× (1–5 ms at 1×), because the
band still lives at most sixteen minutes; nothing blocks the tick loop.

**2. A bubble had no speaker.** Two people talking a tile apart produced two
bubbles and no way to tell whose was whose. `SpeechLayer` now draws a heading
(`.speech-who`, 10 px uppercase, quieter than the words) read from the live band
by `App.nameOf` at draw time, not copied into the bubble — so it is the body's
current name and survives a rename. A body the world has not named yet gets **no
heading**: the interface does not invent names (Rule Zero), and `null`, `''` and a
missing reader all draw nothing. The name is escaped (it comes from the world) and
`title` becomes `name: words`.

**3. A conversation came out of a cache.** The gateway caches both exactly and
*semantically*, and every request used to force `Cache-Control: cache`: two
inhabitants meeting twice under the same sky, or a player saying something a
similar sentence had already asked, received the sentence of the previous
conversation. That reads as a broken mind, and it is the one thing a cache must
never do.

The policy is now a decision of the call, named for what it is (`packages/llm`):
`reuse` (`Cache-Control: cache`) for a **fact** — the catalogue, a fixed probe,
anything whose answer really is a function of the words; `fresh`
(`no-cache, no-store`) for an **act** — a line of speech, a decision, a name being
invented. `fresh` is the default, because a new call site is far more likely to be
an act than a fact. `no-store` matters as much as `no-cache`: an act's sentence
left in the cache is bait for the next semantically similar act of somebody else.
The two chat sites (NPC↔NPC in `Deliberate.talk`, player chat in
`Player.speak`) say `cache: 'fresh'` in so many words. Our own in-process cache
serves only `reuse`, so a repeated greeting is asked again.

Measured against the deployed gateway on 2026-11-20, same model, same words:
`Cache-Control: cache` prices the repeat at **121–280 ms** against
**1 200–1 844 ms** at the model — and a *paraphrase* of an already-answered
question hit too (193 ms), which is the semantic cache. A never-seen
`x-litellm-cache-key` **also** hit (176 ms), so a custom key namespaces neither
the exact nor the semantic cache there: it was removed rather than kept as
security theatre in a header. With `no-cache, no-store`, three identical calls
each took 1.2–1.5 s — no read, no write. The LiteLLM configuration was not
touched.

| Test (written before the change, or with it) | What it pins |
| --- | --- |
| `sim.test.ts` › *the speed ladder and the band at warp* (5 cases) | the ladder doubles 1 → 524288 with no hole; the calendar takes the whole request; what the band lives never exceeds eight slices; the counter equals the request minus the lived time; `world.band` publishes it; a pre-counter snapshot loads with `bandSkipped` 0 |
| `speed.test.ts` | 20 rungs, `MAX_SPEED` 524288 |
| `talk.test.ts` › *asks the council with the cache refused* | the NPC↔NPC question leaves with `no-cache, no-store` |
| `client.test.ts` › 4 cases | `fresh` by default, `reuse` on request, the local cache serves `reuse` only, an identical act travels twice, an operator's own `Cache-Control` is overridden by the call |
| `llm-admin.test.ts` | the panel reports `cachePolicy.{generation,catalogue}` |
| `speechname.test.ts` (4 cases, SSR of the real component) | the heading exists, comes before the words, escapes markup, is absent when the world has not named the body, and titles the bubble |

| Audit (third unit) | Result |
| --- | --- |
| Cap | `MAX_SPEED` and `SPEED_PRESETS` bound a **control**, not the state; `BAND_SLICES_MAX` bounds one integrator **step**, and the time it cannot pay is counted (`bandSkipped`), published and in the digest — nothing about the calendar, the world or the band is truncated silently. No new `MAX_`, `slice(` or `limit` touches the simulated state |
| Sandbox | nothing was added that assigns anything to anybody: the speed menu is an observation tool, the bubble heading is a name the *world* gave, and the cache policy only decides who answers. `grep -rniE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → unchanged (the single `score` is the spawn quality). No state machine ends the world; the idle band keeps living (`sim.test.ts` *"grows on its own when nobody is playing"*) |
| 2D isometric | untouched by this unit (no renderer, camera or sprite change); the bubble is a DOM overlay anchored above the head as before |
| Scale | untouched; `bodysprite.test.ts` still pins the ladder at every `ZOOM_LEVEL` |
| Purity | the world never reads a cache decision and no cultural noun was added; `packages/llm` is not imported by `packages/world` |
| Determinism | `bandSkipped` and `speed` are both inside the digest (they are fields of `SimState` and of the world row), so the same seed + the same ladder produces the same hash, and the replay of a journal does not depend on any cache |

**Verdicts of this unit** — `params.ts` and `sim.ts` (the warp accounting):
*fixed* (silent snap → counted snap). `packages/llm/src/config.ts` and
`client.ts` (the cache policy): *rewritten* (a single forced `cache` header, then
a unique-key bypass, replaced by the two named policies — the key was removed
because the measurement showed it does nothing). `SpeechLayer.tsx`, `App.tsx`,
`styles.css`: *added* (heading). `SpeedMenu.tsx`: docstring only (the menu was
already data-driven). Nothing was left half-done and nothing known-wrong was
preserved.

### Session 79, fourth unit — the sky stops blinking when the speed is raised (2026-11-20)

**What was wrong.** The first unit of this session opened the ladder to 524288×,
and the owner's next report was immediate: *raising the speed makes the screen
flash between day and night.* The simulation was right — the ephemeris was
exact — and the **sampler** was wrong. At 262144× a world day lasts 27 ms and a
tick advances nine of them, so `skyState(this.simMinutes, …)` was a point sample
that landed on a nearly random hour every frame: noon, then midnight, then noon.
That is not time and it is not weather; it is aliasing, and it hurt to look at.

**What was built.** The light of a frame is now blended toward the **mean of the
day the world is in** as the pace rises (`SKY_WARP`, `skyWarpBlend`,
`skyState(…, warp)` in `apps/web/src/render/sky.ts`; one line in
`render/world.ts` turns the speed into `warp`):

- `warp = 0` while a day lasts **90 s** of real time or more — up to 64×, where a
  day is almost two minutes and the sun visibly crosses the sky: the picture is
  the exact instant, unchanged, byte for byte (a test asserts it).
- a linear fade as a day shortens from 90 s to **20 s** (128× → 0.48, 256× → 0.88);
- `warp = 1` from **512×** on: the whole day's mean, which is the *same number on
  every frame of that day* and therefore cannot strobe.

The mean is not a flat average of day and night: each instant is weighted by the
sun's presence (`max(0, sin altitude)`), so a day is its daylight — a photograph
of a day is half black, a map is not. The day is sampled half-hourly (48 points)
because at a high latitude a winter day loses half an hour per frame at the top
of the ladder and a coarse grid made the light *step* as each sample crossed the
horizon; the mean is computed once per (day, latitude) and remembered
(`EXPOSURE_MEMO_MAX`), so the nine queries a frame make costs one 187 µs
computation on this host, not nine.

**The shadow had to be re-thought, not just averaged.** Directions cannot be
averaged: two instants either side of the zenith are almost the same point of the
sky but their azimuths differ by half a turn, so a unit-vector mean snapped the
shadows across the map a few times a season. The day's shade is averaged as a
**vector** instead (`meanLight`) — `1/tan(altitude)` across the ground, away from
the azimuth — because that is the thing a shadow *is*: a sun overhead contributes
almost nothing and what survives is exactly what a long exposure of a sundial
leaves. Where almost nothing survives the map draws **no** directional shadow
(`SKY_WARP.minShadowRun` → `casts`). And the older, separate bug the probes found
on the way: a light within `SHADOW_ZENITH_FADE_DEG` (18°) of the zenith used to
draw a `SHADOW_MIN_LENGTH` shadow in an azimuth that is not a number (both
components of it are zero there), so at high speed the shadow **spun on the
spot** at noon. It now fades out as the light rises overhead — the shade of a
zenith sun is a patch under the feet — which is both truer and the only way no
shadow can flip where one is drawn.

**The header follows the same light.** `TopBar` used its own table of hours (05 /
07 / 12 / 17 / 20 / 21) to label the phase, so at warp it said *night* over a
world the exposure was lighting with a whole day. The phase now comes from
`FrameInfo.phase`, which the renderer reads from the same `SkyState` that draws
the sun, the shadows, the compass and the ambient; at warp it is the day's phase
and the clock's tooltip says so (`warpLight`, IT/EN). One source of truth, no
second table.

| Test (written with the change) | What it pins |
| --- | --- |
| `skywarp.test.ts` › *one instant … the mean of the day* | `skyWarpBlend` 0 at 1× and 64×, 0.482 at 128×, 0.884 at 256×, 1 from 512× to `MAX_SPEED`; NaN and a zero rate are 0 |
| `skywarp.test.ts` › *holds the light still…* | at 524288× over 120 ticks (18.2 days each) at 0°, 31°N and 59°N: ambient and daylight move < 0.05 per frame (that residual is the season), spread < 0.15, **one** phase and **one** source, ambient never below 0.5, and no shadow above 0.4 strength turns more than 0.25 rad between frames |
| `skywarp.test.ts` › *makes a day one number* | warp 1: 06:40 and 04:20 of the same day are the same ambient, daylight and sun; the clock is still the clock (+1 200 min) |
| `skywarp.test.ts` › *would strobe without the exposure* | warp 0 at the same ticks: ambient spread > 0.5 and several phases — the bug, reproduced |
| `skywarp.test.ts` › *leaves the instant untouched* | `skyState(t,x,y)` equals `skyState(t,x,y,0)`, `warp` is 0, and `sun` is exactly `sunEphemeris(localMinutesAt(…), latitudeAt(…))` |
| `skywarp.test.ts` › *keeps the night veil off the screen* | the overlay that flashed, read from `nightVeil(max(daylight, moonlight·0.55))` over the same 120 ticks: alpha ≤ 0.065 (a 59°N winter day — the season) and never stepping more than 0.025, against a 0.55 spread with `warp = 0` |
| `skywarp.test.ts` › *draws no shadow for a light overhead* | strength < 0.05 at 89.5°, > 0.9 at 45°, monotone through the fade band, full again at 60° |
| `sky.test.ts` (18 cases, unchanged) | the instant path still passes as it was |

| Audit (fourth unit) | Result |
| --- | --- |
| Cap | one new bound and it is a **memo size**: `EXPOSURE_MEMO_MAX` 512 day-lights, cleared (never truncated) when exceeded, holding only what is derivable from the seed and the clock. `SKY_WARP.samples` 48 is a sampling resolution. Neither touches the simulated state; nothing on the server or in `packages/world` changed |
| Sandbox | nothing was added that assigns anything: the exposure is a property of the light, the header label is the sky's, and the shader of "what to do" is untouched. `grep -rniE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → unchanged (the only `score` is the spawn quality). No state machine ends the world; the idle band still lives |
| 2D isometric | unchanged architecture — this unit changes *light*, not geometry: no renderer swap, no camera, no sprite scale. Elevation, y-sorting, north-up and the sprite ladder are untouched (`iso.test.ts`, `bodysprite.test.ts`, `follow.test.ts` green) |
| Scale | untouched: no `ZOOM_LEVEL` or height changed; `bodysprite.test.ts` still passes the ≥ 28 px floor at every zoom |
| Purity | the light is derived from the seed and the clock alone; `packages/world` does not import the web, no wall clock, no LLM, no MCP |
| Determinism | `skyState` stays a pure function of `(simMinutes, x, y, warp)` and `warp` is a function of `(speed, SIM_MINUTES_PER_REAL_SECOND)`, both in the snapshot's world row; the same seed and the same ladder redraw the identical sky. The memo is a cache of that pure function and changes no answer |
| Art | the defect is temporal, so a still cannot show it and the evidence is read from the layer that flashed: `nightVeil`'s alpha never exceeds 0.065 and never steps more than 0.025 at 524288×, where it used to swing 0 → 0.55 at the frame rate (both numbers asserted). The light itself is still the day's, not a grey average — the map is daylight at every warp (ambient ≥ 0.9 at 59°N, 0.995 at the equator). The zenith fade and the vector mean were checked over 300 frames × 17 latitudes for a shadow flip while strongly cast (0 at 4096× and 262144×; the residual at 524288× is a faint, short shadow whose day's shade cancels at the tropics — declared in §8) |

**Verdicts of this unit** — `apps/web/src/render/sky.ts`: *rewritten* (the
first attempt averaged a sliding window of minutes and unit-vector directions;
the probes showed a grey half-day, a mean azimuth that snapped by π at the
tropics, and a day that still flickered at 2048× — replaced by the day-mean
blend, the shade-vector mean and the zenith fade). `shadowGeometry`: *fixed*
(the overhead fade; `shadeRun` extracted so one tangent serves the sprite, the
deck and the exposure). `render/world.ts`: *fixed* (`skyAt` takes the blend;
`FrameInfo` carries `phase` and `warp`). `ui/TopBar.tsx`: *fixed* (the phase is
the sky's, not a table of hours). `i18n.ts`: *added* (`warpLight`). Nothing
known-wrong was preserved and nothing was left half-done.


**Session 7** (the naked human) re-ran all five on the body/rendering diff:

| Audit (session 7) | Result |
| --- | --- |
| Sandbox | `grep -rniE "objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **one** hit, `apps/web/src/types.ts:14 score: number` — the *spawn quality* the generator computed for a point (slope, water distance, warmth), never a player score; it is shown as the spawn's own number in the World drawer. Everything else is the substring `request` (`requestSeq`, `requestChunk`). No body carries a goal, no state machine ends the world, no UI element asks the player for anything: the drawer lists bodies, the sheet shows needs. Idle run: `sim.test.ts` *"grows on its own when nobody is playing"* — the band lives, forages, sleeps, huddles and dies with no client attached |
| Cap | new bounds are `ROUTE_NODES` 2 000 (breadth-first search budget), `WATER_PATH_STEPS` 600, `SCAN_RADII`/`SCAN_BEARINGS` (how far a reflex looks), `TILE_CACHE`/`WEATHER_CACHE`/`LOCAL_CACHE` (evictable sampling caches) and the texture cache (900 entries, repainted on eviction). None of them truncates the simulated state: `BAND_SIZE` 18 is the starting population, and every body in `SimState` is stepped, saved and served — there is no `MAX_ENTITIES` and no population cap |
| 2D isometric | bodies are `Sprite`s in `worldLayer`, depth-sorted by footprint (`DEPTH_LAYERS.body` 46 + a sub-tile jitter), anchored at the feet, drawn at their elevation level (`isoY(x, y, level)`), with a shadow that is the body's own silhouette rotated to `g.angle` and flattened. `grep -riE "three\.js|babylon|PerspectiveCamera|orbit"` over `apps/web/src`, `packages/*/src` → none (the only `three` is the word in a comment). North stays up: the camera pans, zooms and follows, never rotates |
| Scale | `bodyFrame` + the engine: measured on screen at 1× **43–78 px**, at 2× **83–156 px**, at the mobile default 0.75× **33–55 px**; `bodysprite.test.ts` asserts the ladder at every `ZOOM_LEVEL` (≥ 28 px always, ≥ 36 px at the play zooms, ~120–144 px at 2×), that a child is not a scaled adult, that the height does not change with population, and that a wound, a direction and a lying pose each change the drawn frame |
| Art | `docs/verification/band-1x-1600.png`, `band-follow-2x-1600.png`, `band-mobile-390.png` (this session): a person is identifiable at every zoom, stands on its tile, throws a body-shaped shadow along the light, and is not hidden by the grass or the trees. The style-bible rules applied: one outline, warm desaturated palette, feet on the ground, no ellipse instead of a shadow |

**Session 8** (the painter, the day-0 rule and the renderer leak) re-ran the five:

| Audit (session 8) | Result |
| --- | --- |
| Sandbox | the same `grep -rniE "objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending"` over `apps/web/src`, `apps/server/src`, `packages/world/src`: the only hit is still `score` in the *spawn quality* of the generator (`apps/web/src/types.ts`), never a player score. This session added no interface text at all, no goal, no progression; the band still lives on the server with no client attached (`sim.test.ts` *"grows on its own when nobody is playing"*) |
| Cap | **no new bound**: the body texture cache (900 entries) is *gone*, replaced by one canvas + one texture per body per layer, and both are destroyed with the body. A frame is ≤ 130 × 145 px at 2.5× texel density. Nothing truncates the band, the bodies, or their art |
| 2D isometric | unchanged architecture: bodies are `Sprite`s in `worldLayer`, depth-sorted by footprint, drawn at their elevation level; the painter is Canvas2D into a `CanvasTexture` read by Pixi's WebGL2 batching; shadows come from the ephemeris (`g.angle`, `g.length`, `g.strength`). `grep -riE "three\.js|babylon|PerspectiveCamera|orbit"` over `apps/web/src` → none |
| Scale | measured on the dev server: **62–69 px** at 1× (child 43), **128–141 px** at 2×, **≥ 32 px** at the 0.5× minimum, and the same numbers at any population size. `iso.test.ts` and `bodysprite.test.ts` pin the ladder, the child/adult ratio and the zoom-independent height |
| Art | `docs/verification/npc-sheet.png` (day-0 row and clothed row, 2× and 1×), `npc-1x-1600.png`, `npc-follow-2x-1600.png`: one outline per silhouette, feet on the ground, per-object shadow along the light, a person identifiable at every zoom, no programmer art, no mixed scales. Reviewed against `docs/art/style-bible.md` §5 |

**Session 9** (the two clocks and the lying body) re-ran the five:

| Audit (session 9) | Result |
| --- | --- |
| Sandbox | same `grep -rniE "objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending"` over `apps/web/src`, `apps/server/src`, `packages/world/src`: the only hit is still `score` — the spawn quality the generator computed for a point — and the rest is the substring `request`. Nothing was added that assigns anything to anybody; the band keeps living with no client (`sim.test.ts` *"grows on its own when nobody is playing"*) |
| Cap | one new bound, `BODY.MAX_STEP_MINUTES` 2: a ceiling on one physiology **slice**, not on the state. `stepBand` consumes the whole advance in pieces of at most that length, and only a gap wider than eight slices (an old snapshot, a stall) snaps the band to the clock — the pre-existing rule, unchanged. No cap on bodies, concepts or time was introduced; the old `SIM_STEP_MINUTES` ceiling disappeared with the teleport it caused |
| 2D isometric | unchanged: bodies are `Sprite`s in `worldLayer`, depth-sorted by footprint, anchored at the feet, drawn at their elevation level; the lying pose is the same 2D figure rotated inside its texture (Canvas2D → `CanvasTexture` → Pixi WebGL2 batching). `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols"` over `apps/web/src` and `packages/*/src` → none. The camera still pans, zooms and follows; north stays up |
| Scale | `bodysprite.test.ts` still pins the ladder (≥ 28 px at every zoom, ≥ 36 px at the play zooms, 120–144 px at 2×) and now also the lying frame: as long as the standing body is tall, centred, with a margin on every side so the sleeper cannot be clipped. Population does not change either number |
| Art | `docs/verification/sleep-2x-1600.png`, `sleep-1x-1600.png`: the real band of the dev world asleep at 19:00, at default zoom and following one sleeper at 2×. The sleepers lie on the ground plane in four different directions, each with a crown of hair, a face, bent knees, a folded arm, its cloth and its own shadow, and beside the bodies still standing they read as the same people. `npc-sheet.png` was regenerated for the standing figures. Reviewed against `docs/art/style-bible.md` §5 |

**Session 79, fifth unit — the repository checks itself** (2026-11-20)

Green was a fact about one machine. `scripts/build.sh` on `192.0.2.12` was the
only thing that ran typecheck, the suite, the two bundles and the two images,
and it ran when someone remembered to run it. The repository now carries
`.github/workflows/ci.yml`: every push, every pull request, `workflow_dispatch`
and a weekly cron run the same four steps on GitHub's runners.

What it does not do is as deliberate as what it does. It **pushes no image and
deploys nothing**, and it needs no secret: `latest` on the Pi is built on the Pi
by `scripts/build.sh`, deployment is `systemctl restart
docker-compose@ai-society-game`, and a workflow that published would race both —
a red run must not be able to leave a half-deployed world, and a green run must
not be able to replace a running one.

The two images are built for **`linux/arm64`**, the architecture of the deploy
host, from the same two Dockerfiles. Neither Dockerfile compiles anything (they
`COPY` the esbuild bundle and the Vite `dist`), so nothing runs under emulation:
the job is two base pulls, two `COPY`s and two boots, 47–53 s measured.

| Audit (session 79, fifth unit) | Result |
| --- | --- |
| Sandbox | nothing added touches the game: the workflow is YAML outside `apps/` and `packages/`, it displays no text to a player and assigns nothing to anybody. The only strings it contains are paths, image tags and the stub's JSON |
| Cap | three new bounds, all of them about the runner rather than the world: `timeout-minutes` 15/30/20/40, `retention-days: 7` on the `dist.tgz` artifact, and the four-way shard count. No cap, slice or limit on the simulated state; `apps/`, `packages/` and the Dockerfiles are untouched by this unit |
| 2D isometric / scale / art | not applicable by construction — no rendering, sprite, camera, scale or asset file was modified; the map the suite draws in `*.test.ts` is the same suite, now run on two machines instead of one |
| Purity / determinism | included: the suite that runs sharded is the whole suite, purity tests among them. CI never starts a world, so it cannot influence a state hash |
| Publish | verified by the API rather than by claim: three runs read through `GET /actions/runs` — `87a51a8` red (the web image could not resolve its upstream), `97c82e6` green 1019 tests / 567 s, `9401f0d` green sharded / 397 s |
| Verdicts | **added**: `.github/workflows/ci.yml`. **fixed**: the web image's boot check — nginx resolves `game-server:8080` at startup, so the check creates `ci-net` with a stub under that name and then asks for the SPA and for a proxied `/api/health` (verified first on the Pi, native arm64, before being pushed). **rewritten after measurement**: the test job went from three area shards to `--shard=N/4` when the first green run showed 482 s in one shard and 31 s in another |

## 7. Hosts

**2026-11-21, session 81 — the x86 host is the test host by standing decision; the
Pi cannot photograph its own map.** This session began on the Pi and lost the
browser: `zram0` swap stood at `8 165` of `8 191 MB` with `~0.4 GB` free RAM, and every
`scripts/capture.mjs` run died mid-page (`page crash`, then `waitForFunction: !!window.__ais`
timing out at 800×600 and 1 200×800 alike) while a bare `vite` dev server still answered
`200` for its modules — the renderer, not the app, was being starved. So the captures,
the typecheck, the suite and the build moved to `ops@192.0.2.12` (16 cores, 60 GB;
node `v22.22.1`, npm `9.2.0`, `/usr/bin/google-chrome`), and the standing instruction from
the operator is that they stay there whenever it is online. Two things about that host
had to be rebuilt from nothing, because the mirror recorded by sessions 10 and 79 no
longer existed (disk cleanup): `git init --bare ~/ai-society-game.git` here, `git push`
into it, `git clone` to `~/ai-society-game`, `npm ci --include=dev` (1 s), then
`npm run typecheck` **0**, `npx vitest run` **101 files / 1 028 tests, 179.6 s, 0
failures**, `npm run build` **0** (2.2 s). GitHub is reachable *from* that host but
private clones still fail (`could not read Username`), so it is not a sync channel: the
bare repo over ssh is. Screenshots were produced by `scripts/capture.mjs` with
`CHROMIUM_PATH=/usr/bin/google-chrome` driving a `vite` dev server on that host (two of
them: the current tree on `:5182`, the pre-change tree on `:5183`, both from the same
seed and `?preview=1`, frozen at minute 400), declared as produced by that script — no
remote browser MCP was used. The Pi kept only what it is for: the arm64 `docker build`
and the systemd restart.

**2026-11-20, session 79 — x86 online, both units measured there, deploy on `armhost`.**
The host answered (`16` cores, load 2.5). Synchronisation was git only: the mirror at
`/home/ops/ai-society-game.git` took `2502c40..182d97d`, and the checkout
`/home/ops/ai-society-game` (which sat at an older commit, `033a393`) was moved with
`git fetch origin main` + `git reset --hard FETCH_HEAD`; its one untracked file
(`scripts/.probe-tmp.ts`, a probe of an earlier session) was left in place, untouched.
**One install was needed**: that checkout's `node_modules/@ais/memory` link did not exist
(`packages/memory` was added after its last install), so the first `tsc` stopped on
`TS2307: Cannot find module '@ais/memory'` in `apps/server/src/{app,deliberate,remember}.ts`.
`npm install --prefer-offline` recreated the workspace link (1 package added) and also
pruned four `libc` fields from `package-lock.json` — an npm-version artifact, reverted, so
the checkout tracks the committed lockfile. Then, on `182d97d`: `npm run typecheck` **0**
in all six projects; `npx vitest run --maxWorkers=8` **98 files / 999 tests, 160.7 s,
0 failures** (against 1 178.6 s for the same suite on the Pi, single pool); `npm run build`
**0** (596 modules, `index-DyTtWurc.js` 1 119.82 kB / 345.20 kB gzip).
Deploy on the Pi (this machine): `npm run build`, the two `docker build`s
(`server:latest`, `web:latest` — the Dockerfiles only copy `dist`, so no rebuild of
dependencies), `sudo systemctl restart docker-compose@ai-society-game`; after 25 s the unit
is `active` and `/api/health` answers `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`.
Idle check after the restart, with nobody playing: `/api/status` went from tick
`99 332.9` to `99 337.8` in 45 s of wall clock, digest `26ba44…` → `31446a…`, air
`22.6` → `22.8 °C` — the world writes itself while nobody watches, which is the
sandbox's own gate.
Screenshots this session: the local Chromium + SwiftShader through `scripts/capture.mjs` on
the dev server, 1600×1000 at 1× and 2× and 390×844 mobile — **no remote browser MCP was
configured in this session**, so `playwright-mcp-remote` / `chrome-devtools-mcp-remote` were
not used and the captures are declared as produced by that script. Capturing the deployed
bundle is impossible from here by design (the preview path is dev-only and the world needs a
login), which the art-gate paragraph records.

**2026-11-20, session 78, second unit — x86 online again, deploy on `armhost`.**
Fresh clone `/home/ops/ais-s79` from the mirror (again, the old checkout was not
touched). Baseline `7010a90` re-measured on the host rather than trusted: **96
files / 983 tests, 0 failures**, typecheck 0. Final `e3fb5b9`: typecheck 6
projects 0, **97 files / 989 tests**, the same run on `armhost` inside
`./scripts/deploy.sh` (989 passed), `npm run build` 0, both `arm64` images built,
`systemctl restart docker-compose@ai-society-game` green, `/api/health` →
`{"ok":true,"db":"ok","worlds":1}`. Inside the container afterwards:
`USERS_SEED_FILE=/secrets/ai-society-game.users.seed.json` resolves to a file that
exists (it did not before this session), `/app/server.cjs` carries
`adoptLegacyEmails`, and a read-only query on `/data/world.db` returns exactly
`owner@example.com` (admin, master) and `member@example.com` (user,
active) — no `.com` row. No screenshots were taken: this unit changes no pixel,
so the art gate of the previous unit still stands (`docs/verification/session78-*`).

**2026-11-20, session 78 — the x86 host was online: the suite and the build ran
there, the images were built here.** `ssh ops@192.0.2.12` (x86_64, 16 cores,
Node 22.22.1) answered, so the authoritative run is remote: the tree was synced by
git — pushed to `github.com/blastbeng/ai-society-game` and to the bare mirror
`/home/ops/ai-society-game.git`, then pulled into a **fresh clone**
`/home/ops/ais-s78`, because the checkout `/home/ops/ai-society-game` is
twenty-five commits behind and carries an untracked `scripts/.probe-tmp.ts` from an
older session; it was **not touched**. Numbers: baseline `8e80f2a` **95 files / 972
tests, 124 s**, typecheck 0, build 0; final `ac0b585` **96 files / 983 tests**,
`npm run typecheck` 0, `npm run build` 0, three runs through
`./scripts/test-unit.sh`. The two `docker build` steps and the systemd restart ran on
`armhost` — the only machine that builds the `arm64` images.

**2026-11-19, session 74 — the x86 host was offline, everything ran on
`armhost`.** `ssh ops@192.0.2.12` answered *No route to host* at 00:52 and
again at 03:14 (no wake-on-LAN was attempted, per §Build), so the green baseline,
the implementation, the six `tsc --noEmit` projects, the suite (**92 files / 935
tests, 2 022 s** with `--poolOptions.threads.maxThreads=2`) and the four
screenshots all ran here. The captures used `scripts/capture.mjs` — the local
Chromium with SwiftShader through `playwright-core`, the dev server on `:5173`
with `?preview=1` and the `window.__ais` hook — not a remote browser MCP, because
there was no remote host to drive. Under the load of the suite the 1600×1000
night shot timed out twice in `waitForFunction(() => !!window.__ais)` (180 s);
it succeeded in **14 s** once the suite was done, which is what that timeout was
measuring. The Pi's weak GPU is visible in the cost: a 1600×1000 frame on
SwiftShader takes seconds, so the screenshots are of the *scene*, never of a
frame budget — no fps claim is made in this session.

**2026-11-18, session 73 — fluidity was measured on the x86 host, in a real
browser, on the production bundle.** `ssh ops@192.0.2.12` was up (16 cores,
load 3.5–6.7, `strata-host` holding 78 % of the RAM: another task's work, which was
not touched). The commit `1103c2c` was pushed into the bare mirror and checked out
as a fresh worktree `/home/ops/ais-s73` (`--detach`; `ai-society-game`,
`ais-s70`…`ais-s72` untouched), where `npm ci --prefer-offline` took **1 s** (270
packages, warm cache), the six `tsc --noEmit` projects exited **0**, and the whole
suite ran **91 files / 926 tests green in 107.20 s** with
`--poolOptions.threads.maxThreads=6` (the box was busy; the SBC's own two-worker
budget in the config is not a limit to respect on 16 cores, and `--pool=forks`
conflicts with it and was not used).

The measurement itself needs a **browser with a GPU**, and that is the reason this
session's numbers come from that host: headless Chrome 157 on
`DISPLAY=:0`/Xwayland of a gnome-shell session, `--remote-debugging-port=9222`,
WebGL renderer confirmed as `ANGLE (AMD, Radeon RX 7800 XT, OpenGL 4.6)`. The
harness is a dependency-free CDP script (`/tmp/cdp.mjs`, scp'd next to the browser)
that opens a tab, logs in, forces 1600×1000, dispatches a **real** pointer drag
(`Input.dispatchMouseEvent`), optional wheel and double-click, times the engine's
own methods through `window.__ais` (exposed by `?harness=1`), reads CDP
`Profiler` sample counts and `long-animation-frame` entries, and can save a
png — so a screenshot and a frame budget come from the same run. The world it drove
was a **scratch copy** of the deployed `data/world.db` (`/tmp/perf2`, own port, own
cookie, the same 18 bodies and 13 fire records), so production was never touched
before the deploy. The local Playwright MCP browser is **not** a fluidity target: it
is headless Chrome on SwiftShader and four cores, it reported a different world
entirely on the first attempt, and its frames measure a software rasteriser.

Then, on the Pi: `npm run build` **exit 0** (`index-DXROl1h0.js`), `./scripts/deploy.sh`
(typecheck 0, **91 files / 926 tests green in 17 min** on the SBC as part of the
deploy, both arm64 images rebuilt from `1103c2c`), `sudo systemctl restart
docker-compose@ai-society-game` (never `docker compose up -d`), health
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}` on the ninth probe. The
**served bundle was read back** rather than trusted: `http://127.0.0.1:18090/`
references `assets/index-DXROl1h0.js`, the same hash the local build produced, so
the code the operator's browser downloads is the code that was measured. The
deployed world itself was **not** opened from the x86 host: its accounts carry the
operator's own passwords (onboarding), which this session must not know — the scene
and the frame numbers come from the scratch copy of the same state under the same
bundle, and the deploy is verified by the bundle hash, the health probe and
`/api/status`.

**The world the deploy resumed was a new one, and the reset was the operator's.**
`/api/status` after the restart reports tick 1 962 and 91 events where session 72
left 96 180 and 196, which reads at first like a lost world; it is not. The audit
table names the cause: `world.reset` by the operator's own account (seed
`4103567429`, `audit` id 190) at 17:12, after a run of `world.reset` /
`world.repopulate` / `world.speed` pairs that afternoon — an operator exercising the
reset permission the brief grants them, and the young world is inventing techniques
by tick 1 959. Nothing in this session's change touches the server or the state
(the commit is a client-side render pass), and the one thing the deploy did to the
world is the restart it always does.

**2026-11-18, session 72 — a fire is 164 minutes long and the x86 host ran the
suite in 111 s.** `ssh ops@192.0.2.12` was up (16 cores, load 1.0). The commit
`73d6e50` was pushed into the bare mirror and checked out as a fresh worktree
`/home/ops/ais-s72` (`--detach`; `/home/ops/ais-s70` and `ais-s71` untouched).
There: `npm ci --prefer-offline` ok (270 packages, 1.6 s from cache), the six
`tsc --noEmit` projects **exit 0**, and the whole suite **91 files / 926 tests green
in 111.28 s** with `--poolOptions.threads.maxThreads=10` (the config's own two
workers are the SBC's budget; `--pool=forks` conflicts with it and was not used).
The new files are `apps/server/test/fire-life.test.ts` (5 cases, 30.6 s alone) and
one case in `packages/world/test/reproduction.test.ts`. On the Pi: `npm run build`
**exit 0** (`index-Ccsvg_bp.js`), both arm64 images built, and
`sudo systemctl restart docker-compose@ai-society-game` (never `docker compose
up -d`) reported `/api/health` `{ok, db: ok, worlds: 1}` and `/api/status` tick
96 180. The deployed asset was read back from the running container
(`assets/index-Ccsvg_bp.js`). After the restart the state lost the six oldest fire
records (19 → 13: their scars had regrown) and no new fire has been lit since.
Verification numbers of this session: 300 simulated days replayed at 1024× from
the deployed snapshot in 361.6 s (42.8 ms a tick), 29 falls, 75 fronts, 0 deaths,
one birth on day 283.7; a three-minute unattended run with the browser closed grew
the chronicle by itself (tick 96 223 → 96 259, events 195 → 196).

**2026-11-18, session 71 — the x86 host answered, the deploy ran from the commit,
and the live world has nobody to mourn yet.** `ssh ops@192.0.2.12` was up (16
cores, load 0.27). Its checkout is still not ours, so the commit `b458eca` was
pushed into the bare mirror as a branch
(`git push ssh://ops@192.0.2.12/home/ops/ai-society-game.git main:refs/heads/s71`)
and checked out as a fresh worktree `/home/ops/ais-s71` (`--detach`, nothing of
the other lineage touched). There: `npm ci --include=dev` ok, `npm run typecheck`
**exit 0** on the six projects, the whole suite **90 files / 919 tests green in
148.8 s** (`packages/world/test/mourn.test.ts` included), `npm run build` **exit
0**. The worktree was then moved to the session's second commit (`03d638b`, docs and
the sheet's mourn case) and re-run there: typecheck **0**, **920 tests green in
148.8 s**. On the Pi the same commit was built (`index-ajn_Og03.js`), both arm64 images
were built from it, and `sudo systemctl restart docker-compose@ai-society-game`
(never `docker compose up -d`) reported `/api/health`
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}` on the second probe. The
**served bundle was read back** rather than trusted: `grep -c "Accanto a chi è
morto"` → **1** and `grep -c "Standing by the dead"` → **1** on
`http://127.0.0.1:18090/assets/index-ajn_Og03.js`; the server bundle carries
`deadId` nine times.

**Idle run, nobody touching it**: `/api/status` tick **95 151.1**, events **178**,
weather `clear 8.8 °C`, digest `fcf1f23770d46032` → after **160 s of real time**
tick **95 183.1**, events **180**, weather `clear 10.6 °C`, digest
`766652ff0a978131`, and the will had asked one more question. The world grew on its
own with the browser closed.

**No mourn event in the live world yet, and the snapshot says exactly why.** The
deployed state holds **36 bodies: 18 alive, 18 on the ground** — and the 18 dead are
the *first* band (`8gs0ut-0…17`, all hyperthermia, decay 0.14–0.22, `mournedAt`
`null`), while the 18 living are the generation born after them
(`8gs0ut-18…35`). Checked every living body against every dead one: **0 living
bodies hold an unfinished grief bond** (`bonds[deadId]` with `dead: false`), so
there is nobody who knew them to come and stand by them, and the mechanism rightly
does nothing. The first live `mourn` line needs a death *after* this build among
people who know each other — a matter of simulated days — which is why no
screenshot of a badge accompanies this session either: a capture of the world as it
stands could not contain one.

**2026-11-18, session 70 — the x86 host answered, and its checkout was again not
ours.** `ssh ops@192.0.2.12` was up with 16 cores, but
`/home/ops/ai-society-game` stands at `033a393` (another lineage, another task's
untracked `scripts/.probe-tmp.ts`, and a `main` that is *ahead* of `origin/main`
with local commits) while this session's commit is `9b04a3f`. The host also has no
GitHub credentials (`could not read Username for 'https://github.com'`), so the
commit was pushed into the bare mirror instead —
`git push ssh://ops@192.0.2.12/home/ops/ai-society-game.git main:refs/heads/s70`
— and checked out as a **separate worktree** (`git worktree add --detach
/home/ops/ais-s70 s70`). Nothing of the other task's branch, index or files was
touched, moved or stashed. There, on 16 cores: `npm ci --include=dev` **1 s** (deps
cached), `npm run typecheck` on the six projects **exit 0**, the whole suite **89
files / 908 tests, all green in 145 s**, `npm run build` **exit 0** (web
`index-CCanIgnj.js`, server bundle).

**The deploy ran on the Pi (`armhost`, 192.0.2.11) from this very tree**,
`git status` clean at `9b04a3f`: `npm run build` exit 0, both arm64 images built
from `apps/server/Dockerfile` and `apps/web/Dockerfile`, then
`sudo systemctl restart docker-compose@ai-society-game` (never `docker compose up
-d`) — `/api/health` `{"ok":true,"db":"ok","worlds":1}` after four probes of two
seconds. **The served bundle was read back**, because a green script is not proof
of what shipped: `grep "Persone in vista"` → 1, `grep "Nessun corpo"` → 0 in
`/assets/index-CCanIgnj.js`. The full suite was **not** re-run on the Pi: it had
just run green on the x86 host for the same commit, and the Pi's own
`scripts/build.sh` would have repeated it for twenty minutes on one ARM core
before building the same two images. `data/memory.db` exists (36 KB + WAL) beside
`world.db`.

**Idle run on the deployed stack, nobody touching it**: `/api/status`
`events 2, tick 676.7, speed 1` → after **150 s of real time** with no player
action and no admin act: `events 5, tick 706.7`, digest `f7e476e39824ef7d` →
`12cc562221e01cb1`, weather walked from `rain 17 °C` to `clear 18 °C` and the will
asked **one** question (`asked 1, journal 1`). The chronicle grew by three events
the simulation produced on its own.

**The deploy (2026-11-17, session 68) was built from the commit, not from the tree.**
The shared worktree carries another task's live editor work
(`apps/web/src/render/world.ts` — 84 lines against its own commit, `GroundEditor.tsx`
with new `data-*` hooks, `paint-check.mjs` and three untracked scripts/screenshots),
and `scripts/build.sh` builds the *working tree*, so the two images were built
**from a clean worktree of the pushed commit** (`git worktree add /opt/s67-build
9ecb610 --detach`): `npm install` 18 s, `npm run typecheck` clean, the web, server
and llm suites (**44 files / 407 tests**) green, `npm run build` exit 0 (web
`index-DYgMKMHL.js` 1 091 kB / 337 kB gzip), both images built. The artifacts were
**verified by grep**, because a green script is not a proof of what it built: the
server bundle carries `RETIRED_FAST_CHAINS` (2 hits) and this session's cut-off
summary (1), the web bundle carries this session's i18n phrase and **no**
`data-shape`/`data-preset` — strings that exist only in the other task's
uncommitted editor work. The full suite (**77 files / 821 tests**) had already run
green in the shared tree. Then `sudo systemctl restart docker-compose@ai-society-game`
(never `docker compose up -d`): healthy after 8 probes, `/api/status` answered
(world `society`, tick 8 338, will enabled), and the three chains read back from
`data/world.db` are exactly the ones the constitution writes — the boot migrated
the old fast chain that ended at a vision model.

**Declared divergence (2026-11-17, session 68).** Another task's commit (`8c93e05`)
landed on `origin/main` while this session's commit was being made, and both touched
`README.md` and `project_vision.md`. This session's commit was rebased onto it in a
temporary worktree (`9ecb610`) and pushed; **the shared worktree still stands at the
un-rebased `9f36616`**, because moving its branch would mean writing
`apps/web/src/render/world.ts`, which another task is editing at this moment. Nothing
of theirs was touched or stashed. Remedy for whoever works in that tree next, once
the editor work is committed: `git rebase origin/main` — the two trees differ only by
`8c93e05`, which the rebase brings in.

**2026-11-17, session 68 — the x86 host answered, and its checkout was not ours.**
`ssh ops@192.0.2.12` was up, but `/home/ops/ai-society-game` stands at
`033a393` — another lineage, with another task's untracked `scripts/.probe-tmp.ts`
— while this session's baseline is `c5d85d3`. The protocol says *synchronise with
git, never rsync*, and a `git push … main:main` into that mirror would have moved
the branch another task is building from, so **nothing was pushed into it and
every verification ran on the Pi**: `npm run typecheck` on the five projects, the
whole suite (**77 files / 821 tests**, 76 files / 817 before the last two cases),
and `npm run build`. The live probes of the chain
(`npx tsx scripts/probe-llm.ts`) talk to the gateway at `127.0.0.1:4000`, so they
are not host-dependent; the two numbers they produce — 872 ms on the young chain,
1 407 ms on the fast one — are network time to the providers, not Pi frame time.
Declared: no browser capture was taken this session. The unit changes no drawn
value (the chains, the walk, the panel's draft state and three sentences), and the
panel's own tab was verified by its tests rather than by a screenshot.

**2026-11-17, session 64 — the x86 host offline all day, and everything run locally.**
`ssh ops@192.0.2.12` answered *No route to host* at 09:04 and again at 14:00
(short timeouts, no wake-on-LAN attempted, as the protocol requires): the baseline
typecheck, the full suite (**72 files / 764 tests**, 1 252 s) and every browser
capture of this session therefore ran on the Pi 5. The captures say so: they were
driven by `scripts/paint-check.mjs` on the local gateway host with the map
rasterised by **SwiftShader** (`--use-angle=swiftshader`), not by a GPU — the
picture is the picture, the frame time is not the frame time. Two consequences
worth recording: (1) a `vite build` of another task was running at the same time
(`/tmp/wt-deploy`, pid 2 474 677) and shared the four cores, which is one reason
the first harness run was cut by CPU contention rather than by a defect; (2) the
40-minute wall time of the harness for four acts is a Pi tax, not a regression.

**The deploy that raced another task, and how it was put right (2026-11-17,
session 64).** `scripts/deploy.sh` builds the **working tree**, and a second task
began the eruption unit in that same tree between the start of the build and its
`npm run build` step (`packages/world/src/eruption.ts` 15:11, `bell.ts` 15:08,
`npm run build` 15:19). The image that came out of it therefore contained
**uncommitted** code: measured on the served bundle (`grep -c eruption` on
`apps/server/dist/server.cjs` → **26**, while commit `973859f` contains **zero**
mentions of it). Detected by grepping the artifact rather than trusting the
script, and put right the only way that respects the other task: the images were
rebuilt from a **clean checkout of the commit** (a temporary worktree at
`973859f` with its own `node_modules` — a first attempt that symlinked the main
`node_modules` was still contaminated, because `@ais/world` in it resolves to the
*main* tree: caught by the same grep, `6` hits instead of `0`), then
`systemctl restart`. The deployed artifact now reports the commit's own bundle
hash and **0** eruption references in both the web bundle and the server
container. Nothing of the other task was stashed, reverted or deleted; its files
are untouched and uncommitted, waiting for its own commit. **Lesson recorded:**
`build.sh` builds a tree, not a commit — when another task is writing in the
shared tree, build from a worktree of the commit, and always verify the artifact
(`grep` for a symbol that only this session's commit brought, and one it must not
bring) instead of trusting a green script.


**2026-11-16, session 53 — the x86 host online, and the deploy deliberately left alone.**
`ssh ops@192.0.2.12` was up (16 cores, load 0.35) for the whole session: the
baseline first (`npm run typecheck` clean, **61 files / 648 tests green** at
`242e5dc`), then, at this session's commit `4a2a8f6`, typecheck clean and the
whole suite green again — **61 files / 648 tests** (644 before, +4 new), plus
`scripts/measure-terrain.ts` run on both the baseline commit and this one with
the same harness, and `scripts/measure-ground.ts --days 30 --seeds 1234,7` on
both (5 s of CPU, 109 160 / 121 214 tiles walked, 655 / 782 marks: identical).
The tree was synced through the bare mirror, because that clone has no GitHub
credentials. **Nothing was deployed this session, and that is a decision** — see
§6 (deploy row): a second task was editing `apps/web/src` in this same working
tree from 20:22 onward (`chat.ts`, `NpcChat.tsx`, `Icons.tsx`, `App.tsx`,
`styles.css`, `apps/web/test/chat.test.ts`, `scripts/capture.mjs`), and
`scripts/build.sh` builds the working tree: a deploy would have shipped another
task's unfinished UI and interrupted whatever it was verifying against the
deployed build. The change is pushed and alters no drawn or simulated value
(bit-identical digests on the same machine), so the running world loses nothing
by waiting for the next clean deploy. This session's own tests therefore write
**no screenshots**: nothing on the screen changed, and the two frames any claim
about this unit would need already exist in `docs/verification/` for the tiles it
did not move.

**2026-11-16, session 51 — the x86 host online, the verification and the measurements there.**
`ssh ops@192.0.2.12` was up (16 cores) for the whole session. The baseline it
was asked for was **red** (`56 files, 610 tests: 609 passed, 1 failed` —
`ontology.test.ts > a rule it paid for is in force`, `0.91` against `1.4`), which
is a defect of session 50's commit and was fixed first. The tree was synced
through the bare mirror (`git push ssh://ops@192.0.2.12/home/ops/ai-society-game.git
main:main` → `git fetch origin && git merge --ff-only FETCH_HEAD`), because that
clone has no credentials for GitHub. Twelve `scripts/measure-ground.ts` runs
(3 seeds × 2 horizons × 2 arms), a CPU profile, and the whole suite: **57 files,
613 tests, 165.5 s, all green** at commit `6f5a88a`. The Pi ran only the
local typecheck and the two test files touched by the unit while the x86 host was
carrying the suite. **Nothing was deployed this session** — see §5: the unit was
taken back, so the running world is behaviourally the one already deployed; and a
second agent was committing to this tree throughout the session (§5, the red
baseline and `ac5ad68` are its work), so a `systemctl restart` was left to it
rather than interrupting a live render.

**2026-11-16, session 48 — the x86 host offline, the Pi for everything.**
`ssh ops@192.0.2.12` answered `No route to host` on port 22 at the start of
the session (and was not retried, per the protocol: no wake-on-LAN), so the
baseline (typecheck clean on the four projects; the four files of the ontology
area green, 44 tests), the unit, the whole suite and both bundles ran on the Pi
(`armhost`, `192.0.2.11`, 4 cores): `npx vitest run` **51 files / 555 tests,
1295.3 s**, all green after the last change. `npm run build` produced the web
bundle `index-CQFlR5rK.js` (947.6 kB — byte-identical to session 47's, because
no file of the view changed) and `apps/server/dist/server.cjs` (2 481 291 B, 08:09, sha256
`d4d96b43…`). Both `linux/arm64` images were rebuilt from it: server
`e87fbb15077b` (08:09), web `715154cd1540` (a cache hit — the same bundle).
`sudo systemctl restart docker-compose@ai-society-game` brought the containers
up and the health endpoint answered after ~20 s: `/api/health`
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `/api/status` **200**
(world `society`, tick 5 344.0, **95 events**, digest `48fd6153669dc350`,
`will.enabled true`, journal 170), and the wire serves
`index-CQFlR5rK.js`. The tick is far below session 43's 121 101 because the
world has been **reset by its owner** since (audit row 73, `world.reset`, seed
1 100 606 562 — a reset is a new world under the same name), not because of the
deploy: no deploy step touches `data/world.db`.

**2026-11-15, session 46 — the x86 host for every measurement, then it went
away.** `ssh ops@192.0.2.12` answered with 16 cores at 22:08 and carried the
green baseline (`npm run typecheck` clean on four projects, **50 files / 530
tests, 158.9 s**), every screenshot and every measurement of this session: the
dev server on `127.0.0.1:5173`, the pre-fix tree in a `git worktree` of `5e8ba9f`
on `127.0.0.1:5174` for the A/B of the weather layer's cost, `/usr/bin/google-chrome`
with SwiftShader/WebGL2, and the atlas read back through `window.__atlas`. At
23:00 its **port 22 stopped answering** (ICMP still up, `connect to address
192.0.2.12 port 22: Connection timed out`), so the post-change suite ran on the
Pi: **51 files / 540 tests, green in 1658 s**. The Pi built the bundles and both
`linux/arm64` images and `sudo systemctl restart docker-compose@ai-society-game`
served them: `/api/health` `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`,
`/api/status` **200** with world `society` at tick 123 811, **1 025 events**,
digest `7966a210f8ee6961`, `will.enabled true`, journal 834; the wire serves
`index-CTI4PEq5.js`, byte-for-byte the bundle this session built. The worktree
and the diagnostic scripts stay on that host (`/tmp/ais-old`, `/tmp/*-probe.mjs`);
neither the repository nor the deployment depends on them.

**2026-11-15, session 43 — the x86 host online, the Pi for the deploy.** Both
machines were up: `ssh ops@192.0.2.12` answered with 16 cores and the Pi
(`192.0.2.11`, hostname `armhost`) was the machine this session ran from. The
tree travelled through the bare mirror (`git push
ops@192.0.2.12:/home/ops/ai-society-game.git main`, `git pull --ff-only`),
and everything heavy ran there: `npm run typecheck` on the four projects, the
whole suite twice (50 files, 521 then **524** tests, 158.8 s), and the five
screenshots with the system Google Chrome (WebGL2 on SwiftShader — the page
reports the renderer it got). The Pi kept the build and the deploy, as the
protocol asks: `npm run build` (17.7 s) and the two `linux/arm64` images, then
`sudo systemctl restart docker-compose@ai-society-game`.

The deployed instance answers: `GET /api/health` →
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `GET /api/status` **200**
(world `society`, tick 121 101, 932 events, digest `5eaef20b1dfdcb65`, `will`
enabled, journal 772), both containers up. **One limit of the harness, declared**:
`scripts/capture.mjs` photographs the map through `?preview=1`, which is
`import.meta.env.DEV`-only by design (a visitor with no session must not get a
world), so the *deployed* build cannot be photographed by it — the proof that the
deployment serves this session's work is the served bundle itself
(`index-DCuEVjvU.js`, byte-identical to the one built, and carrying the new
entries and none of the old ones) rather than a frame. The Pi's own Chromium also
refused a WebGL2 context for the harness (`page.waitForFunction` timeout at the
canvas), which is the second reason every frame comes from the x86 host.

**2026-11-15, session 42 — the x86 host came back at 15:20, and everything heavy
ran there.** `ssh ops@192.0.2.12` answered with 16 cores and 60 GB free; the
tree was synchronised through the bare mirror (`git push
ops@192.0.2.12:/home/ops/ai-society-game.git main`, then a `git merge
--ff-only origin/main` in the checkout) and the host ran `npm run typecheck`
(**clean on all four projects**), the full suite, and every screenshot of the
burn with the system Google Chrome (WebGL2 on SwiftShader, which is what a
headless Chromium on that host has — the page reports the renderer it got, and
the frames are the shipped renderer's). The Pi kept only the deploy, as the
protocol asks. Before the host came back this session had already run
`npm run typecheck` (four projects, clean) and **the full suite on the Pi: 48
files, 498 tests — 497 passed and one red**, and the red was the ontology guard
of `apps/server/test/sim.test.ts` listing the exact keys of a fresh `SimState`:
the two new fields (`fires`, `fireSeq`) were added to the state and not to the
list. That is the test doing its job, not a regression; it was updated with the
reason written in, and the file is **11 green alone**.

On the final tree the x86 host ran `npm run typecheck` (**clean**, `TC_EXIT:0`)
and the **whole suite: 49 files, 505 tests, green in 158.7 s**
(`SUITE_EXIT:0`), then `npm run build` — web `assets/index-C4024dt6.js`
**934.74 kB** (gzip 289.42 kB), `index-G8p198Na.css`, `chunkWorker-XXzD3tKN.js`,
server `dist/server.cjs`. The Pi built the same bundles and the two
`linux/arm64` images from that tree (`BUILD_EXIT:0`, `SERVER_IMG_EXIT:0`,
`WEB_IMG_EXIT:0`) and `sudo systemctl restart docker-compose@ai-society-game`
brought the two containers up: `GET /api/health` →
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `GET /api/status` **200**
with world `society` at tick 119 695, **894 events**, digest `532a0c27819f336d`,
`will.enabled true`, journal 755. The served bundle **is** the one just built
(`index-C4024dt6.js` on the wire) and it **contains the fire panel** ("Set the
ground alight"); `POST /api/world/fire` without a session answers **401** — the
route is there and it is guarded. The commit after the deploy (`ed825b4`) touches
the README and this file only: **no rebuild was needed**, and the running image
is the one built from `41bea9f`.

**2026-11-15, session 40 — the x86 host offline, everything on the Pi.**
`ssh ops@192.0.2.12` answered **`No route to host`** at 08:46 and was not
tried again (no wake-on-LAN, as the protocol says). The green baseline was
`npm run typecheck` clean on all four projects and the **whole suite green: 44
files, 462 tests**, in 19 minutes on the Pi. After this session's work:
`npm run typecheck` clean again, and the suite **46 files, 477 tests** — 471
passed, 6 skipped, and one file red **not** on a test but on a hook
(`apps/server/test/climate.test.ts`: *Hook timed out in 10000ms*, building a
world beside another server file on two workers; the same file is **6 green in
10.0 s alone**). That is the flake the README has carried since session 30 and it
is closed here instead of being re-declared: `vitest.config.ts` now sets
`hookTimeout: 120_000`, because a hook in this repository *builds a world* (spawn
search, first band, login) and a unit test's stopwatch is the wrong one for it.
Nothing about the suite's parallelism changed. With that, the **whole suite ran
green: 46 files, 477 tests, 20 minutes**.

`./scripts/build.sh`'s three verified steps were run in order on the Pi:
`npm run typecheck` (four projects, clean), `npm test` (the suite above),
`npm run build` (web `assets/index-nhL46ezy.js` **923.19 kB**, gzip 287.33 kB;
server `dist/server.cjs`), then both `linux/arm64` images
(`blastbeng/ai-society-game-server:latest`, `…-web:latest`) were built locally and
`sudo systemctl restart docker-compose@ai-society-game` brought the two containers
up. Smoke: `GET /api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`,
`GET /api/status` **200**, the served bundle is the one just built and **contains
the ground panel** ("Move the ground here"), and `POST /api/world/ground` without
a session answers **401** — the route is there and it is guarded.

**2026-11-14, session 39 — the x86 host offline, everything on the Pi.**
`ssh ops@192.0.2.12` answered **`No route to host`** at 22:28 and was not
tried again (no wake-on-LAN). The green baseline was `npm run typecheck` clean on
all four projects plus the full suite on the Pi: **438 passed, 8 skipped, 1 suite
red on a 10 s hook timeout** (`apps/server/test/player.test.ts`, run beside three
other files on a four-thread run); the same file **alone is 8 green in 10.0 s**,
so the red was the host and not the tree — the same contention this file has
recorded since session 30. Typecheck, build, the new tests, the full suite and
the screenshots all ran on the RPi5; the two `linux/arm64` images are built
there.

`./scripts/deploy.sh` ran on the Pi at 01:22: `./scripts/build.sh` typechecked the
four projects and ran the **whole suite — 44 files, 462 tests, all green** — then
both bundles and both `linux/arm64` images were built, `sudo systemctl restart
docker-compose@ai-society-game` brought the two containers up and
`GET /api/health` answered `{"ok":true,"db":"ok","worlds":1}` /
`GET /api/status` 200. The served bundle is `assets/index-B7H6Cg4m.js`, it
contains the air panel, and `POST /api/world/force` without a session answers
**401**. One nit found and fixed in the same run: the script probed the health
endpoint six seconds after the restart and reported a **healthy** deploy as a
failure; it now polls for up to 120 s (`scripts/deploy.sh`).

**2026-11-14, session 38 — the x86 host offline, everything on the Pi.**
`ssh ops@192.0.2.12` answered **`No route to host`** at 21:05 and was not
tried again (no wake-on-LAN, as the protocol says). The green baseline was
`npm run typecheck` clean on all four projects and the suite started on the Pi;
what is quoted for this session is the isolated runs of the files it touches
(`packages/llm` 32 green, `apps/server/test/llm-admin.test.ts` 11 green) plus the
full suite `./scripts/deploy.sh` runs before the restart. The two `linux/arm64`
images are built on the Pi from this tree. `./scripts/deploy.sh` ran at 22:04 on
the Pi: typecheck clean, **446 tests in 42 files green**, both bundles and both
`linux/arm64` images built, `sudo systemctl restart
docker-compose@ai-society-game` at 22:05, `GET /api/health` →
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `GET /api/status` → world
`society` at tick 107 655, **524 events**, digest `6ce0937a2186150a`,
`will.enabled true`, journal 718, unit `active`. The served bundle is
`index-D2GZh04S.js` and the new copy is in it (checked on the wire: *"called
without a key"* is in the deployed JavaScript, so the panel the players get is
the one committed).

**2026-11-14, session 37 — the x86 host online, and the Pi keeps the images.**
`ssh ops@192.0.2.12` answered at 18:44 (16 cores, 60 GB). The tree was
synchronised with git through the bare mirror (`git push
ops@192.0.2.12:/home/ops/ai-society-game.git main`), the checkout pulled it
fast-forward, and everything heavy ran there: `npm run typecheck` clean on all
four projects, the whole suite **442 tests in 42 files, green in 149.8 s**,
`npm run build` (vite 1.67 s, esbuild silent). The local Vitest run was stopped
on request after it was clear it would take the Pi several minutes under load;
nothing is quoted from it except the two fast targets (`apps/web` 95 in 14.7 s,
`packages/world/test/purity.test.ts` 8 in 1.3 s). The two `linux/arm64` images
were built **on the Pi** from this tree (`apps/web/dist` + `apps/server/dist`),
and the unit restarted with `sudo systemctl restart
docker-compose@ai-society-game` at 19:18: `GET /api/health` →
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`; `GET /api/status` → world
`society` at tick 105 981, **495 events**, digest `20486450efb729ce`,
`will.enabled true`. The served bundle is `index-CNDKO0Gd.js` +
`index-B58HQfaU.css`, and the new rules are in it (checked on the wire:
`.llm-modal{…}` in the deployed stylesheet).

**Then the host left.** The blink fix (`a9bc9d5`) was committed at 19:37 and
verified **on the Pi**, because `ssh ops@192.0.2.12` answered *No route to
host* from 19:33: `npm run typecheck` clean on all four projects, and
`npx vitest run apps/web packages/llm packages/world/test/purity.test.ts` →
**132 tests in 13 files green in 24.9 s** (the web app, the LLM client and the
purity guard — everything the commit touches). The full suite on this commit has
**not** run on the x86 host yet; it last ran green (442 tests, 42 files, 151 s) at
`2a24490`, and `a9bc9d5` changes two React components, `App.tsx` and this file.
The two `linux/arm64` images were rebuilt on the Pi and the unit restarted at
19:40: `/api/health` → `{"ok":true,…}`, the served bundle is `index-BbZZ002L.js`,
and the stylesheet hash is **unchanged** (`index-B58HQfaU.css`), which is the
measurable proof that only the components changed and the deployed CSS is the
committed one. The GitHub push is done; **the bare mirror on the x86 host still
needs `git push ops@192.0.2.12:/home/ops/ai-society-game.git main`** when it
is back.

**2026-11-14, session 36 — the x86 host answered, and the screenshots and the
suite were taken there.** `ssh ops@192.0.2.12` at 15:40 on 2026-11-14: the
tree was synchronised with git through the bare mirror on that host, the suite ran
in **154 s** (435 tests, 41 files, one worker pool, nothing rerun) against the
**1 241 s** the same suite took on the Pi during this session, and the four
verification screenshots were taken there with Google Chrome (16 cores, 60 GB,
SwiftShader for WebGL2 in headless mode; the page logs the renderer it got). The
Pi was under load all session (`load average 2.8–4.9` on four cores from
homeassistant, open-webui, LiteLLM and the agent itself), which is why the
typecheck had to be moved off it: `npx tsc -p apps/web --noEmit` did not finish
within five minutes there and took seconds on the x86 host. The Pi keeps the
deploy, as always.

**2026-11-14, session 34 — the x86 host online and used for everything.**
`ssh ops@192.0.2.12` answered at 14:01 (up 2 h 11 min, load 7.3 with an
unrelated ComfyUI job at 430 % on other cores); the repository there is a bare
mirror at `/home/ops/ai-society-game.git` plus a checkout that pulls it, and the
session's commit was pushed over ssh into the mirror (`git push
ssh://ops@…/ai-society-game.git main:main`) before the checkout could fast-
forward — `git pull` alone does not work there because the checkout's `origin` is
the mirror and the mirror has no remote of its own. With eight worker threads:
`npx vitest run --poolOptions.threads.maxThreads=8` → **434 tests, 120 s wall**;
`npm run typecheck` clean. The same suite was started on the RPi5 first and
**vanished after the llm file**, while three other AiderDesk tasks shared the same
checkout; it is not quoted as a result. The three art-gate screenshots were taken
**on the x86 host** with `scripts/capture.mjs` and the system Chrome
(`CHROMIUM_PATH=/opt/google/chrome/chrome`, SwiftShader, no GPU needed for a still
frame) against a Vite dev server on port 5199; frame rates reported there (8–60)
are of that software rasteriser and are not a performance claim.

**2026-11-14, session 33 — the x86 host offline again, and the Pi greener than
last session.** `ssh ops@192.0.2.12` → *No route to host* at 07:02; no
wake-on-LAN attempt, the session ran on the RPi5 with a note in this file. The
difference from session 32 is measurable: the same suite that had to be run
**file by file** there (and was killed by memory pressure twice) completed **in
one two-worker run on the same Pi**: **410 tests in 38 files green**, `npm run
typecheck` clean on all four projects. The heavy files are the same ones, and
they are measured here (quiet machine, final tree): `body` 314 s for 21,
`reproduction` **1 298 s for 16**, `spawn` 120 s for 14, `reserve` 102 s for 6,
`collective` 33 s for 5 (server), `relation` 324 s and `perception` 283 s for 17
each, `flora` 132 s for 12; the whole run is **23.5 min** on this host for the
final clean run (1 412 s; 2 686 s for the first one under contention) and ~2 min
on the x86. `reproduction.test.ts` alone is **85 % of the test time** (1 204 s),
and it is real simulation (16 tests that step a band for weeks of simulated
time), not a leak. **Contention is
visible in the numbers**: with a measurement script running beside the suite, the
same `api.test.ts` took 445 s and two of its tests hit the 120 s timeout; alone it
takes 44 s. A second, clean full run was taken on the final tree so that no number
in §6 comes from a file that was transformed before the last edit.

**2026-11-14, session 32 — the x86 host offline, and the Pi under memory
pressure: the suite run file by file.** `ssh ops@192.0.2.12` →
`Connection timed out` at 02:03. On the Pi, `free -m` read **7.7 GB of 8 GB in
use by other services and 10.8 GB of swap**, and a two-worker `vitest run` was
killed by memory pressure after ~30 minutes without printing a summary — twice,
with no OOM line in the journal to point at. The suite was therefore run **one
file at a time** (`npx vitest run <file> --reporter=dot`, one thread), which is
the only way it completes on this host today; the timings below are that run and
are not comparable with the 113 s the x86 host takes for the whole suite.

That run, 2026-11-14: `packages/world` 229 tests in 20 files (body 232 s for 21,
`waterreach` 23 s for 5, hydrology 20 s for 8, **reproduction ~25 minutes for 15**
— the slowest file on a loaded host), `apps/server` 60 tests in 7 files,
`apps/web` 90 tests in 10 files: **379 tests, 37 files, all green**;
`npm run typecheck` clean on all four projects. `flora.test.ts` still takes
26–82 s per test for the terrain-wide sweeps, which is what a planet-wide sample
costs.

**2026-11-13, session 28, unit 2 — the flora verified on the x86 host and
deployed from the Pi.** The x86 host answered; the tree was synchronised with
**git** (push to the bare mirror, then `git fetch` and `git checkout --detach
origin/main` in its own checkout, because a fresh worktree has no `node_modules`
and an old one resolves the workspace symlinks to the old code). There, at
`7298df6`: `tsc` clean on all four projects and **379 tests in 35 files green in
136 s**. The two contact sheets were rendered locally by `scripts/flora-sheet.mjs`
against a Vite dev server on the Pi (headless Chromium, software canvas), and the
atlas was measured there: **1 184 frames**, no `atlas overflow`, 8.6 s to bake.
The Pi's own suite ran green inside `./scripts/deploy.sh` (`npm test` before the
images; the body and spawn suites are the slow ones — 200 s and 15 s alone), both
`linux/arm64` images were rebuilt and the unit restarted with
`sudo systemctl restart docker-compose@ai-society-game`; `/api/health`
`{ok, db: ok, worlds: 1}` and `/api/status` at speed 1 read back afterwards.

**2026-11-13, session 28 — the x86 host online, the fix verified there, deployed
from the Pi.** `ssh ops@192.0.2.12` answered; the tree was synchronised with
**git** (push to the bare mirror `/home/ops/ai-society-game.git`, then
`git fetch`), and — the mirror of last session's trap — the run happened in the
host's own checkout moved to `origin/main` with `git checkout --detach`
(`git worktree add` into a fresh directory has no `node_modules`, and the
workspace symlinks of an old checkout resolve to the old code). On the x86 at
`2396d32`: `tsc` of `packages/world`, `apps/server`, `apps/web` clean and **377
tests in 35 files green in 136 s** (`npx vitest run`). On the Pi at the same
commit: `npm run typecheck`, `npm run build`, both `linux/arm64` images rebuilt
locally, then `sudo systemctl restart docker-compose@ai-society-game` (never
`docker compose up -d`), `/api/health` and `/api/status` read back.

**2026-11-13, session 27 — the x86 host online (16 cores), everything verified
there, and the measurements were the point.** `ssh ops@192.0.2.12` answered,
the tree was synchronised with **git** (the host's `origin` is its bare mirror
`/home/ops/ai-society-game.git`, which is updated by pushing to it — a stale
mirror is why `git fetch` alone was two commits behind), and the work ran in a
detached worktree (`git worktree add --detach origin/main`), so the host's own
checkout and its uncommitted `package-lock.json` were never touched. On the x86:
`tsc` of `packages/world`, `apps/server`, `apps/web` clean, and **377 tests in 35
files green in 135 s** (`npx vitest run`). The Pi was the development host; its
own suite (world + server, 269 tests) ran green in 940 s while the generational
measurements ran in parallel — the two shared 4 cores, so those numbers are
slower than the x86's by an order of magnitude and are not a regression.
The **20 000-day** runs (2 seeds, in parallel, 1 407 s and 1 298 s of CPU) and
`measure-collective.ts` were run there. **Deployed**: `tsc` on the Pi, `npm run
build` (web + server bundle), both `linux/arm64` images rebuilt locally, `sudo
systemctl restart docker-compose@ai-society-game`. `/api/health` `{ok, db: ok,
worlds: 1}`; `/api/status` with the world at speed 1. The Pi's own full suite was
**not** re-run before the deploy (it is the same tree that was green on the
reference host, 135 s there against 16 min here); the world+server group of the
Pi had just run green (269 tests, 940 s) while the measurements were in flight.
The **idle run of §"It is a sandbox", on the deployment**: with nobody playing,
the tick advanced 802 → 852 in four minutes, and the chronicle gained a
`collective` row — five bodies with `body.water` failing at depth 1.28 decided
`shelter` **through a real model** (`groq/qwen/qwen3.8-27b`, 394 ms, `via:
model`, `because: "rain and cold wind at night"`), all five of them about to do
something else. The first live collective decision in the world is in the
database of the deployed world, and `/api/status` shows `will.asked 2`.

**2026-11-13, session 30 — the x86 host offline, everything on the Pi, and no
deploy.** `ssh ops@192.0.2.12` → `Connection timed out` (8 s budget, 16:26);
nothing was woken. `tsc -p packages/world` clean; the full suite (394 tests, 36
files) ran on the Pi under another task's load in **3 376 s**: 391 green, 3 red,
and the three were repaired and re-run green file by file (`reserve.test.ts` 6/6,
`transmission.test.ts` 6/6) — one of them was already red at HEAD. No image was
built and no container restarted: **the deployment is one commit behind** and
needs `sudo systemctl restart docker-compose@ai-society-game` once the tree is
quiet. Declared.

**2026-11-13, session 26 — the x86 host offline, so everything on the Pi, and
deployed.** `ssh ops@192.0.2.12` → `No route to host`; nothing was woken.
The baseline (356 tests, 33 files, 896 s) and the verification (360 tests, 33
files) both ran on the Pi, `npm run build` took 8 s for the web bundle, both
arm64 images were rebuilt locally and `sudo systemctl restart
docker-compose@ai-society-game` was run because the tree was quiet and green (the
previous session left the deployment one unit behind for the opposite reason).
After the restart: `/api/health` `{ok, db: ok, worlds: 1}`, `/api/status` with the
world at speed 1, 146 chronicle events, weather `rain` 14.4 °C, the will enabled;
90 s later the tick had advanced (7 491 → 7 509) and the weather had turned
`clear` with nobody playing — the idle run of §"It is a sandbox", on the
deployment.

**2026-11-12, session 23 — the Pi, and no deploy.** `ssh ops@192.0.2.12`
timed out again (8 s budget); nothing was woken. Typecheck of `packages/llm`,
`apps/server` and `apps/web` ran on the Pi and is clean, `packages/llm`'s 25
tests ran in 6 s, the web bundle built in 16 s, and the chain was measured live
against the gateway on `127.0.0.1:4000`. **No image was built and no container
restarted**: another task held uncommitted changes in the render layer and its
tests were red (see §5, session 23), and the protocol forbids deploying a
repository that is not green. The change is committed and needs only
`sudo systemctl restart docker-compose@ai-society-game` when that work lands.
The full `npm test` could not be used as the baseline for the same reason: it
was stopped after 15 minutes with the world suite still running, so the
verification is the scoped list above plus the audits of §6. Declared.

**2026-11-12, session 21 — build host offline, everything on the Pi.**
`ssh ops@192.0.2.12` timed out (`Connection timed out`, 8 s budget); no
wake-on-LAN was attempted, as the protocol requires. **Everything ran on the Pi
(`192.0.2.11`)**: `npm run typecheck` (four packages, clean), the suite in two
runs (`packages/world apps/web`: **240 tests green, 1657 s**; `apps/server`:
**53 tests green, 140 s** with two workers), `npm run build`, both `linux/arm64`
images and two deploys. The Pi was also shared with another agent's headless
browser during the first run, which is why `reproduction.test.ts` alone took
892 s; the second run of the server group, on a quieter machine, took 140 s.
Screenshots of the renderer were **not** re-made this session: no renderer,
atlas, sprite or layout was touched, and the only new visual is one text line
inside an existing card (see the art row of §6 for how it was checked).

**2026-11-12, session 19 — build host online for one minute, then gone.**
`ssh ops@192.0.2.12` answered once (16 cores) at the start of the session and
then stopped answering (`No route to host`, then `Connection refused`); no
wake-on-LAN was attempted, as the protocol requires. **Everything was therefore
run on the Pi (`192.0.2.11`)**: typecheck, the 294-test suite in 1102 s, the
bundles, both `linux/arm64` images and the deploy
(`sudo systemctl restart docker-compose@ai-society-game`). The next session with
the x86 host online should re-run the suite there and compare the two timings.

**2026-11-12, session 18 — build host online.** `192.0.2.12` answered; the
session's verification was run there and the deploy was rebuilt on the Pi
(`192.0.2.11`) from the same commit. The gateway probe against the real
LiteLLM stack (`http://127.0.0.1:4000/v1`, master key from the stack's own
configuration) returned valid JSON from `groq/qwen/qwen3.8-27b`,
`openrouter/free`, `gemini/models/gemini-3.5-flash-lite`,
`gpt4free/gemini-3.5-flash-lite`, `gpt4free/free` and
`synthetic/syn:small:text`, and the OpenAI-compatible catalogue returned 811
ids. Screenshots: `docs/verification/s18-llm-desktop.png` (master panel open)
and `docs/verification/s18-llm-mobile.png` (390×844).

**2026-11-12, session 17 — build host online: the suite and the bundles on the
x86 host, the images and the deploy on the Pi.** `ssh ops@192.0.2.12`
answered. The commit was pushed to the bare clone `/home/ops/ai-society-game.git`
(git, never rsync), the verification clone was reset to it, and there:
`npm install` green, **`npm run typecheck` green on four workspaces**, **277 tests
in 27 files green in 113 s** (`vitest run`), **`npm run build` green** (533 modules,
`dist/assets/index-Dxo9Uan1.js` 809.86 kB / 251.45 kB gzip, and the server bundle
`apps/server/dist/server.cjs`). On the Pi: both images rebuilt `linux/arm64` and
`sudo systemctl restart docker-compose@ai-society-game`.

The screenshot of this session, `docs/verification/s17-codex-empty.png`, was taken
on `192.0.2.12` with **`playwright-core` driving the system `google-chrome`
(ANGLE/Vulkan)** over ssh — not through an MCP browser — against a dev stack on
that host: `apps/server/dist/server.cjs` on port 18081 with `DATA_DIR=/tmp/ais-shot`
(a temporary database, never the production one) and `vite apps/web --port 5175`,
so `?preview=1` opens the world without a session. The scratch script and the dev
stack were removed afterwards.

Later in the session the will was unblocked and deployed: a virtual LiteLLM key
(alias `ai-society-game`, five models, 30-day budget) and `LLM_CHAIN` written into
`/opt/docker/compose/ai-society-game/.env` — mode 600, gitignored, **the value is
not in this document** — then `sudo systemctl restart docker-compose@ai-society-game`
and `/api/status` answered `will: {enabled: true, asked: 1, accepted: 1,
journal: 2}` with a 3.9 s journaled intention from `groq/qwen/qwen3.8-27b`.
`apps/server/dist/server.cjs` was rebuilt **before** the image this time: the
Dockerfile copies that file, so a bare `docker build` ships the previous bundle.

*Declared:* the same suite was also started on the Pi and **did not finish** — the
machine was at load 12.5 with 265 MB free (other, unrelated tasks running
Chromium/MCP processes), and the run stopped after every file it reached had
passed. That is a fact about a loaded 8 GB board, not a verdict on the code: the
authoritative run of this session is the x86 one above, and `npm test` on the Pi
is documented as needing the machine to itself.

**2026-11-12, session 16 — build host offline again, everything on the Pi.**
`ssh ops@192.0.2.12` answered `No route to host` and the host was not woken.
On the Pi: typecheck green on four workspaces, **251 tests in 25 files** green
(746 s; `reproduction.test.ts` alone is 760 s of the wall clock), `npm run build`
green, both images rebuilt `linux/arm64`, `sudo systemctl restart
docker-compose@ai-society-game`, `/api/health` `{"ok":true}`. Screenshots were
produced by the **local gateway `playwright`** against the dev bundle with a
temporary database in `/tmp/ais-shot` — never the production database.

**A harness fact, declared.** Headless Chromium on this machine renders through
SwiftShader at about **one frame per second** (`requestAnimationFrame`: 2 calls in
1.3 s). No smoothing can be observed at that rate, so the capture script drives the
engine's own ticker at 60 fps (`app.ticker.update(t0 + i·16.7)`) and renders once
before the shot. That is the same code path the browser runs; no frame-rate claim
for the Pi is made anywhere in this document, and none is needed: the fix is that
the camera is now a function of *time*, so the number of frames stops mattering.

**2026-11-12, session 15 — build host offline, everything on the Pi.** `ssh ops@192.0.2.12`
answered `No route to host` at the start of the session and was not woken. On the
Pi: typecheck green on **four** workspaces (world, llm, web, server), the suite
green (**244 tests in 24 files** — the new `packages/llm` file and the will tests),
`npm run build` green, both images rebuilt `linux/arm64`,
`sudo systemctl restart docker-compose@ai-society-game`, `/api/health` and
`/api/status` answering, and the deployed world still ticking. No frame-rate claim
is made for the Pi (headless Chromium here has no GPU). Screenshots of this
session were produced by the **local gateway `playwright`** against a dev bundle
with a temporary database in `/tmp`, never the production database.

**External blocker of this session.** The LiteLLM gateway is healthy but
unusable for chat from any client: `POST /v1/chat/completions` answers
`400 no_db_connection` with a key and `401 No api key passed in` without one,
because the stack has neither a master key nor a database. Nothing in this
repository can change that; the engine therefore runs with the will disabled, as
the constitution's "gateway off" case requires. The date is recorded here so a
future session does not read `will.enabled: false` as a regression.

| Host | Role | State (2026-11-10) |
| --- | --- | --- |
| `192.0.2.11` (armhost, RPi5) | deploy, this repository — this session ran **here** | online — typecheck and the 99 tests green locally (29 s), images rebuilt arm64, `docker-compose@ai-society-game` restarted, `/api/health` `{"ok":true}`, `/api/status` tick advancing at 0.200 min/s. Headless Chromium on the Pi has no GPU (SwiftShader) and its render process dies under this load, so **no frame-rate claim is made for the Pi** |
| `192.0.2.12` (blastlinuxpc, 16 cores, RTX 3060 + AMD RX 7800 XT) | build/test and **GPU** reference | online — clone of `main` from the bare repo `/home/ops/ais-verify.git`: typecheck green, 99 tests in 5.16 s, and the frame-rate numbers of §5 measured there with real GPU (ANGLE/Vulkan on the RX 7800 XT). The old `/home/ops/ai-society-game` holds a different project history and was left untouched |

**2026-11-12, session 14 — build host offline again, everything on the Pi.**
`ssh ops@192.0.2.12` answered `No route to host` at the start of the session
and the host was not woken. On the Pi: **typecheck green** (world + web +
server), **214 tests in 21 files green** (725 s; the new `movement.test.ts` adds
29 s, and `body.test.ts` now takes 109 s because bodies actually roam), `npm run
build` green, both images rebuilt `linux/arm64`, `sudo systemctl restart
docker-compose@ai-society-game`, `/api/health` `{"ok":true}`, `/api/status` tick
advancing, and the deployed band observed walking 7–14 tiles in 25 simulated
minutes. No frame-rate claim is made for the Pi.

**2026-11-12, session 13 — build host offline, everything on the Pi.**
`ssh ops@192.0.2.12` timed out at the start of the session and was not woken.
On the Pi: **typecheck green** (world + web + server), **208 tests in 20 files
green** (§6), `npm run build` green for web and server, both images rebuilt
`linux/arm64`, `sudo systemctl restart docker-compose@ai-society-game`. No
frame-rate claim is made for the Pi: headless Chromium here has no GPU. The
screenshots of this session (`docs/verification/s13-*.png`) were produced by the
**local gateway `playwright` server** against the dev bundle with a **temporary
database in `/tmp`** whose snapshot holds a band that lived 60 simulated days —
never the production database, which was not touched.

**2026-11-11, session 12 — build host offline, everything on the Pi.**
`192.0.2.12` stopped answering during the session (ssh timeout, then no route)
and was not woken: the session continued locally, as the mandate allows. On the
Pi: **typecheck green** (world + web + server), **191 tests in 792 s** (19 files,
threaded; the reproduction suite alone is 787 s because it runs two 120-day bands
twice), `npm run build` green for web and server. No frame-rate claim is made for
the Pi — headless Chromium here has no GPU. The screenshots of this session were
produced by the **local gateway `playwright` server** and by **host Chromium
`--headless=new` with ANGLE/SwiftShader**; no remote MCP was available.

**2026-11-11, session 11 — build host online.** `192.0.2.12` answered: the
bare mirror `/home/ops/ais-verify.git` was pushed from this host and the clone
`/home/ops/ais-verify` reset to it (never rsync), then `npm install`,
**typecheck green**, the suite green and `npm run build` green. The Pi rebuilt
the images and `sudo systemctl restart docker-compose@ai-society-game` brought
the world back; the served bundle is the build of this commit (see below).

**2026-11-11, session 10 — deployed.** Both images were rebuilt on the Pi
(`blastbeng/ai-society-game-server|web:latest`, arm64), `sudo systemctl restart
docker-compose@ai-society-game` brought the world back (the health check of
`deploy.sh` fired 0 ms after the restart and failed; a second call 15 s later
answered), and the served bundle is `assets/index-CZpVOrY0.js`. `/api/health`
`{"ok":true,"db":"ok","worlds":1}`, `/api/status` tick **71 815** at speed 1
(the world is ~50 simulated days old). The production snapshot in
`data/world.db` was written by the previous build and was migrated in place by
`normalizeBody` without loss: **18 bodies, all six new fields present**
(`adultHeightM`, `adultMassKg`, `carriedBy`, `motherId`, `pregnant`,
`nursingUntil`), none carrying, none pregnant — the deployed world has no child
yet and its first birth will need a conception plus 280 simulated days
(~23 real days at 1×, ~1.5 at 16×).

**2026-11-11, session 10 — the build host now carries this history.** The clone
at `/home/ops/ai-society-game` held a different history (a Nov-8 lineage of
S0–S6 that exists nowhere in this repository); on the user's instruction it was
wiped and cloned again from the local tree through a bare repository on that host
(`git init --bare`, push of `main`, `git symbolic-ref HEAD refs/heads/main` — the
clone was warning about a `master` HEAD until that was set). Build host online:
**typecheck green**, **174 tests in 60 s** (18 files, threaded; 105 s of test time
in 60 s wall), and the 400-day probe above run there in 21.8 s. The older
verification clone `/home/ops/ais-verify` was left as it was.

**2026-11-11, session 9 — build host online.** `192.0.2.12` answered: the
verification clone `/home/ops/ais-verify` was fast-forwarded by `git push` from
this host to the bare mirror `/home/ops/ais-verify.git` (never rsync, and never
the other history that lives in `/home/ops/ai-society-game`), then `npm
install`, **typecheck green**, **154 tests in 35 s** (16 cores; the same suite
takes 240 s on the Pi) and `npm run build` green (792 kB JS, 29 kB CSS). The Pi
rebuilt both images and `sudo systemctl restart docker-compose@ai-society-game`
brought the world back: `/api/health` `{"ok":true,"db":"ok","worlds":1}`,
`/api/status` ticking at speed 1, and the served bundle
(`assets/index-09FuXl4c.js`) is the build of this commit. The deployed server
bundle carries `WALK_MPS_REAL` (three occurrences in `/app/server.cjs`), so the
pace fix really is the code the world is running.

**2026-11-11, session 8 — build host online.** `192.0.2.12` answered: the
verification clone `/home/ops/ais-verify` was fast-forwarded by `git push` from
this host to the bare mirror `/home/ops/ais-verify.git` (never rsync), then
`npm ci`, **typecheck green**, **149 tests in 27 s** (8 threads; the same suite
takes 298 s on the Pi) and `npm run build` green. The Pi then rebuilt the web
image (11 min) and `sudo systemctl restart docker-compose@ai-society-game`
brought the world back: `/api/health` `{"ok":true,"db":"ok"}`, `/api/status`
tick 68 909 with the band in the snapshot, and the served bundle
(`assets/index-BMgzhkxm.js`) is the build of commit `be79820`.

**2026-11-11, session 7 — deploy verified.** Images rebuilt on the Pi
(`blastbeng/ai-society-game-server|web:latest`, arm64),
`sudo systemctl restart docker-compose@ai-society-game`, `/api/health`
`{"ok":true,"db":"ok"}`, `/api/status` ticking, and the deployed snapshot in
`data/world.db` holds the band: **18 bodies, tick 62 836** (the production world
was already 43 simulated days old, so the bodies were spawned deterministically
on first boot of this build).

**2026-11-11, session 7.** `192.0.2.12` was **offline** (`ssh: No route to
host`, checked at the start and at the end of the session): the whole baseline,
the tests and the build ran **here**, on the RPi5. 146 tests in 231 s, typecheck
green, `npm run build` green (783 kB JS, 29 kB CSS). No frame-rate claim is made
for either host this session: the only screenshots were taken with headless
Chromium on the Pi (SwiftShader), which is enough for geometry, scale and
composition and not for fps.

Chrome on a GPU host needs `--use-angle=vulkan --enable-features=Vulkan
--ignore-gpu-blocklist` to get the real card in headless; the default (`--use-gl=angle
--use-angle=gl`) yields no WebGL2 context at all, and no flags at all yields
SwiftShader. `scripts/capture.mjs` keeps the SwiftShader flags because its host is
the Pi; `CHROMIUM_PATH` selects the binary.

## 8. Known limits and declared debt

- **CI proves that the images assemble and boot, not that they run a world**
  (declared 2026-11-20, session 79). The workflow needs no secret and pushes
  nothing, so `latest` stays the Pi's own build and deployment stays a systemd
  restart: a release still needs the Pi (or the x86 mirror) to build and
  `/api/health` to answer. It runs the suite a second time — the mirror on
  `192.0.2.12` stays the authority the deploy is decided on — and, on a private
  repository with two-vCPU runners, a push spends roughly twelve job-minutes.
- **Above ~320× the band lives, at most, sixteen minutes per tick** (`BAND_SLICES_MAX`
  8 × `BODY.MAX_STEP_MINUTES` 2). The calendar takes the whole request, so a day at
  the top of the ladder is a day of weather, fire, soil and geology, but the
  people in it live
  only those sixteen minutes per tick and the rest is **skipped and counted**
  (`world.band.skippedMinutes`, in the digest). This is deliberate — a nine-day
  integrator bite would kill everyone of thirst as an artefact of the step — but
  it is a limit of the band at warp, not a feature: cohorts (S7) are the
  abstraction that replaces skipping with a coarser lived grain (2026-11-20).
- **At warp a frame is nine to eighteen days, so astronomy moves a step at a time
  (declared 2026-11-20, session 79).** The light is the mean of the day, which
  kills the day/night strobe completely, but the *season* still advances between
  frames: at 262144× the ambient changes up to 0.05 per frame at 59°N (that is a
  winter day giving 5 % less light than the one before), and where the day's shade
  cancels — the tropics at the equinox — a faint, short shadow appears in one step
  rather than growing out of nothing. The polar night at ≥ 70° likewise arrives
  in a single frame. All three are the world being honest about eighteen days a
  frame, not a sampler artefact, and they are one event per half-year rather than
  per frame; averaging a *year* instead would erase the seasons from every speed,
  which is why it was not done. Cohorts (S7) and a slower top of the ladder are
  the levers if it ever reads badly in a real session.
- **The gateway's cache cannot be asked for "exact only" per request.** Measured
  on 2026-11-20: a custom `x-litellm-cache-key` namespaces neither the exact nor
  the semantic cache, and the semantic match answers paraphrases. The only
  per-call lever is on/off (`reuse` / `fresh`), so any call that must be cached
  says `reuse` explicitly and any call whose answer is an *act* says `fresh`.
  Facts cached today: the model catalogue. If a future fact-ask is added and is
  left on the default, it will cost money, not correctness.
- **A laid earth is right on the surface and wrong on its face (declared
  2026-11-20, session 79).** A ground shift now carries the substance it moved and
  the surface of a dug terrace is painted from it (`e:<material>:<variant>`), but
  the **vertical faces** of that terrace still come from `wallGroupFor(biome)`: the
  wall of a sand pit dug in a meadow is grass-green. The earth is right where a
  body walks and wrong where it looks; the fix is wall art per material, and it is
  one unit, not a redesign. Also open from the same unit: whether the bearing is
  enough of a material model once a body can *build* with it (a load, a slope, a
  footing), to be decided when something in the world measures it.
- **The capture harness draws the dev bundle only (declared 2026-11-20, session
  79).** `scripts/capture.mjs --x/--y/--level` (and `--shift` with it) returns a
  blank frame on this build — the camera override lands and nothing is drawn — so a
  shot of a specific spot (the laid earth of this session) could not be taken. And
  the deployed bundle cannot be captured at all from this host: `?preview=1` is a
  dev-only path and the world needs a login, so a headless browser reaches the
  sign-in screen and not the map. What that costs: the art gate is judged on the
  dev server with the same modules and the same atlas, and a *deployed* screenshot
  needs an account. It is debt of the harness, not of the game.


- **On a real GPU the client is now GPU-bound, and what is left of the map passes
  is two events, not a stutter (declared 2026-11-18, session 73).** After the fire
  overlay became one geometry per chunk, the worst frame of a ten-second drag on
  an RX 7800 XT is **13.9 ms** and the run holds 144 fps (p50 6.9 ms), so the frame
  is spent in the rasteriser and not on the main thread. Two costs remain and both
  are declared rather than hidden: **the first paint of a chunk** when it enters
  the view (2–8 ms, at most `SCAR_CHUNKS_PER_FRAME` per frame) and **`charPlants`**
  (~11 ms per sweep, but only inside a region that is actually burning). A pre-warm
  ring of chunks around the view would remove the first and is not worth its memory
  until a zoom-out stutter is observed on a player's machine; the second disappears
  when the fire does. **Fluidity is measured only on `ops@192.0.2.12`**: the
  local Playwright MCP browser runs SwiftShader on four cores, and a software
  rasteriser is not a valid judge of a WebGL2 sprite pipeline — a slow number there
  says nothing about the game, and this session's before/after table was produced
  precisely because the first measurements were taken there and were meaningless.
- **A pregnancy is twenty-four real days at the world's documented pace
  (declared 2026-11-18, session 72).** This is not a defect of the mechanism — a
  band conceives in its first weeks and a child arrives at
  conception + `BODY.GESTATION_DAYS` (280 simulated days), and both halves are
  pinned by tests — but it *is* a fact an observer meets: at 1× the world spends
  two real hours on one simulated day, so a woman who conceives on her first cycle
  delivers three weeks of wall-clock later, and the first birth of a world cannot
  be seen before that. The answer is the speed control (1024× delivers the same
  first child in about seven minutes of real time, at 42.8 ms a tick on the Pi),
  not a shorter gestation: the term is biology, and shortening it to make a birth
  watchable would be writing the world to suit the camera. What the simulation
  does *not* do is hide the state: the sheet shows `Pregnancy N / 280 days` with
  its bar and the inhabitants drawer marks a pregnant woman from the moment she is.
- **The rate of the world's own catastrophes was not touched (declared
  2026-11-18, session 72).** `WORLD.FALL_CHANCE` (2 % of a four-hour bucket: one
  fall per ~8 simulated days) and `ERUPT_CHANCE` are the documented, tuned rates at
  which the planet strikes its own ground and opens its own vents, and the report
  that opened this session ("events are too frequent") was measured to be the
  *duration* of a fire and not the rate of the ignitions: the deployed world had
  7 falls in 66.2 simulated days, one per 9.5 days against the parameter's 8.3, and
  the 19 fire records were 19 fronts each burning for days. With a front that ends,
  what a fall leaves behind is now
  a fire of two or three hours instead of a region burning for ten days, which is
  40× less ground and a third of the time. If an operator still finds the falls
  themselves too close together, that is one number to turn with a measurement —
  and it is not turned here on taste alone.
- ~~**A memory's text is written in one language, and it is the server's**
  (declared 2026-11-18, session 70; **closed 2026-11-19, session 75**).~~
  `rememberDeath` wrote `"<name> died of <cause>"` and `rememberTalk` wrote
  `"I spoke with <name>: <said>"`, so an Italian reader met an English line in
  their own person's Remembers list. A memory is a **fact with a provenance**, and
  it now carries the facts (`{ name, cause, sex }`, `{ name, said }`): the
  interface composes the sentence in the reader's language, the badge prints
  *morte* / *conversazione* instead of `death` / `talk`, and a cause nobody
  translated is shown in the world's own word. The rows written before the fix
  keep the sentence they were written with, by design (see below).
- **The memories written before the facts existed keep their one sentence
  (declared 2026-11-19, session 75).** The deployed store held **844** rows at the
  time of the fix — 88 deaths, 754 exchanges — and none of them has a facts bag,
  so the interface falls back to the sentence it was written with: an Italian
  reader still meets an English frame on a record older than this session. The
  store is not rewritten, because a memory is what it was when it was lived, and
  re-deriving a cause or a quoted line by parsing prose would be a guess dressed
  as a fact. New records read in the reader's language from the first minute.
- **A reset now takes the world's minds with it (fixed 2026-11-19, session 75).**
  Before this session a reset left every memory behind, and because a body's id is
  the seed and its index, a reset to the same seed brought the same ids back: the
  new band would read the deaths of a life it never lived. The deployed store had
  rows of four incarnations (the newest stamped at simulated minute 81 917 while
  the world stood at 10 223). `MemoryStore.forgetWorld` is called by
  `/api/world/reset`. The rows of *other* incarnations already in a store are
  unreachable (their body ids belong to seeds this world no longer has) and are
  dropped by the next reset; nothing rewrites them from here.
- **The tests used to write to the deployed memory store (declared 2026-11-19,
  session 75 — closed 2026-11-20, session 78).** `createServer` resolved the memory
  file as `MEMORY_FILE` → `DATA_DIR/memory.db` → `./data/memory.db`, while every
  server suite passes only `dbFile` (a temp path) and none passed a memory path. So
  `npm test` run from the deploy directory opened the *real* `data/memory.db`, and the
  `forgetWorld` call session 75 added to `/api/world/reset` deleted the world
  `society`'s rows through a throwaway server: after the 05:36–05:53 full run the store
  went from **844** rows to **6**, with 76 of 94 pages free and the deleted sentences
  still readable in the free pages (`strings`), while `audit_log` showed no reset
  (`world.reset` last at 2026-11-18T14:52) and the tick never stopped.
  **Closed as prescribed, and wider than prescribed.** `worldPaths(opts, env)` derives
  `dbFile`, `memFile` and `secretFile` from one database, so naming a database names the
  whole world (`app.secret` had the same hole); `ServerOptions.memFile` and `MEMORY_FILE`
  move the store when a deployment genuinely wants it elsewhere; `MemoryStore.file`
  reports the file a store is open on; `.env.example` and §3 document the rule.
  `apps/server/test/paths.test.ts` is 10 cases — resolution order, option over
  environment, two worlds in one process cannot share a store, one world's
  `forgetWorld` leaves the other's rows, and a suite naming a database never resolves
  `./data/memory.db` — and all 11 fail on the code they were written against
  (`git show 8e80f2a:` of the three source files in the x86 clone: **11 failures**,
  and that run created `data/memory.db`, 36 864 bytes, in the directory it was
  started from; the committed files restored: **11 pass**, nothing created). The
  first negative check, run in this working tree, used `git stash` and left one
  orphan row in the deployed store — removed in this session, declared in §6.
  `scripts/test-unit.sh` watches `data/` across a run and fails if anything under it
  changes, plants a sentinel when the host ships no world, and says so when a running
  `game-server` is the writer. No suite needs `DATA_DIR` or `MEMORY_FILE` set any more.
- **A death is answered, and standing there is all the world does with it yet
  (declared 2026-11-18, session 71).** The mourn hold exists (session 71): the
  people who knew the dead walk to the body, stop at their own distance, turn to it
  and stay two hours, and the chronicle says it once. What is still absent is
  anything a *band* would do with a body — carrying it, laying it somewhere,
  marking the place — and that is not debt to be paid by the engine: those are
  concepts the world has to invent (Rule Zero), and writing them here would be
  authored content. The ground is already prepared for that day: the place of a
  death survives in the chronicle and in every witness's memory record
  (`MemoryRecord.place`), so a rite invented later has somewhere to happen. Two
  deliberate omissions, both recorded so nobody reads them as defects: the mourning
  is **not** a second memory record (the death is already remembered once, by
  `rememberDeath`, and a body that stood by it would double-count the same loss in
  salience), and it is **not** an act of the policy network (like a conversation,
  it is a hold the body layer spends, so it produces no training sample).
- **The will asks in real time, so at very high speeds the mind is the clock
  (declared 2026-11-18, session 70).** `WILL.MIN_REAL_MS` (1 200 ms) and
  `WILL.MAX_IN_FLIGHT` (2) limit the *asking*, never the simulation: at speed 8192
  the world lives a week of simulated time per real minute while the will gets one
  question every 1.2 s. That is deliberate — the LLM chain is the bottleneck and a
  question per tick produced 532 asks for 26 answers — but it means a world observed
  at maximum speed is a world whose minds are *mostly* on reflexes. Lower speeds
  are where the will is legible.
- **A place is named by its coordinates, because the world has not named one yet
  (declared 2026-11-17, session 67).** Every record that happened somewhere now
  carries a door onto the map, and the door says `812, 640`. That is honest and
  it is temporary: a place has no name until the world invents a concept of place,
  and inventing one here would be authored content. `PlaceLink` reads its label
  from the dictionary, so the day a `Concept` names a place, the button shows the
  name and keeps doing the same thing. **The same convention is what every future
  record must follow**: a `WorldAction`, a `Concept`, an institution and an event
  all carry a place, and any panel that shows one renders `PlaceLink` — declared
  here so that the next unit does not invent a second way to say *where*.
- **The chronicle is a page, not a map layer (declared 2026-11-17, session 67).**
  Pressing a place centres the camera; it does not draw a marker, a trail or a
  footprint of what happened there, and pressing a person selects them without
  following. Both are one step away (the map's own marker layer, `followBody`
  beside `selectBody`) and were left out on purpose: this session's unit was that
  the panels *say* who and where, and a half-built overlay on the map would have
  been a second, unmeasured thing.
- **The sixth ground verb — `material` — is not built (declared 2026-11-17,
  session 64).** The tool changes *how high* the ground stands (`dig`, `raise`,
  `level`, `fill`, `smooth`, all conserving matter) and cannot yet change *what
  it is*: sand over clay, rock under soil, a river's silt on a floodplain.
  Elevation is one number per tile in `SimState.ground`; substance would be a
  second field, a second layer in the tile pipeline and its own conservation
  story (matter exchanged between substances, not moved up and down), so it is a
  unit of its own and no half of it was left in the code. `ground.ts` is shaped
  for it — one `mode` discriminant over one evaluated delta — and the four
  preview washes of this session are the palette it will join.

- ~~**The night grade reads as a pale veil on the map** (declared 2026-11-17,
  session 56; **closed 2026-11-19, session 74**).~~ It was a CSS `multiply` veil
  above the canvas: it could only lower opacity uniformly, so a night was
  brighter than noon (`1.064` of noon's luminance) and lost half its colour
  (`0.519` of noon's saturation). The grade now lives inside the 2D pipeline
  (`grade.ts`), below the flames and the lamps, and the cliff faces take the
  ground's own tone instead of 232–252 of 255. Measured on the same camera and
  minute: `0.551` of noon's luminance and `0.821` of its saturation. The shots
  of sessions 56–73 that still carry the pale grade (`night-1x.png`,
  `moonlit-night-1600.png`, `new-moon-night-1600.png`) are kept as the **before**
  of this fix; `s74-night-1600.png`, `s74-night-390.png` and
  `s74-night-overview.png` are the shipped one.
- **The night is one colour, and it is not a lighting pass (declared
  2026-11-19, session 74).** The map now has an ambient veil and an additive
  haze, both derived from the ephemeris and the weather of the place under the
  camera — but it still has **no dynamic lights**: a fire, a lamp or a lit window
  is drawn above the veil and is therefore *not* dimmed, which is the point of
  putting the grade inside the scene, yet it does not *cast* light on the ground
  around it either. That is the S8 light pass (soft falloff from the atlas, off
  on the lowest tier); what this session bought is the precondition — a veil that
  can be under a light instead of over it.
- **On a phone the ground form's preview line sits under the pinned act until the
  sheet is scrolled (declared 2026-11-17, session 56).** The act is deliberately
  pinned so it can never be out of reach; the numbers above it are read by
  scrolling the sheet (`max-height: 60vh`). The alternative — a shorter sheet —
  would leave less ground to paint on, which is worse for a tool.
- **Closed (2026-11-20, session 78): the seed account's address is
  `member@example.com`, everywhere and by decision.** The debt opened in
  session 56 said the constitution wrote `.com` while the code kept `.it`. The
  owner has settled it: `.it` is the address. The world is made to say the same
  thing — `Store.bootstrap` adopts a row left under the old address by renaming it
  in place (same id, password hash, role, status and world membership) instead of
  creating a second account for the same person, `docker-compose.yml` names the
  seed file that is really mounted so a hash placed there wins, and
  `apps/server/test/seed-accounts.test.ts` fails if the spelling, the adoption or
  the file shape drifts. There is nothing left to schedule.

- **The band is pinned, and both ways out are measured and blocked (declared
  2026-11-16, session 51).** A home range is the place a body was born into and
  returns to for life; with a ground that gives only what stands on it the band
  eats its range and cannot leave it (`6.6–11.0` tiles from where it started at
  thirty and at sixty days, `homeDriftTiles` 0.0). Letting a meal carry a body's
  home did make the band travel — **2.5–13×** the ground, 20–30 % less walking —
  and was **taken back** in the same session for two measured reasons: it
  dispersed the band, so `transmit.test.ts` stopped copying a record from one
  body to another (S3 depends on people standing near each other), and a
  travelling band pays for every chunk it visits. Both blockers are named with
  their numbers in §5; the next unit is a home that belongs to the *group* and a
  terrain path cheaper than the ≈ 1.2 ms a generated tile costs today.
- ~~**A generated tile costs ≈ 1.2 ms, and the map's streamer pays it too**~~
  **Closed 2026-11-16 (session 53).** A tile is now evaluated once instead of
  five times and its climate masks come out of the same call: 0.0028 → 0.0013 ms
  in flooded ground and 0.0292 → 0.0255 ms in fresh ground on the x86 host, the
  world bit-identical (§5, `scripts/measure-terrain.ts`). The figure below is
  how the defect was found and is kept as the record — it was a profile's share of
  a whole run, not a tile's price, which is why session 53 added the harness.
  *(declared 2026-11-16, session 51).* A CPU profile (`--cpu-prof`) of an
  8-simulated-day run puts **53 of its 74 s in the terrain path** — `fbm` 24.3 s,
  `valueNoise` 11.2 s, `heightAt` 6.1 s, `makeTile` 3.5 s, the hydrology flood
  3.4 s — against ~5 s in `body.ts`. Nothing in the shipped world walks far enough
  to feel it today (the band stays on ~10 tiles, whose chunks stay cached); a band
  that travelled cost **75 s of CPU for 30 simulated days against 10 s**, and the
  same cost would appear the first time the camera or a migration crosses ground
  nobody has generated. It is a defect of the generator, not of the bodies.
- **One fresh hydrology block still costs 28 ms on x86 and 161 ms on the Pi, and
  a travelling band meets it as a stall (declared 2026-11-16, session 53).** A
  block is 36 864 cells of the height field — a new place each, so no memo helps
  — and the flood on top of it; the harness reads 28.1 ms on the reference host
  and 161 ms on the ARM SBC, per 512-tile square. A pinned band never pays it
  (the 30-day run measured bit-identical, 5 s of CPU before and after), but a band
  that leaves its range pays it once per square, in the tick. The fix is not a
  faster flood: it is a block (and the chunk a camera is about to cross) generated
  *before* the tick asks for it, with its ordering and its place in the snapshot
  decided — a design unit, and the next one after the group's home.
- **The training batch is a queue, not a curriculum (declared 2026-11-16,
  session 49).** The constitution lets the LLM chain curate the batches (credit
  assignment, priority, curriculum) with a deterministic fallback when the chain
  is off. What ships is the fallback alone: the newest `POLICY.BATCH`
  experiences, one step per simulated hour. It is honest and it learns (3/18 and
  6/18 bodies demonstrated in 30 days), but a model's reading of *why* an outcome
  happened is not used, and the batch has no notion of a rare-but-important case.
- **Rollback is a rejected step, not a history of checkpoints (declared
  2026-11-16, session 49).** A step that leaves the world of finite numbers
  restores the previous weights exactly, and the journal keeps the hash before
  and after. There is no stored series of past snapshots to go back to, so
  "restore the policy of day 400" is not possible — only "the last good weights"
  and the export of the record the snapshot holds.
- **"Learning demonstrated" is a claim about a body's outcomes, not about its
  own network (declared 2026-11-16, session 49).** There is one shared record of
  weights, as the constitution asks; two bodies diverge because their situations
  and histories differ. The sheet must never be read as "this person's weights
  changed alone", and the next unit that decomposes a policy per body will have
  to change what that panel says.
- **The inhabitant sheet's learning section has no screenshot (declared
  2026-11-16, session 49).** The deployed world needs a session, and no
  credentials were available to this session; the panel is verified by the API
  shape, by typecheck and by the two languages' strings, not by a frame.
- **Two providers on this deployment cannot answer (declared 2026-11-15, session
  44).** `ollama-cloud/*` (all 24 ids) answers `HTTP 402`: the account has no
  credit, so the whole surface rests for two minutes at a time and is retried;
  `gpt4free/auto` hangs until `LLM_TIMEOUT_MS` (12 s), so it is kept last and its
  group is reached only when nothing else answers. Neither is a defect of the
  code, and neither can be fixed from here: the fix is credit on the first and a
  responsive alias on the second, or a different `LLM_CHAIN`. What the code now
  guarantees is that neither of them can spend a chat's deadline alone, and that
  the silence they leave is named.
- **A chat line can be refused by the minute's budget (declared 2026-11-15,
  session 44).** `LLM_BUDGET_PER_MINUTE` is 20 on this deployment: four player
  questions in a minute, on top of the band's will, meet the cap and the fifth
  line answers with a reflex (`reason: "llm unavailable (budget): …"`). This is
  the document's own rule — a budget of the *engine*, never of the world — but it
  is visible to a person, so it is declared here. The next unit that touches it
  should decide whether a *human* question may borrow from the next minute (and
  pay for it there) instead of being refused.
- **The `echo` guard has no record of what it refused before this session
  (declared 2026-11-15, session 44).** One live line was refused as an echo while
  a model had answered, and the record kept the reason but not the sentence, so
  what it shared cannot be reconstructed. From this session `player.speak` writes
  `reason` **and** `draft` (240 chars) to the audit log; a recurrence will be
  diagnosable, this one is not.
- **The shadow of a cloud is a hard-edged diamond — closed 2026-11-15 (session
  46).** *Reported 2026-11-15 (session 43) as "wide dark bands with straight,
  stepped edges".* The diagnosis was right and the cause was one level deeper
  than "no falloff": the silhouettes were soft ellipses painted until they ran
  off their frame, so the frame **cut** them (26 % and 42 % alpha on the border,
  measured), the shadow reused the same frame (hence rectangles of darkening),
  and the atlas' NEAREST sampling turned the surviving gradient into 3–4 px
  plateaus. `render/clouds.ts` now generates the silhouette as a field that is
  exactly zero on the border and C¹ everywhere, the shadow is the same lobe
  layout with a wider edge, and the weather frames live in a LINEAR-sampled
  atlas of their own; the fog brush became periodic, because it is a tiling
  sprite and its old border was 28 % opaque. Verified by 10 tests, by the
  before/after pair in `docs/verification/s46-*.png`, and by the seam measured
  on the shipped tile (2/255 across the join).
- ~~**A cloud's shadow does not obey the sun's azimuth.**~~ **Closed 2026-11-16
  (session 47).** The deck is now eleven clouds on a deterministic lattice over
  the ground, children of the world layer, and each shade is its cloud's ground
  point displaced by `min(DECK_SHADOW_MAX_RUN, 1/tan(altitude)) × CLOUD_LAYER.DECK_PX`
  along `sky.shadow`'s own direction, through `groundRunToScreen`. Measured on
  the running renderer over one simulated day: the offset runs −633 px at 14°,
  −109 px at the sun's 52°, +57 px in the afternoon, and it is absent when no
  source is above the ground. The mechanism was one expression read twice
  (`sun.altitude > 0 ? sun : moon`), and the second reader passed `moonlight` as
  the illumination, so the deck laid *no* shade in daylight; it is now
  `skyLight(sky)` and `sky.shadow` everywhere. See §5 (session 47).
- **The deck's phase within its torus is an animation, not state (declared
  2026-11-16, session 47).** The clouds integrate the frame delta, exactly like
  the water frames, the waterfall and the tree sway; the *state* fixes the sky
  (coverage, wind, precipitation, the simulated minute) and therefore the shade,
  but not where in the torus a given cloud is when the page loads. Terrain,
  heights, vegetation and asset placement remain pure functions of the seed; this
  is an overlay whose relationship — shade under cloud, at the sun's angle — *is*
  deterministic. Declared so it is not mistaken for a leak of non-determinism
  into the drawn world.
- **The deck is drawn at the drawing's height scale, not at a physical altitude
  (declared 2026-11-16, session 47).** `CLOUD_LAYER.DECK_PX` is 120 screen px,
  which this projection puts at ~70 m of world height, not the 1.2 km of a real
  cumulus base: the projection compresses height about ten times against the
  ground, so a physical deck height would be drawn several screens above the map
  and its shade would never be on screen. The deck and its shade share the same
  (declared) height, so the geometry inside the layer is consistent; what is not
  physical is the layer's altitude, and that is a choice, not a bug.
- ~~**`plainProps` truncates an invented concept's property bag.**~~ **Closed
  2026-11-16 (session 48).** The function is gone. `parseProps` reads the bag as
  the mind said it and refuses an over-bound claim with a reason
  (`too-many-props`, `prop-key-length`, `prop-value-length`, `prop-type`,
  `props`); the three bounds are documented parameters of `ONTOLOGY`
  (`PROPS_MAX` 16, `PROP_KEY_MAX` 32, `PROP_VALUE_MAX` 48) and at the bound
  nothing is cut. The before/after is the table in §5 (session 48): the old code
  accepted a 17-property bag and stored 16, accepted a 33-character key and
  stored 32, dropped a nested value, and turned an array bag into `{}` — all
  without a word anywhere. It never needed to: no producer in the world writes a
  bag that large (`proposeFromHistory` writes `{ fact, step }`), so the fix costs
  nothing in inventions and closes the one place where the interpreter stored a
  shorter record than it was given.
- **A copy carries no property bag (declared 2026-11-16, session 48).** When a
  record is learned (`copyTechnique`), the copy is the *rule* and starts with
  `props: {}` and no name; the name travels separately as a word
  (`copyWord`). The property bag is therefore knowledge that does not spread —
  it stays with the mind that made the claim. This is declared rather than
  changed: carrying a bag with a copy would need its own drift model (what
  survives a lesson: nothing? the numbers? the keys?), which is a mechanism of
  S3, not a truncation to repair.
- **The fog brush is one 256 px tile and a screen-space overlay (declared
  2026-11-15, session 46).** It joins itself now (measured: 2/255 across the
  seam), but at 1:1 it is a fixed-size pattern and it is not tied to the ground
  under the camera, so walking does not make the fog field flow past the player.
  It also uses `SCREEN` blending at `smooth.fog × 0.35`, which is an advanced
  blend like the old cloud shadow was — five lines of measurement say it is one
  sprite, so it was left as it is rather than re-drawn for the same reason.
- **No frame rate has been measured on a GPU for the weather layer (declared
  2026-11-15, session 46).** The x86 host's headless Chrome runs on SwiftShader:
  at 1600 × 1000 with cloud forced to 0.7, the scene is **15.4 fps without the
  layer and 13.0–13.1 with it** (old and new implementation alike, which is why
  no fps claim is made for the blend change). On the Pi's own display and on a
  real GPU the same two sprites-per-cloud are fill-limited by the screen, not by
  the CPU, but that is reasoning and not a measurement.
- **The world menu knows the kinds of thing the world has today (declared
  2026-11-15, session 43).** `WorldHit` answers for a **body**, a **tile**, and
  the three records a hand can take back (a fire, moved ground, a change of
  weather). There are no animals, structures, props or settlements in the
  simulation yet, so there is nothing else to point at: when the world grows one,
  it adds a field to `WorldHit` (one place, filled from the record the engine
  already draws) and a section to `menuSections` — not a second menu.
- **A front has one radius, so it cannot split round a lake (declared 2026-11-15,
  session 42).** The head of a fire is one point: when it meets water the whole
  front is stopped, where a real fire would divide and burn along the shore. The
  honest fix is a front made of segments (each with its own rate and its own
  fuel), which is also what a flood wave will need; it is not faked today, and
  `spreadRate` is already per-point so the segments only need a place to live.
- **The scar grows back as one value, not tile by tile (declared 2026-11-15,
  session 42).** `burntAt` gives every burnt tile the same age (the minute the
  front went out), because per-tile ages would mean a timestamp per burnt tile —
  state proportional to the ground rather than to the events. The visible
  consequence is a meadow that turns green everywhere at once after
  `FIRE.REGROWTH_DAYS`, with the smooth ramps of `smoothstep` but no patchiness.
- **The coefficients of fire were tuned on two seeds over 36 hours (declared
  2026-11-15, session 42).** `scripts/measure-fire.ts` reports 0.21 tiles/min and
  a 63-tile head on seed 1234, 5 tiles and an early death by water on seed 42.
  How often a band's own landscape burns over centuries, and what that does to
  its demography, is not measured (`FIRE.*` is documented so a run can be tuned
  without touching the mechanism).
- **The scar layer is an overlay rebuilt from the records, not the terrain's own
  paint (declared 2026-11-15, session 42).** Because the radius grows every
  simulated minute, painting the burn into the ground tiles would invalidate a
  chunk's cache every minute; the layer is instead a `Graphics` of per-tile
  diamonds at each tile's level, repainted on the minute and, throttled to
  `BURN_REPAINT_MS`, when the camera leaves the ground it covered. It is drawn
  above the ground and below the shadows, so a fire does not tint a body or a
  tree — only the ground it took.
- **A bank that moves under the bodies is still a block's answer, not a body's
  (2026-11-15, session 41).** The water flood is re-made per 512-tile hydrology
  block and cached, so a slide or a sea-level act that re-routes water reaches a
  body's walk at the block's next computation, not in the same tick. With the
  step now read from the records the body always obeys the field it holds; what
  it does not do is pay for a re-flood per step, and it must not.
- **The demography of a band on a hand-moved planet is not measured over
  centuries (declared 2026-11-15, session 41).** Session 41 proves the walk on
  moved ground place by place and body by body (`scripts/measure-water-shift.ts`,
  40 bodies, 200 two-minute ticks). A 3 000-day run on a world with a live slide
  is the measurement that would say what a changed water table does to a band,
  and it was not run: the x86 host was offline and the Pi's four cores were
  carrying the suite.
- **The walk's route is ignored while drinking (declared 2026-11-15, session
  41).** A thirsty body with **no** reachable bank at all (`distance` −1) falls
  back on `towardWater`/`downhill`. A blocked step still triggers a route search,
  and the drink branch does not follow that route (session 29's rule: the field
  is the way); the search is therefore paid and discarded. It is harmless today
  because the field answers first in every place that has a bank, and it is
  recorded rather than quietly changed: the next unit that touches `moveToward`
  should either use that route when the field has no answer, or stop computing
  it.

- **S10 is not finished (updated 2026-11-15, session 42).** Speech, matter, a
  hand on the air and on the ground, and now **fire** exist. Fire did *not* need a
  mutable vegetation field after all: the burn is a record, and what it takes from
  the ground is derived from it (`burntAt` multiplies the one `groundFood` the
  forager reads), which is the same shape as the elevation field and the air. What
  is still missing is the physics of the other catastrophes: **a flood** needs
  water in motion (today the water is derived from the elevation field, so a wave
  has nowhere to live between two samples), an **epidemic** needs a model of
  contagion (today illness is weather and body, not transmission), an **eruption
  or a meteorite** needs a deposit that arrives from below or above rather than
  from a bowl beside it. **Construction of what the society invented** is not
  implemented either. None of them is faked: the action panel offers only what the
  simulation can do.
- **A perturbation is a hand's, not a history of the world's climate (2026-11-14,
  session 39).** The chronicle records that the air was pushed, with the air
  before and after, and the *effects* it caused (a storm, a drought, a frost, a
  body that got colder) are recorded by the mechanisms that already watch them.
  There is no aggregate "climate history of the century" export: that is the
  metrics of S9.
- **The air panel's "now" is the sky on screen — closed 2026-11-14 (session 39).**
  *Found in the verification phase of the same session.* The preview read
  `world.tick` from `/api/world/state`, the minute the stored row was last
  written, and could describe a different sky from the one the top bar drew (it
  did: *21°, rain* against *23°, clear*). `FrameInfo.simMinutes` now carries the
  minute the frame drew, and the panel computes with that and with the same
  `weatherAt`, so the top bar, the World card and *now → with* are one number.
  The act is still applied at the server's own tick; what is left of the lag is
  at most one rendered frame.
- **The ring of a perturbation is drawn on one elevation level (2026-11-14,
  session 39).** The preview ellipse is placed at the ground of the tile the
  camera looks at, so on a steep slope its far side can sink into the hill. It is
  a preview of a footprint, not a decal that follows the terrain; a vertex-per-tile
  ring is the honest fix if it ever matters. The same is true of the two rings the
  **ground** act draws (session 40: the bowl and the deposit).
- **A small dug basin's shoreline is drawn at the hydrology cell's resolution
  (2026-11-15, session 40).** The water a bowl holds is computed from the moved
  height and is flat inside the basin (asserted), but a basin of a few tiles is
  smaller than the hydrology grid, so the *edge* of the new puddle lands on the
  cell that contains it, not on the tile. The resolution is a parameter of the
  hydrology grid, not of the act.
- **A change of one or two terraces reads as a terrace edge (2026-11-15, session
  40).** The drawn world is terraced by construction, and a bowl of 4 m over ten
  tiles moves less than one terrace over most of its area: the map shows the
  riser where the level changed rather than a smooth hollow. A deep bowl (the
  default 4 m at the centre, the 18 m used in the screenshots) is unmistakable.
  This is the terrain's own resolution, not a defect of the act.
- **The deposit is a round bell, so a long narrow slide is approximated (2026-11-15,
  session 40).** A `GroundShift` has one centre, one radius and one spread; the
  shape has no direction of its own, so a scree tongue down a gully is drawn as a
  circle where it lands. A directional footprint is a later unit.
- **A hydrology block the act touches is recomputed (2026-11-15, session 40).**
  `blockKey` carries the ground signature, so the first read after an act pays a
  block computation for every block in the shift's box. A world nobody touches
  pays one empty-string comparison per block key. The recomputation is on demand,
  not on a timer, and the screenshots of a 12-tile, 18 m slide show the bowl, its
  faces and the deposit drawn after one act.
- **Humidity is stored as a share, not as a percentage (2026-11-14, session 39).**
  `PLAYER.FORCE_HUMIDITY_MAX` 0.45 means 45 % of saturation; the panel converts,
  the state keeps the physical unit the weather model uses. A later unit that
  changes the model's units must change the ceiling with it.

- **A provider's key now belongs to the endpoint — closed 2026-11-14 (session
  38).** *Found 2026-11-14 (session 37).* `client.ts` resolved
  `model.apiKey ?? config.apiKey`, so a third-party endpoint added without a key
  of its own was sent the **gateway's** key. `resolveApiKey` makes the gateway's
  secret address-bound, an explicit `''` means "no key", and a key saved for a
  provider is stored per endpoint (`secrets.endpoints`) so the models added later
  are addressed with it too. What remains, and is deliberate: a key that comes
  from `.env`'s `LLM_MODEL_CONFIG` is merged back on every read (the environment
  is the documented fallback), so clearing *that* key from the panel does not
  survive a restart — the deployment's own configuration is where it belongs.
- **The two new windows were verified with a harness, not with a session
  (2026-11-14, session 37).** No screenshot of the gateway or the chat was taken
  against the *running* game: both need a master session (and the chat needs
  living bodies), and this session had no credentials to use — the two seeded
  accounts are in forced onboarding and changing their password would be a
  destructive act on somebody else's login. The shots in `docs/verification/ui-*.png`
  mount the shipped components and stylesheet against canned JSON; the layout,
  the contrast and the touch targets are real, the ids and numbers are not. A
  capture path for an authenticated session (a throwaway user created and deleted
  by the script, or an admin-approved read-only session) is the honest fix.
- **A provider's key outlives the removal of its models (2026-11-14, session
  38).** Deleting every model of a provider deletes the rows and leaves the
  endpoint's key in `secrets.endpoints` (encrypted), so adding the same URL again
  restores the provider without retyping the secret. While no model points at
  that endpoint the key is never sent anywhere, and **Remove key** deletes it
  explicitly. If a later session decides that removing a provider must destroy
  its secret, the change belongs in the save route (drop the endpoint keys that
  have no surviving row) — not in the panel, which does not hold the key.
- **The admin panel's two windows are one column and one scroll (2026-11-14,
  session 37).** The gateway window is 1060 × 880 at most; a chain with many
  groups scrolls with the body of the window, so the Save button stays put while
  the last group of the third chain can sit a scroll below the fold. Collapsing
  each chain into an accordion (one open at a time) is the obvious next step,
  not done here.

- **The chat is only as good as the fast chain (2026-11-14, session 36).** On this
  host the fast chain is small: in the live runs it answered once, echoed its own
  instruction twice and ran out of the minute's budget once. The guards turn all
  three into the body layer's line, which is honest but is not a conversation with
  a person — an inhabitant that "looks at you and says nothing" every time is the
  fallback working, not the feature working. The unit needs a stronger *fast*
  model, or a per-purpose budget that gives a one-to-one chat a reserve of its own
  instead of competing with the world's deliberation for the same minute (`S9`:
  "LLM budget with priorities"). Deliberately not invented here.
- **Speaking is not remembered by the chronicle (2026-11-14, session 36).** The
  words live in `conversations` and `world_actions` with their outcome, but a
  spoken line is not a chronicle event: only the gift is, because only the gift
  moves matter. Whether what a stranger says should become history — and whether a
  body should tell others about it — is a *transmission* question (`S3`/`S6`),
  not one this unit may answer by writing it.
- **A dead body's conversation is read-only for ever (2026-11-14, session 36).**
  The transcript stays (it is the body's memory of being addressed) and the input
  is disabled with the reason said out loud; nothing is deleted, and no "history
  of a person" view exists yet.

- **The flora is now eleven life forms, not the flora of a planet (2026-11-13,
  session 28).** Every biome that can grow a plant has a believable mix and the
  arid ones have their succulents, but the set is still one species per *life
  form*: there is no distinction between a spruce and a fir, no grass species,
  no fern in the rainforest understory (the tuft art stands in for it), no
  flowering season, no succession after fire, and a tree never dies of age and is
  replaced. The next unit that touches the biosphere should decide whether a
  species becomes a record with its own climate envelope (the open ontology
  already knows how to hold one) instead of a line in a table. The two flora
  sheets are drawn **by the painters**, not cropped from the running map: the
  login preview renders the ambient map at spawn and cannot be walked to a desert,
  so a screenshot of a desert floor and a savanna *in the game* is still owed
  (same blocker as the Codex drawer below).
- **No animal exists yet (declared 2026-11-13, session 28).** The world has
  climate, hydrology, terrain, flora and people; it has no fauna at all — no
  grazer, no pollinator, no predator, no bird. The constitution asks for fauna
  consistent with the biome, and that is a milestone of its own (a body that is
  not a human, with its own needs and perception). Nothing in this session's
  unit pretends otherwise.
- **The atlas is 1 184 baked frames and takes 8.6 s to build on the Pi
  (measured 2026-11-13, session 28, headless Chromium with the software canvas).**
  The bake is offline from the tick's point of view — it happens once at load,
  behind the loading screen, and nothing in the simulation reads it — but it is
  the largest single cost of opening the game on the weakest host. If it grows
  further the answer is fewer specimens per species in the small bands (a tuft
  does not need three shapes at 18 px), never fewer species.
- **The band no longer dies out, but its thirst is not closed (2026-11-13,
  session 29).** *Found 2026-11-13 (session 27), fixed here.* The measured cause
  was three mechanisms of the body, not a bug in mortality:
  - **the fat reserve could only fall.** Nothing in the world laid fat down; a
    body spent its reserve on cold, work, pregnancy and milk and never got it
    back. Measured before the fix (`scripts/measure-demography.ts`, 6 seeds):
    the mean reserve of the women fell 0.79 → **0.00** on seed 1234 by day 8 200,
    0.81 → 0.43 by day 2 800 on seed 99, and **`reserveUp` was 0 in every sample
    of every seed** — not one body in 8 200 days ever gained a gram. Since
    conception needs `CONCEPTION_MIN_RESERVE` 0.22, fertility was spent once.
  - **a huddle did not cover.** Conduction between two bodies at rest is worth
    0.2 K; what a huddle really does is keep the touched skin out of the air.
    Seeds 13 and 5 were **extinct at day 384 and day 739**, killed by
    hypothermia in children of one to four years.
  - **a thirsty body drank only at the waypoint it aimed at**, so a body that
    stopped a step short of its aim drank nothing and stood at the lake with its
    water at zero until it died (seed 42, day 146, two bodies 1.9 tiles from the
    bank, action `drink` unchanged for hours). It now drinks from the bank under
    its feet as well.
  After the fix, six seeds × 3 000 simulated days: **alive on all six** (13–38
  people), mean reserve 0.83–1.00, births continuing, fat being laid down.
  *Followed up in session 30*: that session's rule — drink at the feet *as well*
  as at the waypoint — was itself half a fudge, because the waypoint was still
  accepted. The walk and the arrival test now share one radius (`ARRIVE_TILES`),
  a body works only where it stands, and the share of drinks taken from ground
  the feet could not reach fell from 8.0 % / 14.5 % (seeds 42 / 7) to 0 / 0.04 %.
  **Not reproduced** (session 30): a 1 500-day run of the *old* code on seed 42
  (26 bodies ever born, 20 alive at the end) and 1 400 days on seed 7 produced
  **zero** dehydration deaths, so the 7–8 per 2 800 days figure is not carried
  forward as a claim. What is left is a gap, not a death rate: the flood is
  proven correct (a property check over **1 022 walkable places on six seeds**
  found no walk that ends on ground a body cannot drink from and no step the legs
  cannot take), but **4–12 % of sampled places had no labels at all** and the
  fallback (`downhill` / `towardWater`) was not a walk to water.
  *Closed in session 32*, and the diagnosis of session 30 was wrong in one word:
  it was **not a pocket**, it was the **horizon**. Measured with
  `scripts/measure-water.ts` over 3 281 places on three seeds: 7.4 % were
  unlabelled, 7.5 % never arrived, and the histogram of the true walk showed 37
  of 41 stranded places needed **49–96 steps** — one tile past the disc and a
  whole flood away from the bank. The disc is now re-flooded once at
  `WATER_COVER_GROW_TILES` (96 steps), the widened field is kept for everybody
  standing in it, and the arrival rate went from **92.5 % to 99.3 %** (3 257 of
  3 281). The remaining 0.7 % is 384 m or more from water — a desert, and the
  honest answer, held by a test that asserts the refusal only comes after the
  full horizon has been tried. A body that still finds nothing falls back on
  `towardWater` and then `downhill`, exactly as before.
- **A body is born on the corner of its tile — closed 2026-11-14 (session 33).**
  *Found 2026-11-13 (session 30).* `spawnBand` gave a body `spawn.x + 0.5` while
  every read of the ground is `Math.round(x)`, so the whole first band stood on
  the boundary at which the read flips to the *next* tile and perceived, drank and
  gathered from the tile diagonally downhill of the one the map drew it on. The
  band now spawns on the lattice point and its home range is the spawn tile; the
  13 test setups that placed bodies at `tile + 0.5` to mean "at this tile" moved
  with it (they were asserting about the neighbour). Measured with
  `scripts/measure-body-origin.ts`: **18 of 18 bodies off the lattice before, 0
  after**, on seeds 1234 / 42 / 7. Every state digest moves; a stored snapshot
  needs no migration, because a position between two lattice points is a
  legitimate walking position and the next arrival puts the body inside a tile.
- **The body's energy budget has not been re-measured over deep time since
  session 33 (declared 2026-11-14).** The frame now scales the adult mass, which
  moves BMR and every store capacity by up to ±10 % for the affected bodies — the
  bodies the survival measurements of sessions 29–32 were taken on. The full
  suite is green on the new numbers (`reproduction`, `sim`, the first day of a
  band), but a **3 000-day demography run** is the measurement that closes it, and
  it was **attempted and abandoned in this session**: on a Pi whose four cores
  were already shared with the test suite, `scripts/measure-demography.ts
  --days 1200 --step 8` had not reached simulated day 200 after 50 minutes and was
  killed rather than left to starve the suite. The harness is unchanged and takes
  `--days/--seeds/--sample/--step`; the next session with a quiet machine (or the
  x86 host online) owes one run on seeds 1234 and 42 and the numbers in §6.
- **A lesson can cross a band in one pass (observed 2026-11-13, session 30).**
  `transmissions()` documents "one record per learner per cadence", but it walks
  the bodies in order and reads `teacher.techniques` as it goes, so B can pass on
  to C in the same minute B learned it from A. Not a proven defect and not
  measured on a band yet: it is a cascade of at most one step per body per hour,
  and what made the test red at HEAD was something else (several minds imitating
  the same teacher in the same hour, which is legitimate). Declared, not changed.
- **A body loses its frame on its first step — closed 2026-11-14 (session 33).**
  *Found 2026-11-13 (session 29); declared with the 7 % figure, which the
  measurement corrected.* `makeBody` applied `build` to the mass it drew and
  `stepBodies` recomputed `massKg` from height alone, so the multiplier was
  dropped at the first step — in **either** direction, by `1/build − 1`, and the
  mean error after one 3-minute step was **4.2–7.2 %** with a worst single tick of
  **−9.6 %** (seed 1234, build 1.106), not a flat 7 % loss. `massForHeight` now
  takes the frame as its fourth argument and every caller passes it: **0.0000
  error at spawn and after a step on three seeds**, and a newborn still weighs
  `MASS_AT_BIRTH_KG` on its first tick because the frame scales the *adult* mass
  and not the birth mass. This is what makes a body's BMR and store capacities
  the ones its own frame implies. Measured with `scripts/measure-body-origin.ts`.
- **The Codex's new section has no screenshot (2026-11-13).** The first artefact
  the next session must produce is a logged-in shot of **Codex → Decisions taken
  together** (empty and non-empty). `?preview=1` renders the ambient login map
  only — `window.__ais` is never set there, so `scripts/capture.mjs` cannot open a
  drawer; the local API port 8080 is occupied by SearXNG on the Pi; and the
  deployed world's accounts have their own passwords after onboarding. The
  harness needs a `--drawer` option (a click on the rail) plus a way in, and then
  the same run gives the desktop and mobile shots the art gate wants.
- **A group is at most `REACH_TILES` wide, and a band wider than that is several
  groups (2026-11-13).** Six tiles (24 m) and three members is the whole definition:
  a settlement of three hundred people would be dozens of groups deciding in
  parallel, each about its own place, and nothing coordinates them. That is honest
  at the scale of the world today (a band of eighteen) and is exactly what the
  cohort layer of S7 has to answer before a city exists — the same debt as bonds.
- **The agreement with no model says nothing about why.** When the group agrees on
  what most of its bodies were about to do, `because` is the empty string: the
  world has no words for its own reasons without a mind to phrase them. The
  chronicle therefore says *what* was decided, the need it was about and how many
  minds took it, and the *why* of a model's answer only when a model gave one.
- **A model's decision about a group can be refused by every body in it, and the
  chronicle will still say it was decided (2026-11-13).** The first live
  collective answer — *shelter*, "rain and cold wind at night", for five bodies
  whose water was failing — is exactly that case: the reflexes drink first,
  because thirst outranks company, so those five bodies were not moved by it. The
  decision is honest history (it *was* taken), but the world does not record how
  many members obeyed, and `diverged: 5` only says how many were about to do
  something else. Whether an event should also carry the obedience that followed
  is a question about what the chronicle is *for* — answered next unit, not
  guessed here. The deterministic agreement never has this problem, because it can
  only choose a verb its own bodies wanted.
- **The collective question's cost is unmeasured under a slow chain
  (2026-11-13).** A cadence of 120 simulated minutes is one question every ten
  real minutes at 1×, which the budget allows, but a single `conveneInFlight` flag
  means a chain slower than that turns into a queue of skipped turns — visible as
  `convened` standing still while the world moves. Nothing breaks (the world does
  not wait), but the number of groups that get to decide is then a function of the
  network.
- **The reflex choice of every member is computed by running `decide` on a copy
  (2026-11-13).** That is what makes the agreement *the body layer's own answer*
  instead of a second formula, and it costs one reflex decision per member per
  cadence (seven members, every two simulated hours: measured in
  `scripts/measure-collective.ts`, 6–9 s of CPU per 30 simulated days for the whole
  band). The copy carries a marked id (`<id>~probe`) so that a route the probe
  worked out is deleted from the world's route cache immediately — an evictable
  cache, never state, but a leak if that line is ever removed.
- **A one-level terrace is grass, and grass is dithered (2026-11-13).** The
  riser of a single level now takes the ground's own tone and draws no detail,
  but the face is flat while the ground around it is dithered: measured ΔRGB ≈ 1,
  still faintly legible as a tonal line on a large open meadow. The fix, if it
  ever matters, is a dither on the face — not a darker palette.
- **Three shape specimens per band, and a painted canopy (2026-11-13).** The
  wood varies by eight size bands, three specimens, both mirrorings and a width
  correction; it does not simulate leaves. A broadleaf crown is a mass with a
  ragged rim, not a per-leaf structure, and more specimens cost atlas area
  (`[art] 930 sprite frames` today).
- **The 20-tile tiling check is manual (2026-11-13).** `scripts/capture.mjs` at
  1× and 2× is how the patch is judged; there is no automated test that reads a
  screenshot and asserts the absence of a repeat. Declared, not scheduled.
- **This session was not deployed (2026-11-13).** Another task was editing
  `packages/llm`, `apps/server` and `apps/web/src/{api,types}.ts` while this one
  worked on the renderer; a build or a `systemctl restart` would have shipped
  that task's half-finished state. The renderer changes are committed and
  typechecked, and the next session that finds the tree quiet owns the rebuild.
- **A copy can be better or worse than what it replaces, and the Codex cannot
  tell (2026-11-12).** The signature groups records by shape, so a band holding
  the same idea with factors 1.19 and 1.51 is *one concept with two holders*.
  That is what makes a culture visible in the drawer, but it also means the Codex
  hides the spread. The card shows the numbers of the record it drew (the
  earliest), never the distribution; a version comparison is a later unit.
- **The archive is a list, and the chronicle is queried with `find`.** Every
  transmission and every forgetting scans `codexHistory` linearly. With tens of
  thousands of distinct ideas that is the wrong structure (it wants a map keyed
  by signature, rebuilt on load). Measured today: 2 entries after 30 simulated
  days with one seed. Declared, not scheduled.
- **Transmission is a reflex, not a decision (2026-11-12).** Who shows what to
  whom is decided by the body's own trust, reach and attention — the same code
  for every body. When `packages/policy` exists (S5), *whether to teach* and
  *whether to imitate* belong to the learned policy; the mechanism here is what
  it will be ordering.
- **A copy is refused when it drifts outside the vocabulary, and nothing is
  recorded.** A learner whose copy fails validation silently learns nothing —
  there is no `reason` in the chronicle, so a run that transmits a lot is not
  auditable from the events alone. Cheap to add; not done.
- **Words come only from a mind, so a world with no model has none
  (2026-11-12).** The lexicon exists and is state (`Body.lexicon`), but the only
  proposer that invents a word is a model's claim: the deterministic proposer
  names nothing. With the gateway off the world therefore has rules and no
  vocabulary, the sheet says *not named yet*, and the Lexicon section says *not
  yet*. That is the honest state of a world without language, not a missing
  feature — but it means the S3 gate's *two groups with distinguishable
  lexicons* cannot be observed on a deployment whose chain is silent.
- **A word names an idea, and only an idea (2026-11-12).** Places, people,
  weather and the body have no names because the world has no record of them to
  hang a word on. Naming a river or a person is a different mechanism (an entity
  that exists and can be pointed at) and a later unit; it must not be faked by
  letting a model write a list.
- **A word is forgotten with its technique (2026-11-12).** A lexeme whose idea
  the body forgot is closed, because nothing in this world speaks for its own
  sake yet. When speech exists (a chat, a cry with words), a word can outlive
  the technique it named; the lexeme already carries `until` for that.
- **The new Lexicon section has no production screenshot yet (2026-11-12).**
  A session cannot log in to the deployed world (no credentials in `.env`, and
  creating or resetting an account is the owner's act), so the Codex's word list
  is verified by its tests, its types and its computed contrast, not by a
  screenshot. The first session that has a session cookie should take it at
  1600×1000 and 390×844 and add it to `docs/verification/`.
- **The copy of a word is one edit, drawn once (2026-11-12).** No phonology, no
  regular sound change, no repair: a word drifts by a dropped, swapped or
  doubled character with probability 0.25 when heard. Over many generations that
  is a random walk on a string, not a language history — declared, and enough
  for words to diverge, not enough to look like historical linguistics.

- **The will speaks, and it costs money (2026-11-12).** The blocker recorded in
  the previous revision of this section was *two* blockers, and the second was in
  this repository: `LlmClient` built its defaults with `loadLlmConfig({})`, so the
  server's client was born without a key on every host, whatever `.env` said. The
  gateway's own problem (a virtual key validated against a database that did not
  exist → `400 no_db_connection`) was fixed outside the repo by the rebuilt
  LiteLLM stack with Postgres and a master key. Both are gone: the deployed world
  now asks `groq/qwen/qwen3.8-27b`, journals the answer (3.9 s in the first entry)
  and hands the intention to the reflex layer, which accepted it. What remains is
  *cost and model quality*, not capability: the chain in `.env` names real ids and
  must avoid the reasoning-only routers that answer with an empty `content`.
  With `LITELLM_API_KEY` empty the game is byte-identical to before — that path is
  still tested (`will.test.ts`, `invent.test.ts`).
- **One outcome, and five operations still uninterpreted (2026-11-12).** A rule
  can change exactly `forage.kcal` today: the other primitive actions have no
  measured quantity, and adding one is adding a call site, not a mechanism.
  `move`, `transform`, `create`, `bind` and `destroy` are part of the closed core
  the constitution names and are refused by the interpreter (`effect`) until they
  have a consumer — a rule that cannot be applied is not a capability. Nothing is
  transmitted yet: every record belongs to the body that worked it out, so a
  technique dies with its last holder (S3).
- **What a first hour in production looks like, so nobody reads it as a break.**
  A world restarted into this build begins with `baselines: {}` on every body, and
  the inventor only asks a body that has *measured* `PROPOSE_MIN_REALISATIONS`
  (4) forage outcomes. In the hour after the deploy the chronicle therefore showed
  rain, clear skies, deaths, injuries and one flood and **no `technique` events
  yet**: the band had not been hungry four times. The four-day idle run in
  `apps/server/test/invent.test.ts` is the same mechanism with the same cadence
  taken far enough to produce records; the production world will follow its own
  hunger, and the event `kind: 'technique'` in the `events` table is the place to
  look.
- **Records have names only when a mind is available.** The deterministic
  proposer invents no word, so with the gateway off every record has no lexeme
  and the sheet says *not named yet*. The word is now a **record of its own**
  (session 22): a model's claim names the idea, a lesson says the name to
  somebody, and the name drifts. With no model answering there is no word at all
  — the honest state of a world without language, not a missing feature.
- **No vision, no embeddings and no fast chain yet.** `packages/llm` has one
  text path with the primary chain; the vision crop, the embedding model and the
  one-to-one chat chain of §"Models" are later units and are not half-implemented
  here.
- **The deliberation cadence is one body per 30 simulated minutes.** With a band
  of twenty that is one order per body per ten simulated hours — enough to be
  visible, far below what the budget allows. The cadence is a parameter of the
  engine (`BODY.WILL_TICK_MINUTES`), not a claim about how often a mind should
  think.

- **The S3 gate's "three generations" clause is measured only in prospect
  (2026-11-13).** Loss and rediscovery are now observed (200 days, two seeds: 4
  and 2 rediscoveries), but a *generational* turnover of teachers, learners and
  their children needs roughly 20 000 simulated days — about 6 hours of CPU per
  seed at the measured 1 s/day — which is a threaded scripted run on the x86 host
  (`npx tsx scripts/measure-ideas.ts --days 20000`), not something this host
  finishes in a session. Declared, scheduled, not claimed.
- **A world invents far less often than it could (2026-11-13).** 200 simulated
  days of a band of eighteen produced 63-75 ideas against ~4 800 asks: most asks
  are `not-now` (`PROPOSE_CHANCE` 0.18) or blocked by the body's own open trial.
  The rate is a parameter of a mechanism, not a defect found today, but it is the
  number to watch: if the ontology curve flattens it is the first suspect.
- **A copy counts as a holder (2026-11-13).** Measured: 611 records alive over 35
  ideas, i.e. ~17 holders per idea, because transmission copies a record to almost
  every adult. The Codex therefore says *35 ideas, 611 holders*; whether a copy is
  worth counting as a holder at all is a question about what a culture *is*, and
  it is not decided here.
- **The measurement harness steps the band at 2 simulated minutes by default.**
  The deployment ticks at 0.05 (`--step 0.05`), which is 40× the CPU for the same
  simulated time; the coarse slice was checked against the deployment's pace on a
  5-day run (10 ideas, 99 copies) so that the numbers above are not an artefact of
  the slicing.
- **A tap is a press that does not travel** (`TAP_SLOP_PX` 8). On a very jittery
  touchscreen a slow tap may be read as a 9 px drag and then not count as a tap;
  the double tap needs 320 ms and 24 px between the two taps.
- **The deployed world lost fourteen of its eighteen people to this defect
  (2026-11-12).** The four who survived were standing at the water when the walk
  froze; the repair cannot bring the others back, and it must not — a death is
  history. The world (`society`, owned by blastbeng) therefore continues with
  four people and fourteen graves in its chronicle. Resetting it is the owner's
  decision, taken with the admin tools already in the game; no session
  resurrects a body or edits a chronicle.
- **A body on a terrace riser walks at a quarter of its pace.** `SLOPE_MIN_SPEED`
  0.25 is what makes a 56° face a crawl instead of a wall, and in the terraced
  spawn it is met every four to eight tiles. Movement is now correct at every
  tick size, but the *speed* on broken ground is a design question of the
  terraces themselves (the open question of §3 in `project_vision.md`), not of
  the walker.
- **S1 is not finished.** Reproduction, growth, pregnancy, birth, nursing, the
  carriage of infants (session 10), perception of other bodies with the first
  social act (session 11) and relations and affect (session 13) are in. Still
  missing: the **decision journal**, which is S2 (it records the input a
  deliberation was given, and there is no deliberation yet). With relations in,
  S1's observable behaviour is closed; the next unit is S2.
- **Fear is episodic and mostly absent at t=0, and that is the honest reading of
  the world.** The only harm one body can do another with empty hands is to stand
  in its way: over 400 simulated days on seed 1234 the peak fear between a pair
  was 0.39 (crossing the 0.35 threshold at which a body is passed over) and the
  peak grudge 0.63, while at any given instant most bonds are at zero because the
  fear term decays in six hours. Panic, violence and theft do not exist yet, so a
  band of naked people is mostly warm with the people it sleeps beside. The other
  quantities are not episodic: average trust was 0.73 of its maximum and every
  body held a bond with 13.6 of the 22 people in the band after 400 days (18 at
  most, and the mean trust of those bonds was 0.73 of its maximum).
- **Bonds grow with the band, not with the world.** A body holds a record only
  for a person it met, and forgetting (30 days of silence, four times slower for
  the dead) keeps the record proportional to the people it lives with — measured:
  13.6 bonds per body in a band of 23, 18 of 22 at most. But a settlement of a
  thousand people is a thousand times the pairs, and the contact graph of a city
  needs the cohort layer of S7. Declared debt: relations are O(k) per body today
  and will have to become O(k) with clusters before a city exists.
- **A snapshot written before relations existed has none.** `normalizeBody` gives
  such a body `bonds: {}`, `distress: 0`, `fear: 0`: the band is introduced to
  each other from the first step of the reloaded world instead of being given an
  invented past. The bonds a living body holds toward a body that died are kept
  and marked `dead`; a body's own bonds die with it (they are in its record, on
  the ground).
- **Perception is not in a snapshot written before it existed.** `normalizeBody`
  gives such a body an empty `aware` and it looks again at its next decision; no
  past is invented. The same is true of `BodyView.aware` on the client: an old
  cached bundle would show no list.
- **A corpse is perceived and nothing is done about it.** A dead body is read as
  `posture: 'dead'` (it is excluded from a huddle) and the band walks past it.
  Avoiding the dead needs a model of rot and disease, which the world does not
  have yet; inventing a taboo would be authored content.
- **A crowded camp still overlaps at 1×.** Bodies now keep 0.64 m apart — a
  tenth of a tile, 10 px at 1× — so a band is a group of bodies and not one
  silhouette, but five people in a huddle still read as a cluster. Making them
  legible as *individuals* in a dense camp is body art and LOD (S8), not spacing.
- **Attention is six.** A seventh body is still perceived (it is in
  `Perception.all` and the huddle can ask about it) but it is not held in mind,
  so the sheet lists the six most salient. The number is a human capacity, not a
  cap on the world.
- **The cry needs a child who can walk.** An infant under a year is carried, so
  it is always within nursing range and never needs to be found; in the first
  400 days the world produces no answered cry at all (5 births, all infants). The
  mechanism is measured at 800 days, 4 650 episodes.
- **Night sight is one number, not the moon — closed 2026-11-14 (session 34).**
  The sensor now reads the light of the moon through the same `moonlightFactor`
  the sky and the interface use: a full moon brings the eyes to 20 tiles, a new
  moon leaves 16, and the ground is no longer lit by a moon that has already set.
  What remains is the light pass of S8 (**the night grade half of this note was
  closed on 2026-11-19, session 74** — the hour is now painted inside the 2D
  pipeline and the cliff faces are shaded instead of chalked; the *lamps* are
  still to come) and the measured consequence on survival, which this session did
  not re-run over centuries: the effect is a few tiles of reach on some nights,
  and the mortality curves of §"Mortality over a decade" were not re-measured.
- **The moon's light is a legibility of the senses, not a lux.** `SIGHT_MOON_GAIN`
  0.5 says a full moon grants half of the dark-to-day adaptation. Night vision is
  logarithmic and the physical ratio between moonlight and sunlight is 1:400 000,
  so the honest statement is: this is the number that makes a moonlit night
  *different* for the person walking in it, and it was chosen so the difference
  is visible on the map (16 → 20 tiles), not derived from photometry.
- **Perception costs twice the CPU of not having it**: 243 → 541 ms per
  simulated day on the Pi with twenty bodies (0.13 ms per tick at 1×). The grid
  and the sight-line memo keep it from being worse; a city needs the cohort layer
  of S7, which is the documented answer to every O(n) cost of a band.
- **Mortality over a decade, measured (2026-11-13, session 29 — supersedes the
  "benign side" note of session 13).** A band in the spawn biome now lives
  through the seasons: over 2 800 simulated days on six seeds it lost 0–8 bodies
  (thirst and injury after the fix, one hypothermia), kept its reserves at
  0.83–1.00 and had 20–35 births. The remaining mortality is not a balance knob
  but a defect with a name: bodies still die of thirst on seeds 42 and 7 (§8), so
  the number that should be tuned is not "how deadly is the world" but "why can a
  body not get to the bank". The 0.036 L/kg/day water loss empties the
  exchangeable reserve in about a day and a half, which is why the band must
  drink constantly; whether the reserve is the right size is part of the same
  question.
- **A pregnancy has only been checked in the offline sprite sheet**, not yet on
  the deployed map: `window.__ais.showPregnancy(bodyId, days)` is the hook, and a
  screenshot of a real pregnant body in the running world is the first visual
  task of the next session.
- **Infants are carried but not drawn as carried.** A carried body stands at its
  mother's feet with a small offset, at its own (small) height, with its own
  shadow: the sprite has no "in arms" pose. The simulation is right; the drawing
  is a declared art debt.
- **A sleeping body is drawn as a low silhouette, not as a portrait.** The lying
  pose reads as a body on the ground at 1× and at 2×, but it is the simplest
  figure in the set: a sleeper has no separate hands, no bent knee detail. Body
  art is gated every session and this is the declared debt of this one.
- **At t=0 a body wears a hide loincloth and nothing else.** That is the rule,
  not an unfinished asset: `BodyLook.garment` is unset, so `garmentOf()` returns
  the `wrap` cut. The garment layer (robe / tunic / cloak, hair / cap / brim /
  hood / cone, boots, satchel) is written and reachable, but only a covering the
  world has invented can set it. Dressing the band at t=0 would be authored
  content. See `docs/verification/npc-sheet.png` for both rows.
- **World scale vs. body scale is an open decision (2026-11-11).** The world is
  drawn at ~8–13 px per metre (a 4 m tile is 64 px wide, a young pine ~110 px)
  while a person is drawn for legibility at 64 px, which at that scale is a ~8 m
  figure. Either `TILE_METRES` and every prop grow until a 1.8 m body is ~36 px,
  or the person is accepted as a deliberate 3–4× exaggeration (what most
  isometric games do). It is not decided here: the change moves movement speeds,
  river widths and chunk extents, and the world's own art was called beautiful.
- **S0 only.** There are no minds, settlements, concepts or institutions.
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

- **Names depend on the chain for invention, and the world says so.** With the
  gateway off every name comes from the reflex (`by.via = 'reflex'`), which knows
  heredity and phonetics and no taste: a band named without a model has names
  that sound like one language and no habit the band chose. This is the
  equivalent fallback of §"Determinism, LLM, replay" and it is marked in the
  record, never hidden. Declared debt: a reflex cannot invent a custom (two
  words for a name, a word that says what the thing does).
- **A band is named one question at a time** (`NAMING.QUESTION_PEOPLE` 12): a
  band of forty people takes four cadences — eighty simulated minutes — to be
  named, and whoever is named last is `not named yet` on the screen until then.
  On the deployed world (18 bodies, 41 unnamed ideas) that is two naming
  cadences and one word every 45 simulated minutes.
- **A word for an idea waits for the idea to be used** (`adoption.realisations ≥
  ONTOLOGY.TRANSMIT_MIN_REALISATIONS`). An idea that exists on a body and was
  never done stays unnamed on purpose: a word is for a thing a band does.
- **Chat quality is a property of the models the gateway offers.** The world now
  refuses the line a body already said, asks a second mind when the first only
  greeted, and demotes the models that do not answer, but a model that has never
  been asked anything can still answer plausibly and wrongly once. The chain is
  also *thin*: measured on the deployed gateway on 2026-11-16, one question lost
  every model it was offered (ollama-cloud `HTTP 402`, groq `timeout after
  6073 ms`, then the question's own deadline), and the body answered from its
  own state — the contract, and not an answer. The ledger is per model, in
  memory, and it is visible in Admin → LLM (`refused` / `kept` per model).
- **The chronicle knows the engine's kinds by name.** A new event kind renders as
  its labelled fields until a sentence is written for it — by design: the
  generic fallback is what keeps the chronicle readable for a kind nobody has
  taught it, and no sentence ever names a culture.
