# Project vision — binding decisions and decision log

This file is *not* the constitution: the constitution is the prompt that every
session receives. This file records what a session decided **inside** that
constitution, so that no later session has to guess and no later session can
smuggle back something the project forbids.

Authority order: current code → current configuration → git state → runtime →
this file → memory.

---

## 1. Standing decisions (binding until explicitly reverted)

### 2026-11-03 — The repository was wiped on purpose

The previous implementation was discarded in full: no game content is recovered
from it. Only infrastructure patterns may be remembered (auth shape, packaging,
Docker/systemd workflow) — never terrain, biomes, UI content or simulation
constants. Everything in this repository was written for this project.

### 2026-11-03 — The world is 2D isometric, not a 3D scene

The renderer is PixiJS 7 (WebGL2 sprite batching) over a 2D tile world with a
real elevation level per tile. The projection is fixed 2:1; the camera pans,
zooms and follows, and never rotates or tilts. Elevation is simulation state
(`Tile.level`, `isoY(..., level)`), not a drawing trick. A runtime 3D renderer,
mesh terrain or orbit camera is a defect, not a style choice. Enforced by
`packages/world/test/purity.test.ts`.

### 2026-11-03 — Sandbox, not a game with a script

No objective, quest, mission, score, unlock, level, win/lose, campaign, chapter or
ending. No UI element asks the player for a goal. The interface observes; it
does not assign. Enforced by the sandbox audit in `purity.test.ts` plus the idle
run in `apps/server/test/sim.test.ts`.

### 2026-11-03 — The world is unbounded and the state is never truncated

Chunk streaming, hydrology windows and atlas sizes limit *detail*, never
existence. Every `MAX_`/cache/`slice` in the tree is annotated in README §6.

### 2026-11-03 — Biomes are physical, not written

`classifyBiome` is a function of height, temperature, moisture, relief and water
from the same climate model that drives weather. No biome is placed by hand, no
biome carries content, no `switch` names a cultural concept.

### 2026-11-10 — Art is a gate, not a polish step

A session that adds simulation and leaves the world uglier is not closed. The
reference triangle is Project Zomboid (density, mood) × Age of Empires
(readability) × FarmVille (charm). `docs/art/style-bible.md` is the referee; a
glitch (visible grid, floating sprite, hairline terrace, stair-stepped coast) has
the same priority as a simulation bug.

### 2026-11-10 — Water sits on the elevation field

The surface of a stream is the ground it crosses; its bed is carved below that.
Water is never interpolated along a coarse flow segment, because two neighbouring
tiles then disagree by metres and water can stand above its own bank. Lakes keep
one flat surface per basin, from the priority flood.

### 2026-11-10 — Deployment is systemd, never `docker compose up -d`

`docker-compose@ai-society-game.service` runs `docker compose up
--abort-on-container-exit` after a `down --remove-orphans`. `scripts/deploy.sh`
builds, tests, then restarts the unit.

---

## 2. Decision log

### 2026-11-10 — Session: restore green, fix the visual defects, make it deployable

**State on arrival.** 11 of 80 tests failing across 6 files; no README, no
`project_vision.md`, no compose file — the systemd unit was in `failed` state
because `docker-compose.yml` did not exist. The map rendered with a dark grid over
every tile and with terraces as 1-px hairlines.

**Verdicts on the existing code** (kept / fixed / rewritten / deleted, with why):

| Area | Verdict | Reason |
| --- | --- | --- |
| `packages/world/noise.ts`, `clock.ts` | kept | pure, tested, no wall clock |
| `terrain.ts` moisture | **fixed** | the subtropical arid belt was missing, so hot deserts were almost absent; added the Hadley dry belt and a rain-shadow term |
| `terrain.ts` gradient | **extended** | the height gradient was computed and thrown away; it now feeds the sun shading of the ground |
| `weather.ts` wind | **fixed** | the gust term capped the field at ≈16 m/s under a 26 m/s ceiling: a gale could never happen |
| `weather.ts` fog | **rewritten** | threshold ignored temperature and required humidity > 0.86 with light wind; measured 0 fog events in a whole year across the planet |
| `hydrology.ts` river surface | **rewritten** | interpolation along a coarse segment made neighbouring tiles disagree by metres (255.2 vs 249.8 on flat ground) |
| `hydrology.ts` flow graph, lakes, accumulation | kept | correct on the elevation field, tested |
| `spawn.ts` | **fixed** | could land on a one-tile spit (0/25 dry tiles) and, when no candidate passed, returned a coarse cell without checking water underfoot; now validates a 5×5 dry area, a gentle 21×21 neighbourhood, and relaxes only the *preferences* |
| `chunk.ts` water carve / halo | kept | no seam at chunk boundaries (test now compares against the global sampler) |
| `apps/server/db.ts` `node:sqlite` import | **fixed** | `import { DatabaseSync } from 'node:sqlite'` broke the whole API suite (Vite resolves builtins through an outdated list); loaded via `process.getBuiltinModule` |
| `apps/server/app.ts` reset | **fixed** | duplicated the blank simulation state; now `freshSimState` |
| `apps/server/app.ts` register | **fixed** | answered 401 before its own 403 |
| `apps/server/sim.ts` | **extended** | soil moisture is now real state with memory, and a drought is a chronicle event |
| `apps/web/render/textures.ts` painters | **fixed** | ground/water/cliff art was clipped to its own shape before the hard mask widened it, leaving unpainted opaque pixels: a black grid and black terrace lines |
| `apps/web/render/world.ts` cliff sorting | **fixed** | a cliff face was sorted with its own tile and painted over by the ground in front of it; faces now sort with the front tile |
| `apps/web/render/textures.ts` bank art | **rewritten** | single-level banks were a striped green curtain; now a lit lip, a mid body, dithering and a contact shadow |
| `apps/web/render/world.ts` lighting | **extended** | the ground is lit by the same ephemeris as the shadows (slope × sun direction), so landform has volume that moves with the hour |
| tests | **fixed where wrong** | see below |
| `docs/`, `docker-compose.yml`, Dockerfiles, `deploy/`, scripts | **written** | they did not exist; the deployment was unrecoverable without them |

**Test assertions that were wrong, and why** (a test that asks physics to be
wrong is a bug in the test):

- chunk seam: compared `left.height` with `right.height`, i.e. two *different*
  tiles 4 m apart; now compares each tile against the global sampler at the same
  coordinate.
- sun: asked for daylight at −80° in the northern summer (polar night) and for a
  midnight sun at the north pole to be dark. Split into temperate/tropical day-night
  and explicit polar day/night cases; also fixed a half-year offset that silently
  shifted the hour by 12 h.
- snow: demanded snow at an 18° latitude over one year; a tropical coast never
  snows. The water cycle is now measured across latitudes.
- hydrology: demanded a river surface never rise along a straight eastward scan —
  which can walk up a tributary or cross to a different branch. Monotonicity is
  now asserted only where the ground descends.
- idle chronicle: demanded 4 event kinds at one meadow. A warm meadow has rain,
  storms and clear skies; variety is measured across three worlds (5 kinds).
  Adding soil moisture and droughts makes the mechanism genuinely richer.
- purity: the audit scanned comments, so a comment saying "no `Math.random` here"
  failed the "no `Math.random`" test. Comments are now excluded; the cap audit
  reads the file that actually holds the query (`db.ts`).
- `node:sqlite` in the test runner (see table above).

**Measured effect.** 80 tests → 92 tests, all green, typecheck clean on three
workspaces, ~30 s on the RPi5. Deployment restored: `/api/health` and
`/api/status` answer on 18090, the world ticked to 700 unattended.

**New debts declared** (README §8): meadow variety, tree silhouettes, coast
stair-step, waterfalls not yet beautiful, the "planet" look of the login backdrop
and minimap.

### 2026-11-10 — Session 2: the coast, the terraces and the meadow (art gate)

Unit of work: **the art gate of S0**, not a new system. Verdicts, with the
reason, for everything that was touched:

- **Coastline — rewritten.** The old renderer cut every ground and water sprite
  on an exact diamond, so a coastline was the tile grid drawn at 26.57°: a
  staircase, which the constitution forbids. Ground and water are now painted on
  a canvas `TILE_PAD = 8` px larger than the diamond and cut by
  `organicDiamondMask`, which keeps the diamond exactly (no hairline grid) and a
  coherent noise lip outside it; the tile in front spills that lip over the tile
  behind. The visible boundary is therefore painted by two tiles interlocking,
  not by one ruled edge. The waterline additionally follows the **elevation
  field**: `shoreRetreat()` solves the contour of `height = water surface` from
  the bed height and the local gradient and retires the sheet by 0…9 px inside
  the tile. Trade-off: each ground water sprite is 80×48 instead of 64×32
  (~1.9× atlas area for those families, 5.4 M px of the 16.7 M atlas); measured
  cost is unchanged at 1× because the sprite count did not change.
- **Cliff and terrace faces — rewritten.** The painter filled a vertical
  gradient in texture space; each tile samples a different phase, so every
  terrace joint ended in a dark wedge, and one texture repeated along a whole
  ridge. `drawWall` is rewritten in **face coordinates** (`d` = depth below the
  top edge), painted 2 px past the mask (that band came out pure black because
  the mask forces alpha on unpainted pixels), and baked in two variants whose
  *detail* is mirrored while the silhouette stays put — flipping a sprite
  transform moved the face half a tile and tore the terrace, which is exactly the
  bug that was measured before the rewrite. One logical rewrite, tests green
  before and after.
- **Meadow and water tone — rewritten.** `Tile.tone` is a low-frequency field
  (scale 0.0065, one period of a few hundred tiles) that the renderer multiplies
  into the ground brightness; `terrain.test.ts` asserts that neighbouring tiles
  never differ by more than 0.06, i.e. that it can never become a checkerboard.
  Two of the ten ground variants mix a straw tone into the grass (sun-dried
  patches). Water depth became a ramp of 8 buckets with a `t^1.45` curve instead
  of three hard buckets, because the boundary between two buckets drew a
  diamond-shaped step across the middle of a lake.
- **Kept.** Terracing, `LEVEL_STEPS`, the chunk halo, the per-object shadow
  system, the atlas/sprite-batch approach, the biomes palette. They were audited
  and are coherent with the vision; nothing was rewritten for taste.
- **Deleted.** The unused second water variant dimension in the atlas (the
  renderer only ever used variant 0) — replaced by the retreat dimension.

**Measured.** Atlas: 838 → 838 + 61 wall variants, water 480 → 294 frames
(3 open-water depth families × 8 buckets and 15 shore masks × 3 buckets × 2
retreats), so the atlas got *smaller* in water and slightly larger in walls;
startup paint time is unchanged within noise (≤ 3 s on the RPi5). No fps
regression at 1× or 2× (SwiftShader renders ~0 fps in headless captures, so the
number is not a GPU measurement — the claim here is only "same sprite count").

**Not fixed, declared:** waterfalls are still drawn as a stretched sheet and are
not convincing; tree crowns are five variants and repeat in a forest at 2×; the
water ramp still shows faint diamond tone steps in a large lake.

### 2026-11-10 — Session 3: what the frame is allowed to cost, and the pace of the world

Two decisions with numbers attached, because both were reported as defects and a
defect is closed by a measurement.

**Streaming is decided on the screen area a chunk covers, and terrain generation
never runs on the frame thread.** The old rule (tile-space box of the viewport
corners + two chunks of margin on every side) streamed 49 chunks / 97 146 display
objects for ~1 500 visible tiles. The new rule (`apps/web/src/render/stream.ts`)
tests each chunk's own screen box, memoises it, prefetches at 220 px and keeps to
340 px, and *does not draw* a kept chunk that is outside the screen. Generation
moved to `chunkWorker.ts`; sprite building stays on the frame thread, one arrived
chunk per frame. Rationale: a chunk is pure in `(seed, cx, cy)`, so the thread is
an implementation detail of *when* a chunk appears, never of *what* the world is —
determinism and replay are untouched (the arrival frame is not part of the state).
Measured on the GPU host: 60 fps locked (p50 16.7 ms), worst frame during a 200-tile
pan 26 ms, was 346 ms.

**A frame budget is not a licence to change the world.** The caches added by this
session (`boxes` 4 096, `chunkCache` 80, `arrived` 8, `inflight` 6) are budgets of
*drawing*: evicting one costs a regeneration, never a tile of the simulated state.
The distinction is the standing `No limit` decision applied to the renderer.

**One simulated day is two real hours at 1×.** `REAL_SECONDS_PER_DAY = 7200`,
`SIM_MINUTES_PER_REAL_SECOND = 0.2`, and the tick advances a *fraction* of a minute
(`0.05 × speed` at a 250 ms tick). Two consequences worth recording: the chronicle
samples weather on simulated time (every 4 simulated minutes) rather than on a
count of real ticks, so the event rate is a property of the world and not of the
event loop; and the ephemeris reads a continuous hour, so sun, moon, compass and
shadows move smoothly at a slow pace instead of stepping once per simulated minute.

**Backlog, deliberately not done.** A cache of *built* chunk views (sprites kept
alive off-screen instead of destroyed and rebuilt) would remove the rebuild cost
when the camera returns; it trades memory for a cost that is already cached at the
generation level. Recorded in README §8, not scheduled.

### 2026-11-10 — Next admissible unit

**Waterfalls**, still the last named art defect of S0: a river crossing a terrace
must show a real falling sheet with foam at the base, a plunge pool and a visible
drop, anchored to the elevation step it fills. Then S0's gate is closed and the
next milestone is **S1 — the naked human** (bodies, needs, perception, reflexes, a
72 px person at 1× that can be followed).

---

## 3. Open questions

- **Regional chronicle.** S0 watches the spawn point. From S1 the watchers are
  the inhabitants; until then, should the chronicle sample a deterministic set of
  reference sites (coast, mountain, wetland) so a cold spell is recorded somewhere
  it actually happened? Decided tentatively: **no** — a site list is authored
  content about *where* things matter. Inhabitants will answer it.
- **Terracing vs. continuous slopes.** Terraces make cliffs and waterfalls
  possible and are needed for the isometric elevation faces, but a 1-terrace step
  is visually subtle at 1×. Consider a 2×1 dither between terraces instead of a
  hard riser; measure legibility at 0.5× first.
- **Night grade.** The CSS multiply layer reaches 0.62 opacity; moonlight should
  stay readable enough to follow a body. Revisit together with the 2D light pass
  (S8) rather than by eye now.
