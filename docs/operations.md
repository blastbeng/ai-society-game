# Operations

How a deployment is put together: the two containers, the volumes, the unit that
starts them, the registry they pull from, the backup and its restore order, and
the scripts under [`scripts/host/`](../scripts/host). The reference host itself
is described in [`ops/game-host.md`](./ops/game-host.md).

Addresses, hostnames and accounts in this document are **placeholders**
(`192.0.2.10`–`192.0.2.12` are TEST-NET-1, RFC 5737; `game.example.com` is an
example domain). The real values are configuration: `.env` on the machine that
runs the world.

---

## Never let a harness write to the world

A screenshot or measurement harness may read the world, and may open a copy of
it; it must never write into the live database. On **2026-12-15** the live world
was found holding a third account — `shot@local.invalid`, id `shot-user`,
`created_at` 0, role `user` and **owner of `society`** in `world_access` — left
by an ad-hoc capture session that inserted a user straight into `world.db` and
never removed it. It was deleted (with its membership row) the same day, and the
two seed accounts were re-read to confirm they were the only ones left.

The rule that follows — **a harness never opens a world it did not create** — is
no longer advice: it is [`scripts/lib/harness-world.mjs`](../scripts/lib/harness-world.mjs),
the door every harness goes through.

- **`ownWorldDir()`** is the only way a harness gets a directory for a world: a
  `mkdtemp` under the OS temp directory that this process remembers making.
- **`scratchEnv(dir)`** builds the environment of a server it boots, forcing
  `DATA_DIR`, `DB_FILE`, `MEMORY_FILE` and `USERS_SEED_FILE` inside that
  directory and *deleting* the inherited ones, so the deployment's own paths
  cannot arrive through `process.env`.
- **`assertOwnDb(file)`** is the door of every direct SQLite read: a file outside
  a directory this run created is refused, and the message names the rule.

A harness that has to *inspect* a world it does not own reads it through the
store's **read-only door** — `new Store(file, undefined, { readOnly: true })`
(`StoreOptions.readOnly`). That door creates nothing (no directory, no pragma, no
migration, no bootstrap) and sets `PRAGMA query_only`, so SQLite itself refuses
any statement that would change a row: looking at a world can never be editing
it. `scripts/probe-llm.ts` is the one that needs it — it asks the deployment's own
saved configuration a question — and before 2026-12-15 it opened `data/world.db`
the ordinary way, which migrates and bootstraps the file it is pointed at.

The debris is now reported instead of remembered. At boot the server logs **one**
warning listing the accounts this world did not create — a row with no
`created_at`, or an address in a domain no message can reach (`.invalid`,
`.test`, `.example`, RFC 2606/6761) — `GET /api/admin/debris` serves the same list
to the administrator of the world, and **Admin → Diagnostics** shows it. Nothing
is deleted from there: the rows are the deployment's, and removing them is a
hand's work with a `select` and a `delete`. An account inserted by a harness is a
password with a default value on a world somebody owns.

## Running it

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
# Nothing is built locally: push, let CI verify and publish, then
./scripts/deploy.sh         # the game host pulls :latest from GHCR, the unit restarts
# a deployment names its own host: DEPLOY_HOST=blast@<GAME_HOST> ./scripts/deploy.sh
# (the script's default is the documentation placeholder 192.0.2.10)
```

A machine that deploys can keep that one line in **`.env.local`** (git-ignored, mode
600) instead of exporting it every session: the script reads only `DEPLOY_HOST`
from that file when the environment names none, and it prints nothing from it.
The address is configuration — it never enters the tree, the history or a log.

**Since 2026-12-02 nothing of ours builds or tests the project** (session 101).
The old split — an x86 build host that typechecked, ran the suite and built the
images, a third machine that carried them over `ssh` — is gone, and with it the
whole class of "the build host is offline" sessions:

1. a push to `main` starts `.github/workflows/ci.yml`: `npm run typecheck`, the
   whole suite on four shards, the two bundles, the two **multi-architecture
   images** (`linux/amd64` and `linux/arm64`, one manifest list — both built on
   every run, arm64 emulated by QEMU, since 2026-12-23, D104), a boot check of
   both images (the server bundle runs; nginx serves the SPA and proxies
   `/api/health` to a stub `game-server`), the arm64 half started under QEMU
   (arm64 node, both bundles), and — since 2026-12-15 — **the real server image
   started against an empty directory**, asked `/api/health` and then
   `/api/status` twice, with the run failing unless the world's tick advanced and
   the stall watch reported it moving: the image a host pulls is one CI has
   actually booted (D71);
2. a green run publishes them to
   `ghcr.io/blastbeng/ai-society-game-{server,web}` under `sha-<commit>` and
   **then** moves `:latest` onto that commit — never before, so an image the game
   host can pull is always an image of a commit that passed everything;
3. `./scripts/deploy.sh` waits for `sha-<commit>` to answer on the **game host's
   own** view of the registry, pulls `:latest`, checks the image's
   `org.opencontainers.image.revision` label against `HEAD` (a newer push that
   moved the alias aborts the deploy instead of downgrading it), copies
   `docker-compose.yml` into the stack directory and restarts the unit;
4. after the restart it waits for `/api/health`, prints `/api/status`, and reads
   the revision label out of the **running** container — the deploy ends on this
   commit or fails loudly.

The project site in [`site/`](../site) is published by its own workflow
(`.github/workflows/pages.yml`), which is a static directory and no build step.
Two constraints decide whether that workflow can be green, and only one of them
is about versions:

- **the pair must speak the same artifact API** — `actions/upload-pages-artifact`
  uploads through the API its `actions/deploy-pages` version reads. The pair is
  `v5`/`v5` (`configure-pages@v6`), which is `upload-artifact@v7`'s API; the old
  `v3` uploaded through the legacy API no v4+ reader sees;
- **the listing that turns the name `github-pages` into an id is eventually
  consistent.** `deploy-pages` resolves the artifact through the Actions *results*
  service (Twirp `ArtifactService/ListArtifacts`), not through the REST API, and an
  artifact finalised a fraction of a second earlier can be missing from that
  listing for tens of seconds
  ([actions/deploy-pages#451](https://github.com/actions/deploy-pages/issues/451)).
  The failure reads as a version problem — *"No artifacts named `github-pages`
  were found"* while the run's own ARTIFACTS section lists it — and it is not: a
  re-run does not recover it, it uploads a **second** `github-pages` and the next
  lookup answers *"Multiple artifacts … count is 2"*. On 2026-12-15 that is what
  kept the workflow red after the version pair was already correct.

So the workflow asks the service the action will ask: a step between the upload
and the deploy takes the `Actions.Results:<run>:<job>` scope out of the runtime
token's claims — the two backend ids the client would send — and polls
`ListArtifacts` until `github-pages` is listed, for at most five minutes, then
hands over. It waits on an **answer**, not on a guessed number of seconds, and it
fails with a line that says what was waited for. The step is an **action**
(`actions/github-script`), not a shell step: the runner injects
`ACTIONS_RUNTIME_TOKEN` and `ACTIONS_RESULTS_URL` into an action's environment,
and a `run:` step that reads them dies on `unbound variable`. If the variables
are missing the step warns and waits a bounded 60 s instead, so a deployment can
never be failed by its own probe.

Deployment is **only** through the systemd unit; `docker compose up -d` is not
the supported path. The unit runs `docker compose up --abort-on-container-exit`,
so there is never a second copy of the world, and its `ExecStartPre` pull is the
host's own independent auto-update (compose declares `pull_policy: always` for the
same reason: the game host has no toolchain and trusts the registry, not a stale
local image).

The game host is `DEPLOY_HOST` (placeholder `blast@192.0.2.10`): since
2026-12-23 an ARM64 Linux host (D104) running Docker and the systemd template
`docker-compose@.service`, which starts `docker compose up` on
`/opt/docker/compose/<stack>` as an unprivileged user. The stack directory is
`STACK_DIR` (default `/opt/docker/compose/ai-society-game`) and the live world a
tmpfs at `DATA_PATH`. It runs the two containers and nothing else: no Node, no
`npm`, no `docker build`. `scripts/deploy.sh` reads `uname -m` on the host and
refuses an image that is not the host's own architecture — the published tag is a
manifest list carrying amd64 and arm64 — and restarts the unit directly when the
login is root, `sudo -n systemctl restart` otherwise.

**A private package needs a credential to pull.** `ghcr.io/blastbeng/*` is
private, because the repository is, so the game host logs in once with a token
that has `read:packages` — **into the directory the unit pulls with**: its
`DOCKER_CONFIG` when it sets one, the deploying user's `~/.docker` otherwise:

```bash
ssh blast@192.0.2.10 'docker login ghcr.io -u blastbeng'   # token typed at the prompt
# or, from a machine that already holds the token:
GHCR_TOKEN=... ./scripts/deploy.sh                         # logs in there, then deploys
```

When the unit names a directory (`Environment=DOCKER_CONFIG=...`), name it in
`HOST_DOCKER_CONFIG` too: `scripts/deploy.sh` then carries it on **every** docker
call it makes on the host — the login, the manifest checks, the pulls, the image
and container inspects — so a deploy cannot leave behind a credential the next
boot will never see. Nothing about that credential lives in this repository; it
lands in the config the unit reads, beside the Docker Hub one.

**The credential is one 1.9 kB mutable file, and the boot no longer depends on it**
(measured 2026-12-09, session 137: the world was **down for 44 minutes** after a
reboot). In the six hours before that reboot the file was rewritten without the
`ghcr.io` entry — the deploy went on working, because the daemon still held the
token, and the boot answered `unauthorized` in `ExecStartPre`, created no container
at all, and nothing else looked. Two host-side pieces now close the class of
failure, both documented file by file in
[`docs/ops/game-host.md`](./ops/game-host.md): a **registry guard**
(`scripts/host/registry-guard.sh`, installed at
`/storage/docker/bin/registry-guard.sh`) runs before the pull in
`docker-compose@.service` and puts the entry back from a root-only copy if it has
gone; and `dockerctl heal` now also starts a stack whose **unit** failed before
creating a container, which before it could not see (it only read containers).

The images carry `ca-certificates` (a `node:*-slim` has no system CA bundle, so
`rclone` fails `x509: certificate signed by unknown authority` while Node's own
`fetch` keeps working) and the `rclone` binary.

| Command | What it proves |
| --- | --- |
| `npm run typecheck` | all four workspaces typecheck (world, llm, web, server) |
| `npm test` | the whole suite, **in CI, never on a workstation**: four shards on GitHub runners (session 101). The suite builds worlds, so it is the one thing a session does not run locally — a number from a laptop is another Node major and not comparable (§8) |
| `npx vitest run <file>` | one file, while a fix is being written. The suite as a whole belongs to CI: the machine that runs the sessions is aarch64, and the deploy host is busy serving the world |
| `git status --porcelain` after a run | **the run wrote nothing into the tree** — the guarantee the old local test watch carried, now asserted by CI after every shard (session 101) |
| `node scripts/chronicle-check.mjs [--min-events 130] [--drift 12]` | **the chronicle can be read backwards** (session 109): boots its own scratch world (own database, own dev web, run from the current source), signs in as its bootstrap admin, walks the forced onboarding, then **leaves the world alone** until it has written past one page on its own, and only then opens the drawer in a real browser. Asserts that a page is a *view* and the record is the table: the count beside the list is the record's own length, the cursor walk reaches every row from the newest to the first, "Load older" appends a genuinely older page (no row twice, newest-first kept), and a kind filter is answered by the whole record. Row identity comes from `data-id`, never from a translated sentence. Counts are compared with a drift tolerance because the world is alive while it is measured; identity and order are exact. Takes the 1600×1000 and 390×844 shots and exits non-zero on any of it |
| `node scripts/paint-check.mjs --login email:password [--mobile --w 390 --h 844]` | **the ground can be painted by a hand**: opens a real session (never `?preview=1`, which draws no state), refuses to go on unless the moved ground the map draws is the ground `/api/world/state` holds, finds dry ground with the engine's own `hitAt` over the whole brush disc, paints a stroke with the mouse (or a held finger on a phone), asserts the form's footprint is on the map, applies it and reads the record back from the state. Exits non-zero on any of it (session 56) |
| `npx tsx scripts/measure-terrain.ts` | **what the ground costs**: the same harness the generator's price is read with — a tile in flooded ground, a tile in fresh ground, one fresh hydrology block, the memo's size and a chunk digest. Session 53 measured 0.0028 → 0.0013 ms (flooded, x86) and 0.0292 → 0.0255 ms (fresh) at digest `02e5eefcd50c`; the next session reads the same three numbers instead of remembering a different one |
| `npx vitest run packages/world/test/determinism.test.ts` | same seed ⇒ same world |
| `npx vitest run packages/world/test/climate.test.ts apps/server/test/climate.test.ts` | the air a hand pushes: the delta at the centre, the ramp and the rim, rain out of dry air with a sky, a band colder under a cold hand, the ceilings, the same-air refusal, take it back, expiry, the snapshot (16 tests) |
| `npx vitest run packages/world/test/orders.test.ts apps/server/test/player.test.ts` | **a request on the ground** (session 149, 12 + 11 tests): the record round-trips and a malformed one is dropped, a body hears only an ask in reach and only for a shape of idea its own hands carry, one pair of hands at a time and the release pass when a taker puts the work down, the world closing it once (`raised`/`expired`), and end to end — a body holding a raiser that never fires takes the ask, walks to the site and raises the heap (`order.structureId === heap.id`); on the server: `NO_IDEA` when the Codex holds nothing that raises matter, `TOO_MANY_ORDERS`, `TOO_SOON`, the request in `rt.sim.orders`, the take-back, and 401 without a session |
| `npx vitest run packages/world/test/ground.test.ts apps/server/test/ground.test.ts` | the ground a hand moves (15 tests): matter conserved to the millimetre, no border and no chunk seam, the material laid on the planet's lowest ground and never on an earlier slide, the tile/level/water/air/walk reading it, the band's caches dropped, the act journaled with its before and after, the refusals, the take-back, and a dug basin holding a flat surface |
| `npx tsx scripts/measure-water.ts --seeds 1234,42,7` | can a thirsty body actually get a drink: from every sampled place of a ±240-tile square, the shipped walker is followed until it stands at a bank (cap 600 steps). Prints the places the flood cannot label, the arrivals and the mean walk — the number behind the disc's growth (session 32: 92.5 % → 99.3 %) |
| `npx tsx scripts/measure-water-shift.ts` | the same question on ground a **hand has moved**: a bowl of 30 m over four tiles at (-3192,-1662) is in force, and the shipped action layer is stepped from a deterministic sample of the places the flood can label. Prints the labelled places, the ones with no step, the illegal steps and the bodies that drink. Baseline (session 41): **12/219 refused, 35/40 drank, mean 30.1 ticks**; after the fix **0/219, 40/40, mean 5.9 ticks** |
| `npx tsx scripts/measure-shore.ts --seed 1234 --radius 160` | **what a coast is shaped like**: a 320 × 320 square of a seed, every wet tile with a dry neighbour walked offshore (always to the deepest wet neighbour) while the water's depth is read tile by tile. Prints the share of shores whose first step is wadeable, the share with a step of more than a metre, the median rise per tile and the depth profile per tile out, sea / lake / river apart, plus the square's digest so a change of numbers cannot hide behind a change of shape. Session 82: sea, seed 1234 — wadeable 91.7 % → **100 %**, a > 1 m step on 40.5 % → **0 %**, 0.84 → **0.27** m/tile, digest `e53b6da1b072` → `ba2dfcd6063d` |
| `npx tsx scripts/measure-moonlight.ts --seeds 1234,42,7 --days 90 --step 20` | how dark the night actually is: the shipped `sightTilesOf` sampled over 90 simulated days, per seed — the darkest, median and brightest night, and the share of deep-night minutes reaching 17/18/19/20 tiles (session 34: 16.00 / 16.00–16.12 / 20.00, 34–37 % at 18 or more) |
| `npx tsx scripts/measure-bodysheet.ts --seed 1234 --days 200` | **what the live view costs, and what moving a mind's records off it saved**: the band stepped and deliberated as the server does, gateway off, and three sizes on the same state — the live view a map reads, the records the per-second feed used to carry, and the whole simulated state — with the wall time of building each. Session 142: 100 days (18 bodies, 181 records) → records **169.2 kB of 212.8 kB (79.5 %)**; 200 days (17 bodies, 233 records) → **221.6 kB against 30.2 kB (88.0 %)**, 0.55 against 0.54 ms — ≈ 0.95 kB and 2.4 µs per record, so the cost grows with the age of the world |
| `npx tsx scripts/measure-heaps.ts --seed 1234 --days 400` | **what the heaps a band raises actually are, sampled while it lives**: steps the band as the server does, gateway off, and every `--every` days (default 5) prints the living bodies, the cumulative births and deaths by cause (a corpse is culled once decayed, so the count is taken as it happens), and the heaps standing — count, **median height**, how many are under 0.30 m and the ground the rules claimed. Session 143: before the fix the deployed world held **124 heaps, median 0.10 m, 121 under 0.30 m**; on the fixed tree the same seed runs to day 395 with **50 heaps, median 1.51 m, none under 0.30 m** and **12 alive**. Session 146 adds two columns read from the same run: the band's mean **wind burden** (`Body.windKcal`, kcal per body-day) and the **day the first heap was raised** — seed 1234 first heap **day 10** (34 standing by day 110), seed 7 **day 50** (15 by day 110, which the old cold-minute condition never reached in 1 000 days) |
| `npx tsx scripts/measure-lee.ts --seed 1234 --days 150 --sample-hours 6` | **who a heap's warmth belongs to, and whether the trial that judges it is right**: steps the band and the deliberator as the server does, gateway off, and every `--sample-hours` prints the heaps in a lee, a histogram of how many heaps reach a body that stands in one and the **winner's share** of the summed shelter (a share near 1 is one heap doing the work, near 1/n a band whose windbreaks overlap), then the per-heap credit against one heap's own labour, then every trial the run closed re-read at the end, and finally **every candidate window scored against the truth** — each heap's own rate over its whole standing life — for both readings (`total` inside the window against the whole labour, `rate` inside the window against the life rate). Session 148: 150 days, 38 trials, **5 worth** under the old reading against **19 of 38 that really paid**; 40 heaps scored, the 3-day **total** reading right **27.0 %** of the time (27 false negatives) and the 3-day **rate** reading **91.9 %** (1 false positive, 2 false negatives) |
| `npx tsx scripts/heap-sheet.mts` | **what a raised heap looks like at the map's own scale, drawn by the shipped painter**: takes the masses an invented rule really carries (`STRUCTURE.MATTER_MIN_KG`…`MATTER_MAX_KG`), measures each with `heapBaseM` / `structureHeightM` from `@ais/world` and paints it with the game's own `paintHeap`, at 1× and at the follow zoom, beside the slab the same mass used to be drawn as (the replaced formula, quoted from `4cf79de^` and imported by nothing). Needs a dev server (`AIS_WEB_URL`, default `http://127.0.0.1:5173/`) because the drawing runs in a real browser; writes `docs/verification/heap-shape-145.png`. Session 145: 400 kg → **0.52 m on a 1.50 m base (18.8 px at 1×)**, 9 600 kg → **1.51 m on 4.32 m (54.4 px)**, against an adult 64 px; the old slab over a claimed 12 m base: **0.01–0.15 m (0.2–5.5 px)** |
| `npx tsx scripts/measure-ideas.ts --days 200 --seeds 1234,7` | the S3 gate measured: ideas conceived, copied, adopted, forgotten, lost and **rediscovered** over simulated time, gateway off (`--step 0.05` runs at the deployment's own tick) |
| `npx tsx scripts/measure-demography.ts --days 3000 --seeds 1234,42,7,99,5,13 --sample 200 --step 8` | who is alive and why not: births and deaths by cause, the age structure, how many women could conceive, and **which way each fat reserve moved** — the number that proved the band was spending its fertility once (session 29). Since session 114 it also prints `camp`: where the band holds its ground, how many days it has held it, how many grounds the run has used and the share of the ground already picked. **Since session 122** it prints the dead by cause *and band* (infant/child/adult, mean age), the exact `conceived` count, the pool a birth can come from (`adultWomen`, `fertileWomen`), the stores as stress (`thirsty`, `emergencyWater`, `hungry`, `thin`) and the run's own totals (`startAlive`, `bornInRun`, `diedInRun`, `bodiesHeld`, `everLived`). The heavy runs are dispatched on CI, never locally: `gh workflow run measure-demography.yml -f days=1000 -f sample=100 -f step=4` (one runner per seed, artifact kept 30 days) |
| `gh workflow run measure-demography-matrix.yml -f days=1000 -f sample=100 -f step=4 -f cycle=body` | **the growth matrix of programme unit 5** (session 160, issue #17): the 2×2×2 of the harness's own controls (`mind` ask/quiet × `store` keep/control × `skill` keep/control) across seeds 1234 / 7 / 20260101 as 24 parallel jobs, one artifact per arm and seed; `-f cycle=fixed` dispatches the same 8 arms with the nursing cycle's calendar control (`--old-cycle`). `gh workflow run measure-demography.yml -f days=2000 -f cycle=body|fixed` runs the full arm at a longer horizon |
| `npx tsx scripts/measure-share.ts --days 30 --seeds 1234,7 [--off|--nopay]` | **what a share of a meal does, and what it costs**: steps the band as the server does, gateway off, and prints per seed the shares, the kcal that moved, givers/fed, distinct pairs, the bodies ending the run owing a meal (`debtKcal`) and **owed by somebody** (`creditors`), the total debt standing, the meals that **paid a debt** and the kcal of debt they cancelled, deaths, and the energy distribution (mean, min, spread). `--off` sets `BODY.SHARE_FRACTION` to 0 before the world is seeded; `--nopay` removes the claim of a debt (`SHARE_CREDITOR_BELOW` → `SHARE_RECEIVER_BELOW`), so the same seed is read with and without the account's two sides (session 100: seed 1234 → 166 shares / 18 327 kcal on, 0 off; session 102: 168 shares / 11 935 kcal of debt standing without the claim, 192 shares / 5 487 kcal with it) |
| `npx tsx scripts/measure-hand.ts --days 30 --seeds 1234,7 [--off] [--noseek]` | **what carrying a meal for a debt does**: steps the band as the server does, gateway off, and prints per seed the meals **handed over from a body's hands** (`fromHand`) and the kcal that reached a mouth that way, how many bodies ever carried, how many ever **walked a carried meal to the one it owes** (`seekers`), the fullest hands the run produced, the kcal still carried at the end, the bodies ending the run owing a meal and the total debt standing, plus the demography. `--off` sets `BODY.HAND_KEEP_FRACTION` to 0 and `--noseek` sets `BODY.HAND_SEEK_TILES` to 0, both before the world is seeded. Session 113: seed 1234 → 162 carried / 15 669 kcal, 17 carriers (peak hands 415 kcal), debt standing **636 on / 5 574 off**; seed 7 → 4 / 338 kcal, 3 carriers, debt 0 on / 47 off; demography unchanged. Session 116 (`--noseek`): seed 1234 → **17 seekers**, debt **353 on / 636 off**, peak hands **373 / 415**, 17 living on / 18 off (one hypothermia death); seed 7 → 2 seekers, 6 carried / 480 kcal on against 4 / 338 off |
| `npx tsx scripts/measure-collective.ts --days 20 --seeds 1234,42,7` | **what a group decides together, and who it follows**: steps the band as the server does, gateway off (the no-model fallback), and prints per seed the groups convened, the decisions chronicled, the minds bound and how far each was diverted, the orders that **travelled** (tells, bodies reached, carriers, hops), and the second form a decision takes — **led decisions**, the distinct leaders followed, the mean number of distinct followers of a led body, how many living bodies cross `MIN_FOLLOWS`, and the whole standing distribution. Session 111: seed 1234 → 6 of 8 divided groups led, 6 leaders, mean 10.17, `followedNow` 17/18. Session 112 (distinct followers, credited on adoption): 4 of 8 led, 2 leaders, mean 4.5, `MIN_FOLLOWS` crossed by **11 / 4 / 6** of 18 on seeds 1234 / 42 / 7, distribution `[11, 8, 6, 5, 5, 5, 5, 5, 5, 4, 4, 2, 2, 2, 1, 1, 0, 0]` on seed 1234 |
| `node scripts/capture.mjs --url 'http://127.0.0.1:5173/?preview=1' --out docs/verification/x.png` | screenshot of the real renderer. Every shot is squeezed with `pngquant` before it lands in the tree (~2.9×; `--no-shrink` opts out) — see *Screenshots: an archive that is curated* |
| `CHROMIUM_PATH=/usr/bin/google-chrome node scripts/capture.mjs --fresh --follow first --zoom 2 --time 720 --w 1600 --h 1000 --out /tmp/x.png` | **a band, without anybody's password**: `--fresh` boots a scratch world in a temp directory (its own `world.db`, `USERS_SEED_FILE` pointed at nothing, never `./data`), signs in as the seeded admin with the bootstrap password, walks the forced onboarding with a password the run invents, hands that session's cookie to the browser and photographs the **real band** through the shipped renderer — the shot the art gate owed. `--warp <days> [--warp-budget s]` drives that world forward first, at the speeds it can actually live (measured, ~51 world-minutes per real second, so a day is ~28 s) and stops on the moment asked for; `--warp 25` is a ~20-minute shot on x86. `--poses` stands upright / walking-to-bed / lying / decaying bodies around the centre for a renderer shot. Flags are switches: `--fresh --poses` is two of them. Run it on the x86 host — the Pi's memory no longer holds a full-screen software-GL world beside its containers (session 84) |
| `node scripts/measure-deck.mjs --time 480 --out /tmp/deck` | **where the weather layer actually is**: the same place and minute photographed twice (deck on, deck off) and subtracted, then printed as `{share, min, max, box}` plus each cloud's own position and its shade's offset. `min` is how much the layer darkens the grass (a positive `min` means it only brightens, i.e. no shade), `max` how bright the cloud is, `box` what part of the frame it touches. Options `--cloud --x --y --zoom --w --h --alpha --shadow-alpha`; session 47 used it to prove the shade follows the sun through one day |
| `node scripts/chat-shot.mjs 'http://127.0.0.1:5173/tools/chat-harness.html' docs/verification/chat-390.png 390 844 mobile` | **the conversation window, measured**: photographs `apps/web/tools/chat-harness.html` (the window alone, shipped CSS, canned transcript) and writes the numbers beside the shot — where the header, thread, tray and composer are, whether the composer is inside the viewport, horizontal overflow, and every touch target's height. On a phone it also **simulates the keyboard** (`?keyboard=1`: the visual viewport shrinks to 55 %) and measures whether the composer is still in sight. URL options `?lang=en`, `?empty=1`, `?keyboard=1` |
| `node scripts/capture.mjs --url http://127.0.0.1:5173/ --login email:password --talk --talk-say 'Hai acqua?' --out docs/verification/x.png` | the **real window over the real map**: signs in, selects the first living body, presses the sheet's own door and — with `--talk-say` — sends one line and waits for the answer (`--select <bodyId>` picks another body) |
| `node scripts/gesture-check.mjs --url 'http://127.0.0.1:5173/?preview=1'` | **the map can be moved**: a browser presses, drags, holds, pinches, wheels and types at the canvas, reads the engine's own pointer state and **exits non-zero** if any of them is dead (11 assertions, session 45). Needs a WebGL2 browser; on the x86 host run it with `CHROMIUM_PATH=/usr/bin/google-chrome` against a `vite --host 127.0.0.1` dev server there (the Pi's `/usr/bin/chromium` **does** do WebGL2 through ANGLE/SwiftShader with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` — session 47 corrected the earlier "the Pi has no WebGL2" claim — it is slow, so a frame can take seconds) |
| `node scripts/capture.mjs --url http://127.0.0.1:5173/ --panel llm-providers --login email:password --out docs/verification/x.png` | a **real-session** shot of a window instead of the map: it signs in through the API, opens Admin → the model gateway through the rail, shows that tab, and falls back to a CDP capture when the blurred veil over an animated canvas never gives Playwright a stable frame (`--panel llm-endpoint\|llm-providers\|llm-chains\|llm-health`) |

### Screenshots: an archive that is curated, not accumulated

A screenshot is evidence the repository **keeps** — the art gate and every
session's verification table point at one. But kept is not the same as piled up:
on 2026-11-27 the tree held **190 shots in 137 MB**, and `docs/verification`
alone was ~140 MB of the 149 MiB pack, i.e. **85 % of the whole repository** was
pictures, growing by ~5 MB per session and never shrinking.

What the archive is now:

- **A shot is kept because a document points at it.** Session 96 deleted the
  **22 shots no document referenced** (10.9 MB) — leftover captures of windows,
  phones and confirmation dialogs whose section had been rewritten around a
  newer shot. When you replace a shot, delete the one it replaced.
- **New shots are squeezed on capture.** `scripts/capture.mjs` runs `pngquant
  --quality=70-90 --strip` on every shot it writes and reports `sqz:
  "pngquant"` in its JSON (measured on `s96-rain-1x-1600.png`: 1 590 281 →
  581 665 B, ~2.9×, streaks and faces intact). `--no-shrink` keeps a shot whose
  whole point is a subtle gradient. Without `pngquant` installed the shot is
  written as it was: evidence matters more than its size.
- **Sizes are quoted, not assumed.** `du -sh docs/verification` and `git
  count-objects -vH` are the two numbers, and a session that adds shots says
  what they did to them.
- **The object database is not rewritten under a live session.** `gc.auto` and
  `maintenance.auto` are **off** in this checkout: Aider's Python side keeps a
  cached object database for the whole life of a task, and a repack turns its
  cached loose objects into a pack it does not know about — the symptom is
  `Unable to list files in git repo: BadObject: b'…'` on a repository that
  `git fsck` calls clean (2026-11-27). Pack by hand, with no task running.

Deliberately **not** done: rewriting history to drop the old blobs
(`git filter-repo --path docs/verification --invert-paths` would take the
pack from 149 MiB to ~10 MB) — it changes **every commit hash**, and these
documents quote hashes as their archaeology ("recover from commit `92ab9bb`",
the digest a measurement was taken at). The repository is two orders of
magnitude below GitHub's limits; the archaeology is worth more than the bytes.
If the pack ever becomes a problem, that rewrite is the decision to take, with
this paragraph as its starting point.

### Continuous integration — the build

`.github/workflows/ci.yml` is the build: not a second opinion on a build that
happens elsewhere. **Since 2026-12-02 (session 101) no machine of ours compiles,
tests or packages this project** — the x86 build host was retired with the class
of sessions that began by noticing it was offline, and the machine that runs the
sessions is aarch64 and slow on purpose: it writes code.

Triggers: every push, every pull request, `workflow_dispatch`, and a weekly cron
(Monday 04:00 UTC), the run that notices dependencies moving while nobody pushes.

| Job | What it does |
| --- | --- |
| `typecheck` | `npm ci` + `npm run typecheck` (all six projects) |
| `test (shard N/4)` | the whole suite across four runners, `--shard=N/4`, two threads each (the config's own cap), then asserts the run left the checkout clean — a suite that writes into the tree fails the shard |
| `build` | `npm run build`, then `apps/web/dist` + `apps/server/dist` handed over as one `dist.tgz` artifact |
| `images (linux/amd64)` | both Dockerfiles built **for the deploy host's architecture**, pushed to GHCR as `sha-<commit>` when this is `main`, `:latest` moved onto that commit only once **both** exist, pulled back and **booted**: the server prints its node version and proves `/app/server.cjs`; the web image gets a `game-server` stub on a user network, serves the SPA and proxies `/api/health`; both are checked for `amd64` and for the revision label the deploy reads |

- **The tag is the commit.** `sha-<commit>` is immutable; `:latest` is an alias CI
  moves only after a fully green run, so the game host pulls a commit that passed
  everything, and `scripts/deploy.sh` compares the pulled image's
  `org.opencontainers.image.revision` with its own `HEAD`.
- **The alias moves once, after both images exist**: a run that pushed a server
  and then failed on the web leaves `:latest` where it was, so a deploy either has
  both halves of a commit or neither.
- **No emulation cost**: neither Dockerfile compiles anything (they copy the two
  bundles), so the image build is a base pull and a `COPY`; the layer cache is per
  image (`type=gha,scope=server|web`).
- **Node 22**, the major of both Dockerfiles and of the deployed container;
  `node:sqlite` needs no flag from 22.13 on.
- The web image does not start on its own: `deploy/nginx.conf` resolves
  `game-server:8080` at startup, and without that name nginx exits. The boot check
  therefore supplies the name (a stub container on `ci-net`) instead of relaxing
  the check — the first run of this job failed exactly there, which is why the
  check exists.
- **The restore drill** (`.github/workflows/restore-drill.yml`, nightly at
  04:17 UTC and `workflow_dispatch`, plus a push to `main` that touches the
  restore path): `scripts/restore-drill.sh` builds the real server image from
  the commit, generates a small fixture world (seed `restore-drill`, a few
  seconds, ~21 kB gzipped), pauses it through the real API and lets its graceful
  shutdown freeze a `VACUUM INTO` snapshot through the real `rclone` binary to a
  throwaway local remote. A second container cold-boots with an empty tmpfs
  `/data` and the restored `/api/status` must carry the fixture's exact tick,
  event count and digest. The drill then replaces the snapshot with a corrupted
  (valid gzip, not SQLite) and a truncated copy and requires each to exit
  non-zero with a named error (`integrity check failed` / `no world to restore`)
  without serving `/api/health` or claiming a restore. It never touches the live
  host, the live database or the cloud; it publishes a local `DRILL_PORT`
  (default `18091`) and keeps every file under a temporary directory. No binary
  snapshot is committed — the fixture is made on the spot by the image under
  test, so it always matches the schema of the commit (D95).
- **What it does not prove**: that the deployed world is running this commit. The
  images job boots the real server image against an empty `/data` and checks
  that it ticks (session 155), and the restore drill proves a cold boot restores
  a snapshot and refuses a broken one (session 180); the deploy's own check
  remains `/api/health`, `/api/status` and the running container's revision, so
  a green run means "this commit can be deployed", never "this commit is
  deployed".
- **When CI refuses to run, the gate runs on the fallback build host** (owner's
  decision, 2026-12-08). CI is a metered service on a private repository: on
  2026-12-08 every job of every run was refused before a runner started (*"recent
  account payments have failed or your spending limit needs to be increased"*),
  while the same account's public repositories kept running. A session that meets
  a **refusal** (billing, spending limit, quota, an outage — not a red test) must
  first look the secondary path up in `aiderdesk_ai-society-game_memory` and then
  in `aiderdesk_global_memory`/persistent memory, where the machine and its
  account are kept; the address is infrastructure and is **deliberately not
  written in this repository**. There it reproduces these same commands —
  `npm ci`, `npm run typecheck`, `npx vitest run`, `npm run build`, the two
  `linux/amd64` images when needed — and the result is reported as **"verified on
  the fallback host"**, never as a CI run. It does not make a red CI green, it
  does not license skipping the suite, and it does not replace GHCR as the source
  of a deployed image.
- **If the fallback host is offline too, the gate runs on the game host (§7), in a
  container, as the last resort.** The order is **CI → fallback build host → game
  host**. LibreELEC has no node and no npm, so the build is a throwaway `node:22`
  container (`node:22-bookworm-slim`, the major CI and the images use) over a
  directory made for it, never a package installed on the host; it must be **capped
  at two threads** (the running world holds most of the RAM) and must **never touch
  the running stack** — no `docker compose` command, no write into
  `/storage/docker/stacks/ai-society-game/`, no restart, no deploy image built
  there; the directory is deleted after the reading. Its result is reported as
  **"verified on the game host (container)"**, the weakest of the three, and the
  deploy rule is unchanged: images come from GHCR.
- **Owner-authorized exception, once (2026-12-09, session 135).** When CI was
  **billing-refused on every push** (not a red test), the fallback build host was
  unreachable, and `:latest` on GHCR was **25 commits behind `HEAD`**, the owner
  explicitly asked to build the image on the game host and deploy. That was done
  **as a one-off, not a new path of record**: source exported with `git archive HEAD`,
  the two CI commands run in a `--cpus=3 --memory=2300m` throwaway `node:22` container,
  both `linux/amd64` images built natively with `org.opencontainers.image.revision=HEAD`,
  pushed to GHCR as `sha-<HEAD>` **and** `:latest`, then restarted through the
  **unchanged** `scripts/deploy.sh`/systemd unit (which verified the manifest, the
  revision label and the arch, and the running container's revision). The build tree
  and the write-scoped GHCR login were removed afterwards. **The default stays
  CI → GHCR → deploy; the game host stays a last resort for a reading, never for a
  deploy**, and this exception is recorded so no later session repeats it by habit.
  `project_vision.md` §"Session 135" (D52) is the binding record.
- **2026-12-09 (session 137): CI is still refused on every push** — the same
  billing annotation, rejected in 1–4 s before any runner starts (run `48238657647` on
  `8fdeab3`, **3 s**, no step executed) — and the fallback
  build host did not answer (`No route to host`). This session's unit touches **no
  TypeScript**: two shell scripts, `docs/ops/` and this documentation. The suite was
  therefore **not** staged on the game host either — there is nothing a typecheck or
  a vitest file could have said about a `docker login` directory — and that is
  declared rather than papered over: the evidence this session owes is the guard's
  own table in [`docs/ops/game-host.md`](./ops/game-host.md) and the
  sandbox/cap greps in [`MEASURE.md`](../MEASURE.md#session-137--the-boot-path-that-kept-the-world-down-2026-12-09).
  The next session that touches `packages/` or `apps/` owes the suite again.
- **2026-12-09 (session 138): CI is still refused**, identically — the run on
  `fc7c543` (`48238750017`) failed at 3 s with *"the job was not started because
  recent account payments have failed or your spending limit needs to be
  increased"* on every job, no step executed. This session's unit also touches **no
  TypeScript** (documentation only — two current-status claims the code had outgrown
  were corrected), so the suite was not staged on the game host either; the evidence
  is the four closure audits plus the live idle reading in
  [`MEASURE.md`](../MEASURE.md#session-138--the-audits-on-the-tree-and-the-live-world-and-the-two-stale-declarations-2026-12-09),
  all run without a build. The baseline therefore remains the last green CI run, and
  the next session that touches `packages/` or `apps/` owes the suite again.
- **2026-12-09 (session 139): CI is still refused**, identically — at the start of the
  session the run on `cc7e6a5` (`48259080409`) failed at 3 s with the same billing
  annotation on `typecheck` and all four `test` shards, no step executed, and the
  session's own push (`d222a05`, run `48261230920`) failed the same way in 5 s. This session's unit is a
  **shell script plus a systemd timer on the game host** and touches no TypeScript, so
  the suite was not staged anywhere; its evidence is the delivery table in
  [`docs/ops/game-host.md`](./ops/game-host.md) §4 (a real Telegram message id, the
  suppression, the recovery) and the four closure audits in
  [`MEASURE.md`](../MEASURE.md#session-139--the-watcher-that-says-the-world-is-down-2026-12-09).
  The next session that touches `packages/` or `apps/` owes the suite again, and cannot
  get a green baseline until the billing block is lifted.
- **2026-12-09 (session 140): CI is still refused, and this session owes the suite — so
  it was staged on the fallback build host.** The run on `0c804f4` (`48261400584`) failed
  at 3 s with the same billing annotation, and this commit's own push
  (`cefee51`, run **`48280676212`**) failed at 5 s, no job started. Unlike sessions
  137–139 this unit **does** touch `packages/world`, so the owed evidence is a real
  run at the declared tier: `npm run typecheck` **EXIT=0** across the seven projects on
  the exact tree the commit carries (the twelve changed files checksummed against the
  host's copy, `md5sum -c` all OK), the ten draw-affected files **10 files / 147 tests /
  0 failed / 207.89 s**, and the full suite when the fixes landed **143 files /
  1 519 tests / 0 failed, re-run whole on the committed tree at **264.22 s, EXIT=0**.
  Tables in
  [`MEASURE.md`](../MEASURE.md#session-140--a-band-is-a-sample-of-a-population-not-one-of-a-handful-of-templates-2026-12-09).
  The baseline of record is still the last green CI run; nothing here is a substitute
  for it, and the block is on the owner's account, not on the tree.
- **2026-12-13 (session 150): CI is still refused — it is the account, not the tree — and the
  owner asked for the build on the fallback build host and for the deploy.** The run on
  `b1a77e4` (`49138386133`) is the same refusal as every run since 2026-12-08: `typecheck` and
  the four `test` shards `completed / failure` in **5 s with no step executed**, `build` and
  `images` skipped, and the annotation on each job is *"the job was not started because recent
  account payments have failed or your spending limit needs to be increased"*. Actions is
  metered **per account, not per repository** — the included minutes are one pool shared by
  every private repository the account owns, and the spending limit is account-wide — so a
  private project's CI can stop while the same account's public repositories keep running. The
  last green run of record is still `2804e4aa` (2026-12-08 05:21Z).
  The build was therefore reproduced on the **fallback build host (§7)** with CI's own commands,
  natively (x86 → `linux/amd64`, no QEMU), at the commit on `main`: `npm ci` 271 packages,
  `npm run typecheck` **EXIT=0 on all seven projects** (9 s), `npx vitest run` **144 files /
  1 559 tests / 0 failed / 267.42 s**, the tree **clean** afterwards (the CI job's own assertion),
  `npm run build` → web `assets/index-Bxf2el8x.js` **1 215.98 kB (gzip 378.57 kB)** and the
  server bundle **3 026 259 B**. Both images were built and pushed to GHCR as
  `sha-b1a77e46…` **and** `:latest`, with `org.opencontainers.image.revision` = HEAD; pulled
  back and checked: `arch=amd64`, revision = HEAD, server bundle present, `node v22.24.0`,
  `rclone v1.76.1`. The deploy then ran **unchanged** (`scripts/deploy.sh`): revision
  `bf5d90924a40` → **`b1a77e4655f2`**, `/api/health {"ok":true,...}`, the served bundle
  `assets/index-Bxf2el8x.js`, and **the world was not reset** (tick 320 384 → 320 462, events
  36 727 → 36 734). Live cost on the deploy host, no browser open: **5–6 % of one core**
  (a 43 % spike at the save), RSS **426 MiB**. This is not a CI run and does not make a red CI
  green: the default stays **CI → GHCR → deploy**, and the exception is recorded (D66) so no
  later session repeats it by habit.

---

## The reference deployment

Two machines and one registry; the registry is the only place they meet.

| Host | Address | What it is for | State (2026-12-02) |
| --- | --- | --- | --- |
| CI + registry | GitHub Actions (`.github/workflows/ci.yml`) and `ghcr.io/blastbeng/ai-society-game-{server,web}` | typecheck, the whole suite, the bundles, the `linux/amd64` images and their boot check; publishes `sha-<commit>` and `:latest` | the only place anything is built or tested (session 101) |
| game host | `root@192.0.2.10` — LibreELEC, hostname `gamehost` | pulls `:latest` from GHCR and runs the two containers under `docker-compose@ai-society-game`, publishing `18090` | reachable; carries `b1a77e4655f2` (session 150) |
| model gateway | `LITELLM_BASE_URL` | the only exit for every LLM call | see `Admin → LLM` |
| workstation | wherever the session runs | writing code, `git`, `scripts/deploy.sh`, the `measure-*.ts` harnesses, screenshots | aarch64 and slow on purpose: it never builds an image and never runs the suite |
| fallback build host (2026-12-08) | **not written here on purpose** — the address and account are in `aiderdesk_ai-society-game_memory` / `aiderdesk_global_memory` and in persistent memory | reproduces exactly what CI runs (`npm ci`, `typecheck`, the whole suite, the bundles, the two `linux/amd64` images) **when GitHub Actions refuses to start jobs** (billing, limit, quota, outage); the result is reported as "verified on the fallback host", never as CI | reachable; used for the first time on 2026-12-08 when the account's Actions minutes stopped being honoured; ssh rate-limits repeated connections (one session + log, poll sparingly) |
| last-resort gate, 3rd tier (2026-12-08) | the **game host** below — LibreELEC: no node, no npm, Docker only | if CI *and* the fallback host are unavailable: a throwaway `node:22-bookworm-slim` container over a directory made for it, **capped at two threads**, never touching the running stack; reported as "verified on the game host (container)" | verified reachable 2026-12-08: `node -v` 22.23.5, `npm -v` 10.9.9, npm registry answers (`PONG 770 ms`), ~3.5 GB RAM free while the world runs, 143 GB free on `/storage` |

> **Every address in this document is a placeholder.** The public repository names
> no host: `192.0.2.10` / `192.0.2.11` / `192.0.2.12` are TEST-NET-1 (RFC 5737,
> reserved for documentation), `game.example.com` is an example domain, and
> `owner@example.com` / `member@example.com` are the seed accounts' documented
> defaults. The real values are configuration: `.env` on the machine that runs the
> world, never a file in this repository and never a commit.

**What lives on the game host and not in this repository** — the systemd template,
the healer, and the root-only copy of the registry credential — is written down in
[`docs/ops/game-host.md`](./ops/game-host.md), with the exact lines, the
backups beside each file and the table of how each was proved. A host reset that
loses them is reinstallable from that file plus `scripts/host/`.

The code reaches the game host as an image, never as a checkout: `git` moves the
tree between sessions, `scp` carries only `docker-compose.yml`, and nothing is
copied by `rsync`. The dated history — which sessions ran where, with which
numbers and which failures — is in [`MEASURE.md`](../MEASURE.md); the address of
the retired build host was removed from these documents on 2026-12-02 with the
host itself.
