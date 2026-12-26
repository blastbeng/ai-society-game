# Changelog

One entry per session, newest first. Each says what was wrong, what was built and
the number that proved it. The milestones and their state are in
[`docs/status.md`](./docs/status.md); the measurements and the audits behind
these entries are in [`MEASURE.md`](./MEASURE.md); the decisions that outlive a
session are in [`project_vision.md`](./project_vision.md).

> **About addresses and identities.** The hosts, accounts and addresses named in
> this file are **placeholders** (`192.0.2.10`–`192.0.2.12` are TEST-NET-1,
> RFC 5737; `game.example.com` is an example domain). The real values are
> configuration and never enter the repository. References of the form
> `README §N` are historical: those sections moved on 2026-12-15 to
> [`docs/status.md`](./docs/status.md) (§1 milestones, §6 verifications, §8 known
> limits), [`docs/configuration.md`](./docs/configuration.md) (§3 environment,
> §4 scale parameters) and [`docs/operations.md`](./docs/operations.md)
> (§2 running it, §7 hosts).

- Deployed (2026-12-15, session 155 — **baseline first: CI run `49580965118` on `278dcb4`, success in 8 m 39 s with all eight jobs (typecheck, secrecy, the four shards 148 files / 1 584 tests / 0 failed, build, images); then the deploy itself, run through `scripts/deploy.sh` because CI was green: revision `278dcb417e01` running on the game host, `/api/health` ok and `/api/status` moving**): **the deploy phase was not broken, it was unused — and two things in it really were broken.** The host was serving an image whose `org.opencontainers.image.revision` was eleven commits behind `main`, because every session since the history rewrite had closed with *no deploy* (D66) and a deploy is the only thing that moves a host; the public tree's default host is the documentation placeholder, so there was no single command an operator could run without remembering an address. **The deploy, exactly as the constitution orders it** (CI green → the script → the unit restarts → the image pulls `:latest`): the manifest for `sha-278dcb4…` answered on both images, both pulled `amd64`, the revision label matched `HEAD` before the restart, the compose was carried into the stack directory, and the running container was read back at `278dcb417e01`. The world came back on the minute it was stopped (the shutdown save), then, with nobody acting and no browser open, advanced tick **351 917.749 → 351 970.949** and grew the chronicle **40 590 → 40 595** events; the first scheduled snapshot of the new image is `110.9 MB gz` with `lastError: null` and `history 3`, so the durable copy is working on it. **Fixed in the same pass, found by auditing the pipeline instead of trusting it**: (1) **the pages workflow had been red for three runs, and it had two causes, not one** — `actions/upload-pages-artifact@v3` uploads through the *legacy* artifact API, which the v4+ readers never see, so `deploy-pages` answered *"No artifacts named github-pages were found"* while the run's own ARTIFACTS section listed the artifact (a re-run then said *"Multiple artifacts … count is 2"*); the workflow moved to `configure-pages@v6`, `upload-pages-artifact@v5`, `deploy-pages@v5` — **and the message came back anyway**, because the name-to-id lookup `deploy-pages` does is a read of the Actions *results* service, which is eventually consistent (artifact finalized, `Found 0 artifact(s)` 1.4 s later; actions/deploy-pages#451) and which a re-run cannot recover. The workflow now polls `ListArtifacts` with the run's own runtime token until the artifact is listed, at most five minutes, and hands over only then: an answer, not a guessed `sleep` — written as an `actions/github-script` step, because a `run:` step is not given that token (the first attempt died on `unbound variable`), and green in `49589794956` with the listing answering after 6 s and the site serving 200. (2) **CI had never started the server image it published**: the images job proved the bundle existed and checked nginx's proxy against a **stub** `game-server`, so the real server was never asked the two questions every gate asks before a host pulls it. A new step boots the real `sha-<commit>` image against an empty `--tmpfs /data`, waits for `/api/health`, reads `/api/status` twice three seconds apart and fails unless the tick advanced and `stall.stalled` is false — the D70 rule that answering is not moving. **One command, and no address in the repository**: `scripts/deploy.sh` reads `DEPLOY_HOST` from `.env.local` (git-ignored, mode 600) when the environment names none; the shipped default stays `root@192.0.2.10`. Cap audit: no occurrence in the diff. Sandbox audit: no new occurrence — a deploy assigns the player nothing. Secrecy: scan clean; the host lives in `.env.local`, never in a tracked file. 2D-isometric, scale and art gates not exercised (no pixel changed; the deploy ran the images CI had already built). **The deploy was then repeated on the head this session leaves behind**: CI run `49589794758` on `656b141` green, `scripts/deploy.sh` pulled `:latest` = `656b141a5d44` for both images (`amd64`), carried the compose and restarted the unit; the running revision is `656b141a5d44`, `/api/health` **200**, and with nobody acting the world moved tick **352 182.2 → 352 228.6** and the chronicle **40 609 → 40 618** events, `stalled: false`, the last snapshot `110.96 MB gz` with `lastError: null` and `history 3`, the public address **200**. This documentation commit that follows changes no runtime file — same JavaScript, newer revision label — and no restart was performed for it.
- Filed (2026-12-15, same operator pass — **the missing work is now tracked, not remembered**): seventeen issues, each with its acceptance criteria and labelled by milestone or kind: S6 (a place becoming a settlement, a surplus to exchange, a mechanism of conflict), S7 (a 1 000-year run, the hot state split), S5 (a checkpoint per body, the divergence measurement, the population curve), S9 (a streaming restore), S10 (catastrophes that spread), operations (a stalled world that nothing detects, the restore drill in CI), tests (visual regression on the first frame), the `shot@local.invalid` defect turned into a guard, ADRs for the decisions that already exist, and two art passes (the S8 gate, fresh screenshots). The rules moved with them: `docs/README.md` says the tracker is the list of what is missing, and the README's documentation table links it.

## In brief

The running list of what the world gained, newest first, kept from when it lived
in the README.

- Fixed (2026-12-26, session 192 — **a body whose water is going wakes out of a `forage` errand it is not working at, a body in a cohort slice decides once per slice, and the clock is measured and stays off because the slice does not pay for the per-window work — advances S7, issue #13**: the two changes D103 named as the next unit landed in session 190 (`f7a4975`, `3de9b12`, `6d73cdd`) and that session was interrupted before it measured anything or wrote a line of documentation — its dispatched measurement run `51194751569` was cancelled and its comments cite D104 for the decision while D104 is the images decision. `actBody` (`packages/world/src/body.ts`) now wakes a body under `BODY.EMERGENCY_WATER_BELOW` out of a `forage` errand unless it is at work at one (`engaged` or `atWorkHere`), leaves a `drink` under way to walk, keeps cold and heat on the errand rule they had, and still wakes every body under fire; `stepSlice` passes the slice's opening minute to `actBody` (`sliceFrom`) so a body that has decided since the slice opened keeps its spell to the slice's end (a fire still breaks it at once). The rule is the body layer's own, so the full-frequency trajectory changes on purpose (control digests `a1cf5103b6b2171e` / `8ea2663c9bfe8781` → `7d16c29bb4b35652` / `f14277da6710af66`, 18 of 18 alive and 0 deaths on both). **Measured** (`measure-cohorts.yml` run `51866973263` on `d4acd00`, gateway off, step 4 min, 160 simulated days per seed + 20-day arms on grounds 240–780 tiles apart, 35 m 04 s, both seeds success): the real trajectories again opened **0 cohorts** (0 of 4 147 200 body-minutes); **seed 1234** — every arm 18 of 18 alive, 0 deaths, step ms/day off 5 580.71, **10 6 598.39 (+18 %), 20 5 715.04 (+2 %), 40 5 295.28 (−5 %)**; **seed 7** — off 18 alive 0 deaths 14 959.66 ms/day, **10 18 alive 0 deaths** (was 1 dehydration at session 189) 17 910.34 (+20 %), **20 17 alive (1 dehydration) 14 993.19 (+0.2 %)**, **40 17 alive (1 starvation) 13 712.04 (−8 %)**; core temperature inside the control's own range on every arm; sampled low-water body-days on seed 7 125 → 117 / 100 / 98; `reloadSame: true` and the digest on every arm. **Verdict: the wake rule and the once-per-slice decision are kept, the clock stays off (`COHORT.SLICE_MINUTES = 0`) because the slice does not pay — the cost is the per-window work**: a cohort body still lives every two-minute window (physiology, action, a perception grid per window), so on seed 7 at 20 minutes the cohort bodies cost 11 598 ms/day against 14 705 ms/day for the whole band at full frequency while the near bodies across the fixture's grounds pay 3 051 ms/day; the cheaper numbers of session 189 (−25 % / −34 % and −28 % / −47 %) were paid for in the repeated ground search and in deaths. Stale "D104" comment references in `body.ts`, `params.ts` and `cohort.test.ts` corrected to D105. No state, schema, migration or reset. CI: `51197880252` on `6d73cdd` green, `51366936333` on `5011c3a` green (167 files / **1 829 tests**), deployed at `5011c3a28b50`, so the wake rule is live in the deployed world; this session's commit changes comments and documentation only — CI run `51871406334` on `5fa5462` green in 7 m 30 s (167 files / 1 829 tests, build, images amd64+arm64) — no rebuild, restart or deploy needed. Cap audit: no new limit; sandbox audit: no goal, the measured worlds ran 160 + 4 × 20 simulated days with nobody acting; secrecy tree and history clean; 2D-isometric, scale and art gates not exercised (comments and documentation only); purity green in CI; determinism via `reloadSame: true` on every arm. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 192", `project_vision.md` D105.

- Changed (2026-12-23, session 191 — **the images are multi-architecture and the deploy follows an ARM64 host: CI builds `linux/amd64` and `linux/arm64` on every run, and `scripts/deploy.sh` checks the host's own architecture instead of assuming x86**): CI published a single-architecture (`linux/amd64`) image while the game host moved to an ARM64 machine — the tag pulls and builds, and fails at start time there. `.github/workflows/ci.yml`: `PLATFORMS: linux/amd64,linux/arm64`, `docker/setup-qemu-action@v3` for arm64, the two images built as one manifest list on every run (pushed on `main`, build-cache only elsewhere — a manifest list cannot be `load`ed into the local daemon), a new step asserting both published tags (`sha-<commit>` and `:latest`) are manifest lists carrying amd64 and arm64 (buildx's attestation entries `unknown/unknown` excluded), the native half loaded from the build cache for the boot contract on runs that publish nothing, `timeout-minutes` 60, and — new — **the arm64 half started under QEMU** (arm64 node, server bundle, web bundle). `scripts/deploy.sh`: `STACK_DIR` default `/opt/docker/compose/<stack>`; `HOST_DOCKER_CONFIG` optional (empty ⇒ plain `docker`, which is what a unit without `Environment=DOCKER_CONFIG` sees); the pulled image's `.Architecture` is compared with `uname -m` on the host (`x86_64`→amd64, `aarch64`→arm64) instead of a hardcoded `amd64`; the unit restart uses `sudo -n` when the login is not root. Two CI runs went red on the new check only — `51360620719` on `767ab96` (`carries amd64+arm64+unknown`: the attestation manifest is not a platform), `51364283128` on `927ba12` (a single quote inside the inline node check closed the shell string that holds it) — then **`51366936333` on `5011c3a` green in 8 m 28 s** (secrecy, typecheck, four shards **167 files / 1 829 tests** — 473 / 452 / 471 / 433, build, images amd64+arm64). **Deployed** with `scripts/deploy.sh` on `5011c3a`: both images pulled `arm64` at `5011c3a28b50`, the revision label matched before and after the restart, the compose was carried and the unit restarted (the script read `uname -m` → `aarch64` → `arm64` and accepted both halves); `/api/health` `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, running revision `5011c3a28b50`; the world came back from its shutdown save **not reset** — tick **515 246.75**, chronicle **24 438** events, digest `d2b1c4480eb7b4f8` — and, left alone 15 s with nobody acting, advanced tick **515 266.5 → 515 301.3** (+34.8 simulated minutes = +2.32 simulated minutes per real second, the 1× pace of the ten-minute day) and the chronicle **24 438 → 24 439**, `stall.stalled: false`, weather `rain` 11.0 → 11.4 °C; backup enabled, `uploaded: 1`, `lastError: null`, snapshot **8 364 932 B** (memory 1 768 187 B). Docs: `README.md`, `docs/operations.md`, `docs/ops/game-host.md` updated (the LibreELEC host's sections kept as the record of the two faults they fixed). Cap audit: no occurrence in the diff. Sandbox audit: no occurrence — a build pipeline assigns the player nothing. Secrecy: `./scripts/secrecy-scan.sh` tree and `--history` clean; the host stays in `.env.local`. 2D-isometric, scale and art gates not exercised (no renderer, tile, sprite, camera or asset changed); purity green in CI. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 191", `project_vision.md` D104.


- Deployed (2026-12-22, session 189 — **CI first: run `51137237088` on `24a51fa`, all eight jobs green (secrecy, typecheck, four shards 167 files / 1 825 tests, build, images `linux/amd64`); then `scripts/deploy.sh`**): both images pulled at `24a51fa7444f` (`amd64`), the revision label matched before and after the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back `24a51fa7444f`. The world came back from its shutdown save **not reset** — tick **338 827.8**, chronicle **20 176** events, digest `33c6d7ff4b6723d7` — and, left alone 15 s with nobody acting, advanced tick **338 867.4 → 338 903.4** (+36.0 simulated minutes = +2.4 simulated minutes per real second, the 1× pace of the ten-minute day), chronicle **20 179 → 20 180**, digest moving (`b377449566c8fab8` → `8104aaf60cfa43d3`), `stall.stalled: false`, `unmovedSeconds` 0.2. The runtime change lives in `packages/world/src/body.ts` and `apps/server/src/sim.ts` with `COHORT.SLICE_MINUTES` at 0, so the world's trajectory is unchanged (the off arms' digests are identical before and after the session); no schema change, no migration, no reset. This documentation commit after it changes no runtime file — same JavaScript, newer revision label — so no rebuild, restart or deploy is needed for it.
- Changed (2026-12-22, session 189 — **a cohort slice now lives every minute the way the body layer does: physiology sub-stepped in body-layer windows, decisions on the body clock, the air read once per tile — thermally honest at every slice and cheaper at 20 and 40 minutes; the clock stays off, measured**: session 188's coarse step integrated a whole 10–40 minute slice of physiology in one explicit-Euler jump, judged the body after that metabolism before it moved, and let a free body that had just decided wait out the rest of the slice — which killed 9 of 18 on seed 7 at 40 minutes (6 hypothermia, 3 hyperthermia) and 3 at 10/20 minutes (dehydration). `packages/world/src/body.ts`: `stepSlice` is split into `slowBody`, `liveBody`, `settleBody` and `actBody` in the same order as before, so the full-frequency path is behaviourally unchanged (all 1 821 pre-existing tests stayed green); a cohort slice runs the slow pass once per body and then the slice in windows of at most `BODY.MAX_STEP_MINUTES` — each window the physiology and then the action of every body at the body layer's own minute, the perception grid rebuilt per window, the air read once per tile a body stands on in the slice with the sun refreshed every window (`airFor`); `moveToward` returns to `void`; `COHORT.ACTS_MAX` (64) now bounds the windows of a slice, **`COHORT.SLICE_MINUTES` stays 0**. `apps/server/src/sim.ts`: `WorldRuntime.onPhase` (optional measurement hook, never set by the server, never saved, never in the digest) reports the wall time of the band, the near bodies and each cohort group. `scripts/measure-cohorts.ts` reports the band's ms per simulated day beside the whole tick and samples core temperature (mean, min, max). Tests: `packages/world/test/cohort.test.ts` — a 40-minute slice keeps core temperature within 0.15 °C of the body layer's own two-minute steps; a body at a bank drinks before the minutes after the drink are judged (health > 0.995, within 0.002 of the control); a free body decides again inside the slice; a 40-minute walk covers the same ground as the body layer (within 0.05 tiles). **Measured** (`measure-cohorts.yml`, gateway off, step 4 min, 160 simulated days per seed + 20 simulated days per slice arm with the band placed on grounds 240–780 tiles apart; baseline of the new harness on session 188's code: run `51121292371` on `7eec7f7`, 31 m 38 s; after: run `51128862947` on `58ec57d`, 25 m 47 s): **the band is 99.7 % of the tick on the fixture** (seed 1234 3 846.55 of 3 858.59 ms/day off; seed 7 12 062.92 of 12 075.91). **Seed 1234** — every arm 18 of 18 alive, 0 deaths; whole tick ms/day off 3 858.59, 10 4 470.08 (+16 %), **20 2 882.89 (−25 %)**, **40 2 561.29 (−34 %)**; core 40-minute range 35.91–38.53 °C (was 33.67–42.06). **Seed 7** — off 18 alive, 0 deaths, 12 075.91 ms/day, core 34.58–38.25 °C; 10 **17 alive (1 dehydration)** at 12 255.22 (+1.5 %); 20 **16 alive (2 dehydration)** at **8 715.41 (−28 %)**; 40 **18 alive, 0 deaths** at **6 366.64 (−47 %)**, core 34.04–38.27 °C (was 9 alive and 31.36–41.93). `reloadSame: true` on every arm; the off arms' digests are unchanged (`a1cf5103b6b2171e` / `8ea2663c9bfe8781`); the real 160-day trajectories again opened 0 cohorts on both seeds. **Verdict: thermally honest at every slice and clearly cheaper at 20 and 40 minutes, but not equal to the control at 10/20 minutes on seed 7 (1–2 dehydration deaths against 0 off — bodies held in a `forage` errand at a goal tile they cannot work, a stance the control arm shares on seed 1234) and not cheaper at 10 minutes, so the clock stays off (0)**. Next unit: wake a failing body out of an unreachable `forage` errand (the emergency interrupt skips `forage`/`drink`, and `TRAVEL_LIMIT_MINUTES` is 960 min at a 4 m tile), and coarsen the decision cadence so a cohort's repeated water search — the cost that dominates seed 7 — is paid once per slice. **CI:** `51121218751` on `7eec7f7`, and `51125685627` on `58ec57d` green in all eight jobs — 167 files / **1 825 tests** (473 / 429 / 471 / 452), build, images `linux/amd64` (the intermediate run `51123167292` on `5cc288c` was red on the new walk check only: a tile is 4 m, so a 40-minute walk is 5.6 tiles and never met the 12-substep bound the test assumed; the check now runs the body layer's own walk as its control). **Audits:** cap audit only `COHORT.ACTS_MAX` (a documented loop guard) and the digest prefix `slice(0, 16)` in the harness; sandbox audit no objective/quest/mission/score/unlock/ending (only the substring `quest` in *open question*), no UI change, measured worlds ran with nobody acting; secrecy scan tree and `--history` clean; 2D-isometric, scale and art gates not exercised (no renderer/tile/sprite/camera/art changed); purity green in CI; determinism via `reloadSame`, unchanged off-arm digests and the untouched full-frequency path. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 189", `project_vision.md` D103.
- Fixed (2026-12-22, session 188 — **the cohort clock lives the body layer's own minutes: work, travel and decisions are no longer quantised to the slice boundary — the open question of D101; the default stays off, measured**): session 187's coarse step quantised an engaged act to the slice it fell in and, with a body whose act closed on a slice boundary, lost the whole next slice before deciding again; the measurement's death causes showed the 20/40-minute arms were dying of **dehydration** (and at 40 minutes hypothermia/hyperthermia), not of hunger, and a body engaged on a drink at a bank was sampled with water 0.07 and `atWork=true` — the act was engaged and never completed inside the slice. `packages/world/src/body.ts`: `moveToward` returns the simulated minutes the walk actually spent; the per-body action chain of `stepSlice` is now `runAction(at, budget, from)` — `at` the minute a window ends at, `budget` its length, `from` the minute the state stands at when it opens (at full frequency `from = at = tick`, unchanged) — and `stepCohort`'s loop picks the windows inside the cohort slice: an engaged act runs straight to its `actionUntil`, a body standing at its patch or bank starts its act at its own minute, a walking body is one batched window whose arrival is detected through `moveToward`'s spent minutes and whose work starts on the body layer's next tick, a free body whose decision is due gets a `BODY.DECISION_MINUTES` window to choose and start, one that has just decided to stay idle keeps the spell to the slice end, and every other action (sleep, a heap, a share, a walk to a person) runs to the slice end. Decisions, engagement and the stuck check read `from` (the window's opening minute) so a batched slice never looks stuck; `lastMoved` is written at `at` (the minute reached). New loop guard `COHORT.ACTS_MAX` (64) in `packages/world/src/params.ts`; **`COHORT.SLICE_MINUTES` stays 0 (off)**. Tests: `packages/world/test/cohort.test.ts` — the work test steps a 22-minute slice (one act engages at minute 2 and closes at 22), a 44-minute slice gathers a second handful (decides again at 24, closes at 42), a body one tile from a patch is engaged at the slice's end rather than losing the slice (14 tests in the file). `scripts/measure-cohorts.ts` now reports death causes, mean energy/water/warmth and sampled low-water body-days with action, goal and water path. **Measured** (`measure-cohorts.yml` run `51070594356` on `66c5693`, gateway off, step 4 min, 160 simulated days per seed + 20 simulated days per slice arm with 16 of 18 living people on grounds 240–780 tiles apart): **seed 1234** — off 5 872.3 ms/day, 18 alive, 0 deaths; 10 6 053.76 (+3 %), 18 alive; **20 4 848.52 (−17 %), 18 alive**; 40 5 774.19 (−2 %), 18 alive; mean energy 0.70–0.75 against 0.713 off, water 0.84–0.86 against 0.822, same low-water action mix. **Seed 7** — off 17 909.42 ms/day, 18 alive, 0 deaths, energy 0.641, water 0.852; 10 17 433.69, **15 alive (3 dehydration)**, energy 0.515; 20 17 857.88, **15 alive (3 dehydration)**, energy 0.447; 40 11 628.8, **9 alive (6 hypothermia, 3 hyperthermia)** — explicit-Euler physiology over a 40-minute step overshoots; reload same true on every arm. **Verdict: faithful on seed 1234, close on seed 7 at 10/20 minutes, 40 minutes thermally unfaithful, and the tick is not reliably cheaper over all arms, so the clock stays off by default** (`COHORT.SLICE_MINUTES = 0`; distant grounds still recorded and served as cohorts). Next unit: isolate the band's own cost (the fixture's 4–6 small cohorts each pay the per-slice passes), sub-step the physiology inside a slice longer than `BODY.MAX_STEP_MINUTES`, close the 3-death gap. **CI:** `51045944543` on `1f61a82`, `51066491428` on `66c5693`, `51070703920` on `c76bb4d` green in all eight jobs — 167 files / **1 821 tests** (425 / 452 / 471 / 473), build, images `linux/amd64`. **Audits:** cap audit only `COHORT.ACTS_MAX` (a documented loop guard, never a state cap); sandbox audit no objective/quest/mission/score/unlock/ending (only the substring `quest` in *open question*), no UI change, measured worlds ran with nobody acting; secrecy scan tree and `--history` clean; 2D-isometric, scale and art gates not exercised (no renderer/tile/sprite/camera/art changed); purity green in CI; determinism via `reloadSame` on every arm, the 1 819 pre-existing tests and the unchanged full-frequency path. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 188", `project_vision.md` D102.
- Added (2026-12-22, session 187 — **a distant ground's people are a cohort: the world records them, keeps every body's identity, and a cohort clock exists — measured and left off by default — advances S7, issue #13**: a world with several grounds has a current place (the held place with the most living holders, `currentCamp`), and the bodies whose own ground lies farther than `COHORT.WATCH_TILES` (120 tiles — past the last ring a place is searched on, `CAMP.SEARCH_RINGS_TILES` ends at 100, so a fresh split 26–100 tiles away is still the band's own neighbourhood) from it are a **cohort**. New `packages/world/src/cohort.ts`: the `Cohort` record (`id`, `campId`, `since`, `until`, `lastStepTick`), `cohortSplit` (pure partition of the band into the near bodies and one group per distant place, opening and closing the records, following the `carriedBy` chain so a carried child is never separated from the carrier), `isDistantCamp`, `openCohorts`, `openCohortOfCamp`, `normalizeCohort`. Nothing is removed, merged or truncated: every body keeps its id, name, stores, bonds, memories and records, and stands in state, snapshot, digest and the loaders (`SimState.cohorts`, empty on an older snapshot). `stepCohort` (`packages/world/src/body.ts`) steps a cohort's slice — a slice longer than `BODY.MAX_STEP_MINUTES` with the engaged work quantised to the slice it is done in; at 2 minutes it is exactly `stepBodies`. `stepBand` partitions each slice: the bodies around the current place at full frequency, each due cohort at its clock when `COHORT.SLICE_MINUTES > 0`, and a child born in a cohort enters the band (`apps/server/src/sim.ts`). `GET /api/world/state` carries the open cohorts and how many closed; the World drawer shows the cohort block (open, people, closed, slice, each cohort's people/since/last clock) in EN/IT (`apps/web/src/ui/Drawers.tsx`, `i18n.ts`, `types.ts`) with a code/test only for the panel. No goal, no script, no written content — a record of a clock and a place. **Measured** (`measure-cohorts.yml` run `51004444338` on `8ed7278`, gateway off with the deliberator's deterministic reflexes, step 4 min): **the real trajectory, 160 simulated days per seed — 0 cohorts opened on either seed** (no place ever lay past `WATCH_TILES`; seed 1234 463.5 s, seed 7 1 248.6 s, 4 147 200 body-minutes each); **the clock against itself** — from each end state, the band's living people placed on grounds 240 to 780 tiles apart (a fixture: 14 of 18 living holders are cohorts of the current place) and the world continued 20 simulated days once per slice: seed 1234 — `0` **4 821.77 ms/day**, 18 alive, 0 cohorts at end; `10` **6 289.66** (1.30×), 18 alive, 2 cohorts open; `20` **1 925.07** (2.5× cheaper), **16 alive (2 deaths)**, 0 open; `40` **1 448.24** (3.3× cheaper), 16 alive (2 deaths), 0 open. Seed 7 — `0` **15 085.5 ms/day**, 18 alive; `10` **21 745.1** (1.44× costlier), 18 alive, 5 cohorts open; `20` **4 342.04** (3.5× cheaper), **4 alive (14 deaths)**, 0 open; `40` **966.61** (15.6× cheaper), 4 alive (14 deaths), 0 open. Reload same true on every arm; deterministic digests. An attribution probe (temporary, removed: BodyWorld method timing on the fixture) put the 10-minute cost in the world's shared caches across two distant grounds — `tile` reads 509 311 → 922 974 per day, `local` 32 717 → 29 775, `groundHere` 816 → 5 984, `waterWithin` 48 → 352 (0.1 → 104.4 ms), total 778.4 → 1 873.6 ms/day. **Verdict: the cohort record and partition ship; the cohort clock stays off by default (`COHORT.SLICE_MINUTES = 0`, measured) until the coarse step is both faithful and cheaper — the next unit.** With the clock off the distant places are still recorded and served as cohorts, and every body is lived at full frequency. **Verified:** CI run `50981836003` on `d218ebd` and the final run `51011296642` on `a2b935a` (the default-off head) green in all eight jobs — 167 files / **1 819 tests** (471 / 423 / 452 / 473), build, images `linux/amd64`, boot contract (the run before them, `50980409526`, was red on the new server test's `birth!.bodyId` — the id is `birth!.data.bodyId`; the world test fixture's stuck breaker for the work test too, and the camp tests that pinned a fresh split at full frequency). **Deployed** `a2b935a` via `scripts/deploy.sh` (revision matched, `/api/health` ok; world back not reset, events 17 287, digest `518ee7d22830e9c6`). **Audits:** cap audit no `MAX_`, `cap`, `.slice(` or `limit` added in the diff except the new array copies, no state cap; sandbox audit no objective/quest/mission/victory/score/unlock/ending in the diff, no UI asking for a goal, the measured worlds ran 160 + 20 × 4 days with nobody acting; secrecy scan tree and history clean, the temporary profiling harness removed before close; 2D-isometric audit no renderer, tile, sprite, camera or projection changed; scale and art gates not exercised (World drawer text/stat block only); purity green in CI; determinism via `sameDigest`/reload on every arm and `stable: true`. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 187", `project_vision.md` D101.
- Added (2026-12-22, session 186 — **the groups of living people can be read and told apart by what they say and what they do — advances S7, issue #13**: `apps/server/src/peoples.ts` folds the state the world already keeps into the fixed `ais-peoples/1` document — every open `People` whose living holders exist, with the winning word per signature its holders say (the rule of `wordHeldBy`), the distinct words of its vocabulary, the rule signatures its living holders hold (`ruleSignature`), the practices they keep (`holdsPractice`), the open settlements it holds (`peopleOfCamp`, named by `placeWord`) and the invented kinds of the structures its builders raised (`Structure.kindId`) — and compares every pair: `namedAlike` / `namedDifferently` / `wordsOnlyA` / `wordsOnlyB` give `lexiconDiffers`, the ideas / practices / raised-kind set differences give `doingDiffers`, `differs = lexiconDiffers && doingDiffers`, and `distinguishable` counts the open peoples that differ from every other open people in both coordinates. `GET /api/world/peoples` serves it behind the world's session gate with `?download=1` → `attachment; filename="ais-peoples-<seed>-<tick>.json"`; the World drawer shows the open groups, the distinguishable count and each group's name (the word the world gave it, or its position in the list) with the counts it holds in EN/IT (`apps/web/src/ui/peoples.ts`) plus the export; and `scripts/measure-peoples.ts` + `.github/workflows/measure-peoples.yml` prove the document on two seeds. No `Culture` record, no engine enum, no threshold, no state field, schema change, migration or reset — the reader is pure, writes nothing and leaves the state digest untouched. **Measured** (`measure-peoples.yml` run `50952413076` on `80cc869`, gateway off with the deliberator's deterministic reflexes, 400 simulated days per seed, step 4 min, 45 min wall): **seed 1234** — 3 open peoples (13 / 6 / 4 holders, each on one open settlement), **3 distinguishable, gate met**; words 54 / 67 / 58 (distinct 226 / 172 / 98), ideas 27 / 22 / 25, practices 6 / 3 / 2, raised 104 / 40 / 18; pairs named **2 / 26 / 7** shared signatures differently and differed in ideas, practices and raised kinds; digest `f0140f21da7fb6eb`, `stable: true`, 1 122 s. **Seed 7** — 3 open peoples (12 / 5 / 3), **3 distinguishable, gate met**; words 29 / 40 / 26 (distinct 77 / 92 / 43), ideas 24 / 21 / 18, practices 4 / 1 / 1, raised 44 / 55 / 33; pairs named **1 / 4 / 4** shared signatures differently and differed in ideas and raised kinds; digest `6f97a68569aaad9d`, `stable: true`, 1 552 s. `schemaMatch: true`, `comparable: true`; two reads of the same state fold identically on both seeds. **Honest limits:** 400 days and gateway off (the model path is unit-tested only); read from the current state, not the chronicle, so it is what the living groups hold at the read minute and not a culture history over time; a structure is attributed through its builder's body record (a heap whose builder decayed is counted under no people); a people's own name signature and its places' names are part of its vocabulary; the reader walks the state per request (an observability endpoint, never a tick path) and caps nothing. **CI:** `50953857907` on `54111bf` green in all eight jobs — 165 files / **1 801 tests** (473 / 454 / 418 / 456); the first run `50952379966` on `80cc869` was red on shard 3 only (the test's 'different trick' fixture changed a modifier factor 1.35 → 1.5, the same signature band `up`; the fixture now changes the duration 240 → 480 min). **Deployed** `54111bf99348` via `scripts/deploy.sh` (both images `amd64`, revision matched, `/api/health` ok; world back not reset at tick 201 490.2 / 14 288 events / digest `c53fb48bd5c318b4`, then idle tick 201 600.0 → 201 636.0 in 15 s = +2.4 simulated minutes per real second, chronicle 14 292 → 14 296, digest moving, `stalled: false`; `/api/world/peoples` unauthenticated 401). **Audits:** cap audit only the digest prefix `slice(0, 16)` in the harness and `bodies.slice(12)` in the test's own fixture, no state cap, no new parameter; sandbox audit no objective/quest/mission/score/unlock/ending in the diff, no UI asking for a goal, the idle deployed world produced four events with nobody acting; secrecy scan tree and `--history` clean; 2D-isometric, scale and art gates not exercised (World drawer text block only); purity green in CI; determinism via `stable: true` and no state digest change. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 186", `project_vision.md` D100.
- Deployed (2026-12-21, session 185 — **CI first: run `50935159730` on `587d3fe` (main), all eight jobs green (secrecy, typecheck, four shards 163 files / 1 795 tests, build, images `linux/amd64`, boot contract); then `scripts/deploy.sh`**): the era history and the Codex death fix are runtime, so the world that runs them moved with them. Both images pulled at `587d3feba4a8` (`amd64`), the revision label matched `HEAD` before and after the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back `587d3feba4a8`. The world came back from its shutdown save **not reset** — tick **184 248.6**, chronicle **12 905** events, digest `a67ea3b2f5231fca` — and, left alone with nobody acting, advanced tick **184 299.6 → 184 336.2** in 15 s (**+36.6 simulated minutes = +2.44 simulated minutes per real second**, the 1× pace of the ten-minute day), chronicle **12 908 → 12 909**, digest moving (`9d579a3f7bc17502` → `589f640b0020efac`), `stall.stalled: false`, `unmovedSeconds: 0`, weather `clear` 19.6 → 20.5 °C; backup `uploaded: 1`, `lastError: null`, last snapshot **3 483 127 B**; `GET /api/world/eras` without a session answered **401**. No schema change, no migration, no reset. This documentation commit after it changes no runtime file — the server image bundles `apps/server/dist/server.cjs` only — so no rebuild, restart or deploy is needed for it.
- Added (2026-12-21, session 185 — **the world labels its own eras from its own history — advances S7, issue #13**: an era opens the first minute a new generation is born into the world (lineage depth rebuilt from the chronicle's birth record: a parent the record did not record as born is the founding band, depth 0) and its label is composed only of counts the world itself recorded in that span — `generation`, `births`, `deaths`, `ideas` first seen, `ideasLost` (the last living holder let go by forgetting or by dying), `ideasRediscovered`, `placesFounded`, `peoplesFounded`. No calendar, no threshold, no authored age name. `apps/server/src/era-history.ts` folds the chronicle rows (`birth`, `death`, `technique`, `camp`, `people`) in `ERA_SCAN_PAGE` 500-row pages into the fixed `ais-era-history/1` document with provenance (world, seed, source `chronicle`, reading tick, first/last tick and span), eras, totals and `deepestGeneration`; `GET /api/world/eras` serves it behind the world's session gate with `?download=1` → `attachment; filename="ais-eras-<seed>-<tick>.json"`; the World drawer shows the current era's label, counts and span plus the export, `apps/web/src/ui/era.ts` composing the EN/IT label from the counts, and `scripts/measure-eras.ts` + `.github/workflows/measure-eras.yml` prove the same schema on two seeds. No new state field, record, engine word, schema change or migration — the eras are derived history, so the state digest is untouched. Tests: `apps/server/test/era-history.test.ts` (generations, labels, losses by forgetting and by death, rediscovery, paging across `ERA_SCAN_PAGE` rows, API access/download/shape), `apps/web/test/era.test.ts`. **Measured** (`measure-eras.yml` run `50926718582` on `35dc8f6`, 49 min, gateway off with the deliberator's deterministic reflexes, 400 simulated days per seed, step 4 min): seed 1234 — **1 112** era-kind events, **2** eras (deepest generation 1): era 1 (generation 0, 0 → 422 160 min) **38** ideas, **13** lost, **3** rediscovered, **62** places, **5** peoples; era 2 (generation 1, open 153 836.6 min) **5** births, 0 deaths, **4** ideas, **3** lost, **2** rediscovered, **3** places, **5** peoples (totals: births 5, deaths 0, ideas 42, lost 16, rediscovered 5, places 65, peoples 10; digest `02b3cc7be26b338a`, `stable: true`, 1 190 s); seed 7 — **842** events, **2** eras (deepest 1): era 1 (generation 0, 0 → 432 796 min) **43** ideas, **17** lost, **3** rediscovered, **13** places, **7** peoples; era 2 (open 143 200.6 min) **2** births, **1** idea, **2** places, **2** peoples (totals: births 2, deaths 0, ideas 44, lost 17, rediscovered 3, places 15, peoples 9; digest `e46121b33ed396b2`, `stable: true`, 1 640 s); `schemaMatch: true`, `comparable: true`. **Honest limits:** 400 days reaches generation 1 only, so deeper eras are unit-tested; the fold keeps one compact mark per birth/death/technique row and rescans the chronicle's era kinds per request (an observability endpoint, not a tick path); `placesFounded` counts recorded ground-takings after the world's birth. **CI:** `50922521377` on `8402eb2` green in all eight jobs — 163 files / **1 795 tests** (470 / 443 / 414 / 468); `50926695855` on `35dc8f6` green. **Audits:** cap audit `ERA_SCAN_PAGE` 500 is a documented page budget and `slice(0, 16)` is the digest prefix; sandbox audit no goal, no UI asking for one, the idle measurement run produced ideas, losses, rediscoveries, foundings and partings; secrecy clean; 2D-isometric, scale and art gates not exercised (World drawer text block only). Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 185", `project_vision.md` D99.
- Fixed (2026-12-21, session 185 — **an idea now dies with its last living holder instead of staying open in the Codex archive for ever**: `codexHistory` was closed only when the last holder forgot; a holder that died left the entry open (`heldNow` already excluded the dead from holding, but nothing marked the entry lost), so a later re-invention of the same idea was emitted as a first `invented` and never a `rediscovered`. `settleCodex` (`apps/server/src/sim.ts`) now reads `death` events: the dead body still stands in the band with its cause set until its decay removes it, so its own techniques are closed in the archive on the same minute (`noteLost`) unless another living holder still has the idea. 2 new tests in `apps/server/test/transmission.test.ts` (last holder dies → lost → return is a rediscovery; another living holder → still open). No new parameter, state field, schema change, migration or reset; no physics changed. `codexHistory` and the later return's classification change only on trajectories where a holder dies with an idea.
- Deployed (2026-12-21, session 184 — **CI first: run `50889023302` on `ee332c7` (main), all eight jobs green (secrecy, typecheck, four shards 161 files / 1 787 tests — 456 / 443 / 470 / 418 — build, images `linux/amd64`); then `scripts/deploy.sh`**): the climate history export is runtime, so the world that runs it moved with it. Both images pulled at `ee332c7186ae` (`amd64`), the revision label matched `HEAD` before and after the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back `ee332c7186ae`. The world came back from its shutdown save **not reset** — tick **148 528.8**, chronicle **10 140** events, digest `0e4eadaa615d6a8c` — and, left alone with nobody acting, advanced tick **148 574.4 → 148 610.4** in 15 s (**+36.0 simulated minutes = +2.4 simulated minutes per real second**, the 1× pace of the ten-minute day), chronicle **10 142 → 10 143**, digest moving (`58759d9fc438c11a` → `f5734b03bffa8855`), `stall.stalled: false`, weather `clear`; `GET /api/world/climate` without a session answered **401**. No schema change, no migration, no reset. This documentation commit after it changes no runtime file — the server image bundles `apps/server/dist/server.cjs` only — so no rebuild, restart or deploy is needed for it.
- Added (2026-12-21, session 184 — **the world's climate history is exportable with provenance and comparable between two seeds — advances S7, issue #13**: the chronicle already records every climate event with its own row and data; `apps/server/src/climate-history.ts` folds those rows (`rain, snow, storm, fog, clear, frost, heat, wind, flood, drought, climate`) into one fixed `ais-climate-history/1` document (provenance: world, seed, source `chronicle`, reading tick, first/last event tick and span; counts for every kind with zeros included; `temperatureC`, `precipitationMmH` and `windMs` min/max/mean over numeric samples), `GET /api/world/climate` serves the summary beside one cursor-paged page of the raw events (`?kind=`, `?limit=` default `CLIMATE_PAGE_ROWS` 200, max 500, `?before=`, `?download=1` sets `Content-Disposition: attachment; filename="ais-climate-<seed>-<tick>.json"`), `Store.pageEventsOfKinds` / `countEventsOfKinds` / `countEventsOfKindsOlder` walk the record without cutting it and `climateHistoryOfStore` folds it in `CLIMATE_SCAN_PAGE` 500-row reads, and the World drawer shows the summary plus an export button in EN/IT. No new state field, record, engine word, schema change or migration — the history is derived from the chronicle, so the digest is untouched. Tests: `apps/server/test/climate-history.test.ts` (the fixed schema, numeric-only readings, the same document twice, store paging by cursor, and the endpoint's summary/page/filter/download/refusal/access contract). Measurement `scripts/measure-climate.ts` + `.github/workflows/measure-climate.yml` runs two seeds gateway-off through the same tick, records their climate events in a throwaway store and compares the exported schemas side by side. **Measured** (`measure-climate.yml` run `50891496390` on `ee332c7`, success in 2 m 07 s, gateway off, 90 simulated days per seed, step 4 min): seed 1234 — **651** climate events (rain 329, clear 322; first/last tick 280 / 129 428; temperature **4.3–19.8 °C**, mean 10.776; strongest rain 8.23 mm/h, mean 0.958; strongest wind 8.9 m/s, mean 2.732; digest `e0502cc4c175ab4d`), seed 7 — **382** events (rain 159, clear 154, heat 68, storm 1; first/last tick 136 / 127 628; temperature **17.6–32.4 °C**, mean 25.853; strongest rain 8.55 mm/h, mean 0.754; strongest wind 6.9 m/s, mean 2.187; digest `ea9998f19a2cccd0`), `schemaMatch: true`, `comparable: true`, `cursorOverlap: 0`, `stable: true` on both seeds. **Honest limits:** 90 days and gateway off (the 1 000-year run remains issue #13); the history is the spawn's sky, not a map-wide climatology; the metrics summarise event samples, not an integrated rain series; the summary scans the world's climate rows per request; a `?download=1` export is one page plus the whole-record summary, with the full series walked by cursor. **CI:** `50889023302` on `ee332c7` green in all eight jobs — 161 files / **1 787 tests**. **Audits:** cap audit only payload-budget parameters (`CLIMATE_PAGE_ROWS` 200 / max 500 / `CLIMATE_SCAN_PAGE` 500) and the digest prefix `slice(0, 16)` in `scripts/measure-climate.ts`; sandbox audit no new hit (28 tree hits, all pre-existing `SpawnPoint.score`/comments), the idle deployed world moved with nobody acting; secrecy scan tree and history clean; 2D-isometric, scale and art gates not exercised (no renderer, tile, sprite, camera, zoom, scale or art asset changed; the World drawer gained a text/stat block). Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 184", `project_vision.md` D98.
- Deployed (2026-12-21, session 183 — **CI first: run `50823185801` on `2f89a3c` (main), all eight jobs green (secrecy, typecheck, four shards 160 files / 1 783 tests — 476 / 462 / 406 / 439 — build, images `linux/amd64`); then `scripts/deploy.sh`**): the hot state kept in parts is runtime, so the world that runs it moved with it. Both images pulled at `2f89a3c28b00` (`amd64`), the revision label matched `HEAD` before and after the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back `2f89a3c28b00`. The world came back from its shutdown save **not reset** — tick **118 953.6**, chronicle **7 799** events, digest `0454cc8c876604c4` — and, left alone with nobody acting, advanced tick **118 965.6 → 119 001.6** in 15 s (**+36.0 simulated minutes = +2.4 simulated minutes per real second**, the 1× pace of the ten-minute day), chronicle **7 801 → 7 808**, digest moving (`b7fce3adec3e3dd3` → `810be9e218fa48b2`), `stall.stalled: false`, `unmovedSeconds` 0.1, weather `storm` at **16.5 → 15.6 °C** with **9.36 → 9.54 mm** precipitation; the backup stands with `uploaded: 1`, `lastError: null`, snapshot **2 787 498 B** (memory 926 929 B, `lastSnapshotMs` 120, `history` 0). The harness commits (`a9b0e1e`, `1d56037`) and this documentation commit change no runtime file — the server image bundles `apps/server/dist/server.cjs` only — so no rebuild, restart or deploy is needed for them. No schema change, no migration, no reset.
- Changed (2026-12-21, session 183 — **the hot state is kept in parts, a save rewrites only the parts that moved, and the measurement that proves it measures real writes — closes issue #14, S7**: `worlds.sim_state` was one JSON document stringified and rewritten whole on every save (11.5 MB on the deployed world, 79 ms each; a 1 000-year world cannot be saved that way). The layout landed in session 182's commits (`6278451`, `2f89a3c`): a `world_parts` table holds one row per top-level member (`ord` + `json`, key order preserved so a load rebuilds the same document byte for byte), `stateParts` / `partsToState` / `digestOfParts` live in `apps/server/src/sim.ts`, `applySavedWorld` compares the parts against the ones last written and sends only the changed rows, `digestOfParts` hashes the parts straight into SHA-256 over the document's own bytes so the state hash is unchanged, a legacy single-document snapshot migrates on its first save, an empty `sim_state` with no parts is refused rather than read as an empty planet, and a reset deletes the old parts; 2 tests added (`digest.test.ts` pins `digestOfParts == digestOf`, `persistence.test.ts` pins only the moved part written, the legacy migration keeping the digest and the reset clearing the parts). **Session 183 audited the harness and found the numbers it printed were not the cost of a write**: SQLite skips a row whose cell bytes are identical and writes only changed pages (moving only the small columns of a 1.5 MB row writes 2 pages), and the harness reused one scratch world and one stored document across repetitions — its second repetition was a no-op (`singleWalBytes` 4 152 B, `steadyWalBytes` 49 472 B at a 1.6 MB state; run `50823280805` on `2f89a3c`, not used). `scripts/measure-hot-state.ts` now shifts the single document's payload per repetition (a leading space — valid JSON), writes each parts repetition to its own scratch world per point, and measures the steady save by loading the state just written, moving the members a real save interval moves (`bumpMember`) and timing `applySavedWorld`; the point log gains `steadyMoved`. **Measured** (`measure-hot-state.yml` run `50857482690` on `1d56037`, success in 20 m 46 s, gateway off, seed 1234, 400 days, sample 100 days, step 4 min; the 10× / 100× points repeat the end state's record arrays): day 400 — hot state **1 616 208 B** (23 bodies, `bodies` 1 050 638 B = 65 %), single save **14.50 ms / 1 635 672 B WAL / load 12.97 ms**, parts full 11.50 ms / 1 899 352 B / 11.35 ms, **steady 11.30 ms / 1 384 352 B / 1 280 901 B moved (79.3 % of the state)**; day 200 steady 9.82 ms / 1 182 472 B (80.8 %); day 300 steady 10.76 ms / 1 306 072 B (79.5 %); 10× (16 311 505 B, 342 bodies) single 164.67 ms / 16 447 072 B, steady 150.58 ms / 16 191 632 B (97.9 %); 100× (161 713 644 B, 3 526 bodies) single 1 815.79 ms / 162 843 032 B / load 1 117.31 ms, steady 1 676.46 ms / 162 735 912 B (99.8 %), parts load 1 744.23 ms. The live-band steady saves agree: 7.44 ms / 906 432 B at day 100, 10.16 ms / 1 128 912 B at day 200, 11.71 ms / 1 285 472 B at day 300. `sameDigest` **true at every point** and every digest equals the session-182 run's value (day 0 `81b29c5fae6de862` … 100× `0a9ad2a77fc7b9af`). **Honest limit:** the split strips the standing archive (settlements 259 kB, claims, conflicts, accords, codex history) out of every save — the part that grows with the world's age — but it does not shrink what moves every save: the living bodies are 99.6 % of the scaled 100× state, so at 10× / 100× a steady save still writes 97.9 % / 99.8 % of the bytes and the parts load is slower (1 744 ms against 1 117 ms). No new parameter, schema field beyond `world_parts`, state field, record or engine word; no schema change, migration or reset. **CI:** `50854303590` on `a9b0e1e` green in all eight jobs; `50857482269` on `1d56037` green in all eight jobs after re-running one transient `images` job (`connection reset by peer` copying a layer from ghcr; the first attempt failed on that job only) — 160 files / **1 783 tests**. **Audits:** cap audit two legitimate hits (`slice(0, 16)` on the digest hash, `value.slice(1)` in the harness's `bumpMember`), no state cap; sandbox audit only the substring `quest` inside `question` in a comment, the idle deployed world moved with nobody acting; secrecy scan tree and `--history` clean; 2D-isometric, scale and art gates not exercised (no renderer, tile, sprite, UI or pixel changed); purity green in CI; determinism via `sameDigest` and the matching digest values. Issue #14 closed. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 183", `project_vision.md` D97.
- Added (2026-12-21, session 181 — **the S6 gate is read off the measured records and closed — three settlements open at once, three peoples each holding a ground, wrongs with a measured cause, schisms, accords — closes issue #10 and the S6 gate**: the milestones of S6 had been built clause by clause since session 161 but never read off one run, and the milestone row still said *two nations, one war with a declared cause, diplomacy and treaties* were open. `scripts/measure-conflict.ts` now computes a `gate` object from the state a 400-day gateway-off run leaves behind, and checks every settlement footprint tile against the terrain at the minute of founding: `settlementsAtOnce` (open `Settlement` records, sampled once per simulated day and at the end), `peoplesOnGroundAtOnce` (distinct open `People` each returned by `peopleOfCamp` for an open camp), `wrongsWithCause` (`PeopleConflict` records between two distinct peoples with at least one grievance, takes and kcal recorded on both sides and the bodies named), `schisms` (`people` partings with cause `wrong`), `accordsTotal` / `accordsKept`, `settlementFootprintTiles` / `settlementFootprintMismatch` (0 on **7 172 / 1 808** tiles read at founding), `openSettlementsNamed`, and `settlementGroundMovedTiles` (**28 / 21** held tiles whose ground a heap’s cut later moved — the footprint record is the founding reading, the map overlay draws tiles at their current positions). No engine word for a nation, a war or a treaty was added; no schema, state field, record or parameter changed; only the measurement script and docs changed. **Measured** (`measure-conflict.yml` run `50790723583` on `ead50b1`, 400 simulated days, gateway off, probe 30, both seeds success; the earlier run of the same counter set, `50787125207` on `555f8de`, gave identical trajectories): seed 1234 — **3 settlements open at once, 3 peoples on their own grounds, 10 wrongs with a measured cause, 8 schisms, 9 accords (1 kept)**, `gate.met: true`, 23 alive, 16 conflicts (15 `yielded`, 1 `quiet`; 623 709 / 1 161 734 kcal), 10 people-conflicts (6 spanning, max 14 grievances / 18 camps), 3 open peoples, footprint 7 172 tiles / 0 mismatches, reload / digest **0 / 0**, `sameAfterReload: true`, CPU 769 s; seed 7 — **3 settlements at once, 3 peoples on their own grounds, 9 wrongs with cause, 7 schisms, 10 accords (2 kept)**, `gate.met: true`, 20 alive, 8 conflicts all `yielded` (1 472 487 / 1 288 745 kcal), 9 people-conflicts (7 spanning, max 7 grievances / 8 camps), 3 open peoples, footprint 1 808 tiles / 0 mismatches, reload / digest **0 / 0**, `sameAfterReload: true`, CPU 1 710 s (1 064 s on the earlier run of the same code path — runner variance). **Honest limits:** 400 days, gateway off (the model path of names, accords and invention is unit-tested only); the footprint record is the founding reading; the gate is closed on the measured records only. **Verified:** CI run `50787104538` on `555f8de` green in all eight jobs and CI run `50790710189` on `ead50b1` green in all eight jobs (160 files / **1 781 tests** — 462 / 438 / 406 / 475; build; images `linux/amd64`). Issue #10 closed. **Audits:** cap audit no hit in the diff (no `MAX_`, `cap`, `slice` or `limit` added); sandbox audit no hit, the idle measurement run produced settlements, peoples, accords and schisms with nobody acting; secrecy scan tree and history clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism shown twice: two runs of the same code path identical in every counter, reload / digest 0 / 0 on both seeds. No schema change, no migration, no reset. **No deploy needed:** only the measurement script and docs changed; the running image is unchanged (follow-up docs commit changes no runtime file either). Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 181", `project_vision.md` D96.
- Deployed (2026-12-21, session 180 — **CI first: run `50761838074` on `a3021f0` (main) green in all eight jobs, after `d224a17` green in `50758853901`; then `scripts/deploy.sh`**): the restore drill and the pause guard are runtime, so the world moved with them. Both images pulled at `a3021f0cf97e` (`amd64`), the compose was carried and the unit restarted, the running container read back `a3021f0cf97e`; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}` and `/api/status` read tick **61 289.4**, events **2 969**, digest `2c8055f1ca4f33c6`. Left alone 15 s with nobody acting, the world advanced tick **61 313.4 → 61 349.4** (**+36.0 simulated minutes = +2.4 simulated minutes per real second**, the ten-minute day at 1×), events **2 969 → 2 978**, digest moving (`87a526c39f743d8c` → `bd36a83d87a30736`), `stall.stalled: false`, `unmovedSeconds: 0`, weather `rain` 15.6 → 15.0 °C; backup `uploaded: 1`, `lastError: null`, snapshot **1 168 760 B** (memory 634 826 B, `lastSnapshotMs: 78`). No schema change, no migration, no reset. This follow-up documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Added (2026-12-21, session 180 — **the restore is drilled in CI: a cold boot into an empty RAM volume restores the snapshot, and a corrupted or truncated snapshot is refused with a named error — closes issue #21**: the backup was observed working, but no automatic test proved the one property that matters. `.github/workflows/restore-drill.yml` (nightly 04:17 UTC, `workflow_dispatch`, and a push to `main` touching the restore path) builds the real server image from the commit and runs `scripts/restore-drill.sh`. The drill generates a small fixture world (seed `restore-drill`, seconds, **20 622 B gzipped**), pauses it through the real API and lets its graceful shutdown freeze a `VACUUM INTO` snapshot through the real `rclone` binary to a throwaway local remote; a second container cold-boots with an empty tmpfs `/data` and must carry the fixture's exact **tick 1.8, events 4, digest `63b3ee4570abd491`** and `paused: true`. A corrupted snapshot (valid gzip, not SQLite) and a truncated one are then refused with exit 1 and the named errors `no world to restore (world.db.gz: integrity check failed: file is not a database)` and `no world to restore (world.db.gz: unexpected end of file)` without serving `/api/health`. No live host, live database or cloud remote is touched; no binary snapshot is committed — the fixture is made on the spot by the image under test (D95). **Fixed on the way (found by the drill's first run):** `Deliberator.turn` (`apps/server/src/deliberate.ts`) now returns when `rt.row.paused`, so a paused or freshly restored paused world opens no naming/talk/accord/invention question outside the tick (a restarted process was replaying a naming turn on the frozen minute and adding an event between the fixture status and the restored status); **1 new test** in `apps/server/test/naming.test.ts` pins that a paused turn emits no event and names nobody, and asks again once unpaused. **Verified:** restore drill run **`50758853920` on `d224a17`** green in 54 s (08:18:57 → 08:19:51 UTC); **CI run `50758853901` on `d224a17`** green in all eight jobs (160 files / **1 781 tests** — 462 / 438 / 406 / 475; build; images `linux/amd64`). **Honest limits:** the fixture is generated per run rather than committed (a stale binary snapshot would rot with every schema change); the pause guard stops new questions while paused but an answer already in flight before the pause can still land (outside this unit, declared); the deploy host returned online after the unit closed and the deploy followed (bullet above). **Audits:** cap audit no hit in the diff; sandbox audit only the substring `question` in comments/prompts, no objective, no UI change; secrecy scan tree and history clean; 2D-isometric audit: no renderer, tile, sprite, camera or UI changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the exact restored tick/events/digest. No schema change, migration or reset. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 180", `project_vision.md` D95.
- Changed (2026-12-21, session 179 — **a broken accord over the same wrongs waits longer each time it is broken, and a kept one clears the count — answers the question D93 left open**: after D93 seed 7 ran a cycle of accord → take → schism → retry — 16 accords (2 kept, 14 broken) and 14 schisms in 400 days, the same wrongs put to the question again `ACCORD.RETRY_MINUTES` (7 days) after every break. Two pure functions in `packages/world/src/accord.ts` read only the `Accord` records already in state: `brokenAccordsOn(records, wrong, lineage)` counts the accords that bear on the wrongs (the same pair of peoples or `wrongs` in the lineage) and closed `broken` since the last `kept` one, and `accordRetryMinutes(broken)` returns `ACCORD.RETRY_MINUTES × 2^(broken−1)` capped at the new documented parameter `ACCORD.MAX_RETRY_MINUTES` (525 600 = 365 days, the span after which the wrongs themselves fall quiet, `PRESS.PEOPLE_QUIET_MINUTES`). `accordAskable` (`apps/server/src/deliberate.ts`) reads them for the reflex and the model path alike. No new state field, record, journal field or engine word; no schema change, migration or reset. **Tests:** 2 new (`packages/world/test/accord.test.ts`: the count resets on `kept`, ignores unrelated pairs, doubles the wait 7 → 14 → 28 → 56 days … to the ceiling; `apps/server/test/conflict.test.ts`: two broken accords over the same wrongs wait twice the base week, not one) plus the `ACCORD.MAX_RETRY_MINUTES` assertion in the parameter test. **Measured** (`measure-conflict.yml` run `50734114516` on `5c332d9`, 400 simulated days, gateway off, probe 30, both seeds success, against `50712027224` on `423a1f4`): seed 7 — **10 accords (2 kept, 7 broken, 1 open)**, the gaps after each break exactly 7 → 14 days (kept day 102), 7 → 14 → 28 days (kept day 169), 7 → 14 days (day 397 open), **7 schisms (was 14), 10 peoples (was 17)**, 20 alive, 9 people-conflicts (7 spanning, max 7 grievances / 8 camps, 7 carried, 8 ended, 1 open), 8 conflicts all `yielded` (1 472 487 / 1 288 745 kcal), mismatches 0 / 0, `sameAfterReload: true`, CPU **1 121 s** (was 1 368 s); seed 1234 — **9 accords (1 kept, 8 broken)**, gaps 7 → 14 → 28 → 56 days before a kept accord (day 201), then 7 → 14 → 28 days on a new wrongs record, 23 alive (was 19), 16 conflicts (15 `yielded`, 1 `quiet`; 623 709 / 1 161 734 kcal), 10 people-conflicts (6 spanning, max 14 grievances / 18 camps, 8 carried, 8 ended, 2 open), 10 splits / 8 schisms, 11 peoples (3 open), mismatches 0 / 0, `sameAfterReload: true`, CPU 1 056 s (was 370 s). **Honest limits:** 400 days, gateway off (the model path reads the same rule but is unit-tested only); both trajectories changed and the seed-1234 CPU rise is not isolated (23 alive against 19); the cycle is slowed, not removed; the ceiling was not reached in the window (longest wait used 56 days), unit-tested only; a `kept` accord clearing the count is a deliberate reading. **Audits:** cap audit only `ACCORD.MAX_RETRY_MINUTES` (a documented parameter, a wait ceiling on an external question cadence — no state cap); sandbox audit only the substring `quest` inside `question`/`questions`, no objective, the idle measurement run produced accords and schisms with nobody acting; secrecy scan tree and diff clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the 30-day probes and the day-400 reload check (0 / 0 on both seeds). **Deploy blocked:** `scripts/deploy.sh` could not reach the deploy host (`No route to host` on SSH, LAN ping failed, public `/api/health` timed out — checked 05:50–06:01 UTC on 2026-12-21), so `5c332d9` is published to GHCR by CI but not yet pulled; re-run `./scripts/deploy.sh` when the host is reachable (no schema change, no migration, no reset). Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 179", `project_vision.md` D94.
- Deployed (2026-12-21, session 178 — **CI first: run `50715019762` on `423a1f4` (main), all eight jobs green in 9 m 23 s (02:32:54 → 02:42:17 UTC; secrecy, typecheck, the four test shards 160 files / 1 778 tests — 405 / 437 / 475 / 461 — build, images `linux/amd64`; branch run `50712018296` on the same commit green in 10 m 0 s); then `scripts/deploy.sh`**): the accord question that goes to the wrongs that are due is runtime, so the world that runs it moved with it. Both images pulled at `423a1f4e0b81` (`amd64`), the revision label matched `HEAD` before and after the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back at `423a1f4e0b81`. The world came back from its shutdown save **not reset** — tick **41 227.2**, chronicle **1 638** events, digest `8068f0104bffac19` — and, left alone with nobody acting, advanced tick **41 317.8 → 41 353.8** in 15 s (**+36.0 simulated minutes = +2.4 simulated minutes per real second**, the 1× pace of the ten-minute day), chronicle **1 639 → 1 640**, digest moving (`16e04f0625f63f15` → `aec35814bced28fe`), `stall.stalled: false`, `unmovedSeconds` 0.1, weather `clear` at **13.7 → 12.9 °C** with **0** mm precipitation; the snapshot stands at **530 401 B** with `lastError: null` (`uploaded: 1`, `snapshots: 3`, `history: 3`). No schema change, no migration, no reset. This follow-up documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Fixed (2026-12-21, session 178 — **an accord question goes to the wrongs that are due, and no pair holds the question slot forever — closes the 0 accords D92 opened on seed 7**: the seed-7 artifact of `50702212240` holds two open records of wrongs — the older `pc:p0:band>p52801:7-11:57579` (since 57 578.6, lossA 29 292 / lossB 10 223, one side frozen below `ACCORD.MIN_LOSS_KCAL` 20 000) and the newer `pc:p52801:7-11>p93535:7-4:94075` (since 94 074.6; 8 grievances / 9 camps, lossA/B 1 787 616 / 1 645 398 by day 200 — due on both sides from about day 68). `maybeAccord` (`apps/server/src/deliberate.ts`) sorted the askable records by `since` and put only the first to the question; with the gateway off `accordFor` answered `not due` for that older record, set `lastAccordTick` and spent the 720-minute cadence on the same certain refusal every time, so the due record was never asked. Two changes in `maybeAccord`: with no mind to answer (`client?.enabled` false), the askable records are filtered by `accordDue(wrong, tick)` — a record the reflex cannot lay down is no question; and among the records that are questions, the one asked longest ago goes first (never asked first; ties by older `since`, then id), through a new runtime map `accordAskedAt` (record id → simulated minute, never state, beside `lastAccordTick`), written only when the question passes the gate. With a model every askable record is still a question. No new parameter, state field, record or engine word; no schema change, migration or reset. **Tests:** 3 cases in `apps/server/test/conflict.test.ts` (1 rewritten: the reflex question is not put for short wrongs, `refusedAccords` 0, and the same mind asks the minute they become due; 2 new: a due pair is asked while an older short pair stays open, and a mind that declines is asked about the two records alternately — older, other, older). **Measured** (`measure-conflict.yml` run `50712027224` on `423a1f4`, 400 simulated days, gateway off, probe 30, both seeds success, against `50702212240` on `81cce4e`): seed 7 — **16 accords made (2 kept, 14 broken)**, first on day 67 on the record that was due (`ac:p52801:7-11>p93535:7-4:96961` over `pc:p52801:7-11>p93535:7-4:94075`, `by` `7-16` / `with` `7-12`, 1 grievance, 2 camps, 46 takes / 62 136 kcal — broken 6 min later by `7-3`, 1 507 kcal), kept day 102 and day 200 (20 160 min), 14 broken (12 within 114 min, longest 2 754 min), **20 alive**, 16 people-conflicts (14 spanning, max 8 grievances / 9 camps, 14 carried, 15 ended, 1 open), 16 splits / 14 schisms, 17 peoples (3 open), 9 conflicts all `yielded` (2 227 223 / 1 791 466 kcal), mismatches 0 / 0, `sameAfterReload: true`, CPU 1 368 s (was 0 accords, 18 alive, 2 splits / 0 schisms, 3 open peoples, CPU 1 547 s); seed 1234 — **9 accords (2 kept, 7 broken)**, first day 77, 19 alive, 14 conflicts (13 `yielded`, 1 open; 952 013 / 753 256 kcal), 8 people-conflicts (8 spanning, max 14 grievances / 17 camps, 7 carried, 7 ended, 1 open), 8 splits / 7 schisms, 9 peoples (2 open), mismatches 0 / 0, `sameAfterReload: true`, CPU 370 s (was 10 accords, 22 alive, CPU 785 s). **Honest limits:** 400 days, gateway off (the model path is unit-tested only); both trajectories changed (CPU not like-for-like; the CPU rise of session 177 remains not isolated); the broken accord is still broken by the next take and put again after `ACCORD.RETRY_MINUTES` 7 days, so seed 7 now runs a cycle of accord → take → schism → retry (16 accords, 14 schisms) — whether a record that keeps breaking should keep being asked on that clock is declared open. **Audits:** cap audit only `which.slice(0, 2)` (the test's own array); sandbox audit only the substring `quest` inside `question`/`questions`, no objective, the idle measurement run produced accords and schisms with nobody acting; secrecy scan tree and diff clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the 30-day probes and the day-400 reload check (0 / 0 on both seeds). Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 178", `project_vision.md` D93.
- Deployed (2026-12-21, session 177 — **CI first: run `50705147334` on `81cce4e` (main), all eight jobs green in 9 m 52 s (01:05:44 → 01:15:36 UTC; secrecy, typecheck, the four test shards 160 files / 1 776 tests — 461 / 435 / 475 / 405 — build, images `linux/amd64`); then `scripts/deploy.sh`**): the reflex copy that files no experience and takes no request is runtime, so the world that runs it moved with it. Both images pulled at `81cce4edbf85` (`amd64`), the revision label matched `HEAD` before and after the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back at `81cce4edbf85`. The world came back from its shutdown save **not reset** — tick **28 935.0**, chronicle **328** events, digest `d382f23a7969ebcf` — and, left alone with nobody acting, advanced tick **28 975.2 → 29 011.2** in 15 s (**+2.4 simulated minutes per real second**, the 1× pace of the ten-minute day), digest moving (`98b7f7fbfe873b83` → `0d46544846c56ecf`), `stall.stalled: false`, `unmovedSeconds` 0.2, weather `clear` at **18.2 → 19.4 °C** with **0** mm precipitation; the snapshot stands at **274 081 B** with `lastError: null` (`uploaded: 1`, `snapshots: 3`, `history: 3`). No schema change, no migration, no reset. This follow-up documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Fixed (2026-12-21, session 177 — **a reflex copy files no experience and takes no request — closes the seed 7 reload mismatch that stopped the conflict measurement at day 30**: `measure-conflict.yml` run `50700863229` on `18fb8d0` (main; 400 days, probe 30) stopped seed 7 at day 30 with `reloadMismatch: 1`, `digestMismatch: 1` (`state.policy.curation.picks.length: 32 -> 28`, picks[23] `7-0~probe|42206.6|2` → `7-14|43018.6|2`). `reflexChoices` (`packages/world/src/collective.ts`) runs `decide` on a clone of each group member whose id ends in `~probe`; `decide` (`packages/world/src/body.ts`) unconditionally called `settleAct`, which filed the member's still-open act in the shared policy pool under the copy's name — every probe re-closed the same act with a fresh gain, so the same `sampleId` sat in the pool many times, `labelWorldBatch` picked one life as two and the reload's `normalizePolicy` dropped the repeats — and a probe could also lapse or take a work order in the shared world. Four changes: `PROBE_ID_SUFFIX` / `isProbeId` live in `@ais/policy` beside `sampleId`; `decide` skips `settleAct`, `lapseOrder` and `takeOrder` for a probe (a question closes no act, files nothing and leaves every request as found); `BodyWorld.learn` files one experience per `sampleId` (the latest filing); `normalizePolicy` drops probe samples and dedupes pool keys on load. **Tests:** 4 new (`packages/world/test/collective.test.ts` 1, `orders.test.ts` 1, `policy.test.ts` 1, `checkpoint.test.ts` 1). **Measured** (`measure-conflict.yml` run `50702212240` on `81cce4e`, 400 days, gateway off, probe 30, both seeds success, against `50700863229` on `18fb8d0`): seed 7 — **full 400 days, reload / digest mismatches 0 / 0, `sameAfterReload: true`** (stopped at day 30 on `18fb8d0`), 18 alive, 9 conflicts all `yielded` with loss (1 700 281 / 1 802 199 kcal), 2 hunger splits, 3 peoples open, 0 schisms, 1 people-conflict spanning **8 grievances / 9 camps** (presses 1 467 / 1 397, loss 1 816 908 / 1 655 621 kcal), 0 accords, CPU 1 547 s; seed 1234 — 22 alive, 16 conflicts all `yielded`, 9 splits / 7 schisms, 3 open peoples, 9 people-conflicts (8 spanning, max 14 grievances / 18 camps, 7 carried, 7 ended, 2 open), 10 accords (3 kept, 7 broken), mismatches 0 / 0, `sameAfterReload: true`, CPU 785 s (on `18fb8d0`: 21 alive, 26 conflicts, 25 splits / 24 schisms, 25 people-conflicts, 28 accords, mismatches 0 / 0, CPU 407 s). **Honest limits:** seed 1234's trajectory changed (the probes no longer file experiences nor lapse or take orders on the shared world) and the pre-fix run had 0 mismatches there — the defect was trajectory-dependent; CPU rose (seed 7 708 s in session 173's run on `fa171ba` → 1 547 s; seed 1234 407 → 785 s); no accord was made on seed 7 in this window (14 in session 173's baseline); 400 days, gateway off, two seeds. **CI:** `50702204918` on `81cce4e` (branch) and `50705147334` on `81cce4e` (main) green in all eight jobs (160 files / **1 776 tests**). **Audits:** cap audit only `bodies.slice(0, 6)` (the test's own array) and `STRUCTURE.MAX_SLOPE` (documented parameter) in the diff; sandbox audit only the substring `quest` inside `question`/`request`, no objective; secrecy scan tree and diff clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the order, collective, policy and checkpoint tests and the measurement probes. No schema change, migration or reset. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 177", `project_vision.md` D92.
- Deployed (2026-12-20, session 176 — **CI first: run `50684475687` on `40cb5c2` (main), all eight jobs green in 12 m 04 s (21:48:59 → 22:01:03 UTC; secrecy, typecheck, the four test shards 160 files / 1 772 tests, build, images `linux/amd64`); then `scripts/deploy.sh`**): the one-walker errand and the fed, watered walker are runtime, so the world that runs them moved with it. Both images pulled at `40cb5c27f73d` (`amd64`), the revision label matched `HEAD` before and after the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back at `40cb5c27f73d`. The world came back from its shutdown save **not reset** — tick **642 577.275**, chronicle **12 665** events, digest `78fae43556433c89` — and, left alone with nobody acting, advanced tick **642 826.875 → 643 402.875** in 15 s (**+38.4 simulated minutes per real second**, the 16× pace of the ten-minute day), chronicle **12 667 → 12 679**, digest moving (`66a5d531fcd93dd2` → `88a94e4d4bbccd58`), `stall.stalled: false`, `unmovedSeconds` 0–0.1, weather `clear` 19.9 °C 0 mm → `rain` 7.2 °C 5.7 mm; the snapshot stands at **6 793 748 B** with `lastError: null` (`uploaded: 1`, `snapshots: 3`, `history: 0`). No schema change, no migration, no reset. This follow-up documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Fixed (2026-12-20, session 176 — **a place sends one walker at a time, and the walker still drinks and eats — closes the seed 7 hunger and 41-ground churn that session 175 opened**: D90's fixed stumble die left seed 7 losing 5 people by day 80 (2 dehydration, 3 starvation) while its camp churned **41 grounds** (3 open, picked 0.086). A diagnostic branch (removed) showed the failing look of `regardCamp` (`packages/world/src/place.ts`) putting a fresh `settle` errand on a holder every hour without asking whether one was already live (**256 set-outs / 12 taken in 200 days**) and step 0 of `decide` (`packages/world/src/body.ts`) walking a founder before thirst and hunger, so walkers left the ground with an empty stomach and the ground lost its hands. Three changes: `errandLive(camp, bodies, tick)` holds a place's sending while any living holder carries a live errand (`intent.until >= tick`) or a live founding (`tick - founding.since <= CAMP.FOUNDING_LIMIT_MINUTES`), guarded in both the thin and the failing branch of `regardCamp` after the `RECONSIDER_MINUTES` check; the founder fast-path now also requires `water >= BODY.THIRST_BELOW`; `pursueIntent` `case 'settle'` returns false at `energy <= CAMP.HUNGRY_RESERVE` so a hungry walker forages first (errand and founding stay armed, the walk resumes). No new parameter, state, record or engine word; no schema change, migration or reset. **Tests:** 4 new in `packages/world/test/camp.test.ts` (one set-out per live errand on a spent ground, one per live errand on a worn ground, a thirsty founder drinks and keeps the errand, a hungry body with a settle intent forages and resumes). **Measured** (`measure-demography.yml` run `50660098228` on `295f4df`, 400 days, sample 20, step 1, quiet, ask body, store keep, skill keep, against `50636542949` on `d5e4b3d`): seed 7 — **20 alive at day 380 (18 start + 2 births), 0 dead**, camp (−1664, 1134) held 361 days, grounds **14** (3 open), picked 0.171, CPU 441 s (was 14 alive, 5 dead, 41 grounds, 1 012 s); seed 1234 — **22 alive at day 380, 4 births, 0 dead**, grounds 3 (was 18 alive, 1 hypothermia death); seed 20260101 — **18 alive at day 380, 2 births, 1 hypothermia death (day 60)**, grounds **9** (was 12 alive, 9 hypothermia deaths, grounds 16). **Honest limits:** seed 7's camp still turns grounds as its harvest wears (14 in 400 days, picked floor 0.17–0.22) — reduced, not removed; all three trajectories changed; 400 days, gateway off, body-only store and skill, three seeds. **CI:** `50658638764` on `295f4df` green in all eight jobs in 13 m 36 s (160 files / **1 772 tests**: 404 / 435 / 475 / 458; build, images `linux/amd64`). **Audits:** cap audit only `FOUNDING_LIMIT_MINUTES` (documented parameter) and `glycogenCapacity` / `waterCapacity` (test names) in the diff, no state cap; sandbox audit no hit in the diff; secrecy scan tree clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the camp tests' reload/digest checks and the reproduction harness. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 176", `project_vision.md` D91.
- Deployed (2026-12-20, session 175 — **CI first: run `50639708680` on `420c108` (main), all eight jobs green (secrecy, typecheck, the four test shards 160 files / 1 768 tests, build, images `linux/amd64`); then `scripts/deploy.sh`**): the per-metre stumble hazard is runtime, so the world that runs it moved with it. Both images pulled at `420c10882f01` (`amd64`), the revision label matched `HEAD` before and after the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back at `420c10882f01`. The world came back from its shutdown save **not reset** — tick **41 160.075**, chronicle **5 497** events, digest `3de7e328215f563e` — and, left alone with nobody acting, advanced tick **41 272.275 → 41 308.875** in 15 s (**+2.44 simulated minutes per real second**, the ten-minute day at 1×: 2.4), chronicle **5 497 → 5 499**, digest moving (`e89eeb39cd0a1d14` → `e398109477228ff7`), `stall.stalled: false`, `unmovedSeconds` 0.2–0.3, weather `clear` at **9.1 → 7.9 °C** with **0** mm precipitation; the snapshot stands at **5 556 681 B** with `lastError: null` (`uploaded: 1`, `snapshots: 3`, `history: 3`). No schema change, no migration, no reset. This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Fixed (2026-12-20, session 175 — **the stumble die is thrown per metre walked, not per simulated minute — closes the seed 20260101 band collapse that session 174 opened**: `moveToward` (`packages/world/src/body.ts`) took the old `BODY.STUMBLE_CHANCE_PER_MIN` **0.0016 per simulated minute** on broken ground (`STUMBLE_SLOPE` 1.15), while the ground one simulated minute covers shrinks with the day (`BODY.WALK_MPS` 1.35 × `REAL_SECONDS_PER_DAY` / 86 400: 13.5 m a minute at the four-hour day, 0.5625 m a minute at the ten-minute day) — so the same slope was **24× more dangerous under the ten-minute day than the four-hour day** and 144× more than the authored gait (0.0016 a minute at `WALK_MPS_REAL` 1.35 m/s = 81 m a minute = one fall per 50.6 km), which is how seed 20260101 lost 10 of 13 dead to injury by day 100 (`50625234810` on `e144fbe`: 18 → 5, women 4 → 0 by day 40, 0 born). The hazard is now **`BODY.STUMBLE_CHANCE_PER_METRE` = 0.0016 / (1.35 × 60) ≈ 1.975e-5 per metre** (`packages/world/src/params.ts`), `moveToward` sums the tiles it walked (`walkedMetres = walkedTiles × WORLD.TILE_METRES`) and throws the same `hash4` once against `stumbleChance(walkedMetres)` (exported helper); roll key, slope, `STUMBLE_INJURY` 0.22 and the injury formula unchanged. **Tests:** 2 new in `packages/world/test/movement.test.ts` (the authored rate at any step — 0.0016 per 81 m, 50.625 km a fall; the same steep walk cut into 2-minute and 30-second steps throws the same die, mismatches 0) and 1 rewritten in `packages/world/test/reproduction.test.ts` (the long body-only band now asserts every child born in the 400-day run outlives infancy, ≥ 30 days). **Measured** (`measure-demography.yml` run `50636542949` on `d5e4b3d`, 400 days, sample 20, step 1, quiet, ask body, store keep, skill keep, against `50625234810` on `e144fbe`): seed 20260101 — **12 alive at day 380 (3 women), 3 births (day ~300, 2 at day ~340), 9 deaths all hypothermia (1 day 40, 2 day 80, 2 day 340, 4 day 380)**, camp (4114, −1254) held 319 days (grounds 12, open 3, picked 0.13) against 18 → 5 by day 100, 10 injury, women 0, 0 born; seed 1234 — **1 birth (day ~320), 1 hypothermia death (day ~370), 18 alive at day 380**, 10 women, camp (−3144, −1642) held 378 days (was 3 born, 1 injury death); seed 7 — **1 dehydration death by day 60 and 4 more (1 dehydration, 3 starvation) by day 80, 13 alive days 100–360, 1 birth, 14 alive at day 380**, camp (−1622, 1162) held 375 days with grounds **41** and open 3 (was 18 alive, 0 died, 2 born). **Honest limits:** on seed 7 the stumble die is the only difference between the two runs and the band now starves while its camp churns 41 grounds (3 open) — **declared open**, the next measurement; seed 1234's trajectory changed with the fix; the body-only reproduction harness (no `world.policy`, no claims) on seed 1234 ends all 20 dead of hypothermia days 390–392 (2 children born days 293.8 and 298.1 lived 94–96 days), so its long test guards the infant's first month, not the band's winter — the server's band on the same seed is 18 strong at day 380. **CI:** `50636527261` on `d5e4b3d` red on shard 4 only, `50637743075` on `3a36276` red on shard 4 only with the census, **`50638769801` on `420c108` green in all eight jobs in 4 m 34 s** (160 files / **1 768 tests**: 458 / 435 / 404 / 471; shard 4 175.3 s; build, images `linux/amd64`). **Audits:** cap audit only `bodies.slice(start)` in the test census (the test's own array, not a state cap); sandbox audit no hit in the diff; secrecy scan tree clean; 2D-isometric audit no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the reproduction digest checks and the same-die test; no schema change, migration or reset. `docs/configuration.md` row updated. Evidence: [`MEASURE.md`](./MEASURE.md) §"Session 175", `project_vision.md` D90.
- Deployed (2026-12-20, session 174 — **CI first: run `50628749301` on `4ee7a94` (main), all eight jobs green in 9 m 58 s (secrecy, typecheck, the four test shards 160 files / 1 766 tests — 402 / 471 / 458 / 435 — build, images `linux/amd64`); then `scripts/deploy.sh`**): the ten-minute day and the place-keeping rules shared with the probe are runtime, so the world that runs them moved with it. Both images pulled at `4ee7a94de25e` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back at `4ee7a94de25e`. The world came back from its shutdown save **not reset** — tick **26 851.875**, chronicle **3 374** events, digest `fd431f49bdc10406` — and, left alone with nobody acting, advanced tick **26 863.88 → 26 895.68** in 13 s (**+2.446 simulated minutes per real second**, the ten-minute day at 1×: 2.4), chronicle **3 374 → 3 379**, digest moving (`be211bed80e8f144` → `420b355630d6e673`), `stall.stalled: false`, `unmovedSeconds` 0.1, weather `clear` at **8.5 °C** with **0** mm precipitation; the snapshot stands at **4 055 911 B** with `lastError: null` (`snapshots: 3`, `uploaded: 1`). No schema change, no migration, no reset. This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Fixed (2026-12-20, session 174 — **the place-keeping rules move out of the server into `packages/world/src/place.ts`, and the reproduction probe calls them instead of a hand-written copy that had fallen behind — closes the red shard 4**: the first `main` run with the ten-minute day was red in one job only (run `50620597662` on `e144fbe`: `reproduction.test.ts` "conceives, carries and gives birth over a long stretch of days", seed 1234, 400 days, 327.7 s, `expected false to be true` at line 538 — no child born in the run still alive at its end; 1 failed | 470 passed, the other seven jobs green). The probe's `keepPlace` was a copy of the server's place rules with no worn-ground errand, no `endSettleErrand`, and camp events read up to an hour late: diagnosed on a temporary branch (`diag/repro2`, run `50625409546`, removed) where the unfaithful copy collapsed on seed 1234 and the server's own rules, in `BODY.MAX_STEP_MINUTES` slices, kept **18 alive throughout, 3 births (days 304, 305, 358), every child alive at day 400, 19 alive at day 400 (2 hypothermia deaths at day 390)**. `regardCamp`, `takePlace`, `endSettleErrand` and the `PlaceState` / `PlaceEvent` types now live once in `packages/world/src/place.ts` (exported by `@ais/world`), `apps/server/src/sim.ts` calls them through `placeOf(rt)` (the duplicates and their unused imports removed), and `packages/world/test/reproduction.test.ts` builds the `PlaceState` and calls the same functions. No server behaviour changes: same functions, same order, one formula. No new state, parameter or engine word; no schema change, no migration, no reset. The extraction's first CI run `50627431982` on `7ae9ddc` was red on typecheck only (`CAMP` imported from `./camp` instead of `./params`), fixed in `4ee7a94`; the next run `50627579786` (branch) and `50628749301` (main) are green in all eight jobs (160 files / 1 766 tests; shard 4 9 m 31 s). **Audits:** cap audit no hit in the unit diff (only `BODY.MAX_STEP_MINUTES` as the harness slice bound, a documented parameter); sandbox audit no hit in the diff; secrecy scan tree clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the test's own digest/reload checks. Evidence and audits: [`MEASURE.md`](./MEASURE.md) §"Session 174" and `project_vision.md` D89.
- Changed (2026-12-20, session 174 — **one simulated day lasts ten real minutes at 1×, and the mobile header shows the day and the year**: the operator asked for a ten-minute day (the four-hour day felt too slow) and saw only the hour on a phone. `WORLD.REAL_SECONDS_PER_DAY` **14 400 → 600**, `SIM_MINUTES_PER_REAL_SECOND` **0.1 → 2.4** (`1440 / 600`): one simulated hour is **25 real seconds** at 1×, one 250 ms tick **0.6 simulated minutes**, and the live speed ceiling is **16×** (`BAND_MINUTES_PER_TICK` 16 → 9.6 min/tick; 32× is refused with 16×). A person still walks `WALK_MPS_REAL` 1.35 m per real second on screen, which is `BODY.WALK_MPS` **0.009 375** m per simulated second (~810 m / 202 tiles per day, `GAIT_SIM_SECONDS` 79.2); `TRAVEL_LIMIT_MINUTES` is derived from the ground (**960**, `TRAVEL_LIMIT_TILES` 135 ÷ `WALK_MPS` × 60 / 4 m, was 40 — at 40 the reach would be 5.6 tiles); sky warp adapts by itself (`clearDaySeconds` 90, `steadyDaySeconds` 20: 1×–4× exact, 8× 0.214, 16× 0.75, 32× mean). Below 480 px the header now stacks the day and year above the season under the hour (`TopBar.tsx`, `styles.css`), and the World drawer repeats them beside the climate (`Drawers.tsx`). **What the shorter day exposed (CI profile run `50618854499`, seed 1234, 20 days, temporary branch removed):** a body past the rim (`radius / 3` = 16 Manhattan tiles) of the one shared water disc re-flooded **9 409 tiles** on every 2-minute decision — **3 465 floods, 83.1 s of the 91.4 s** the band ran by day 20 (step time 578 ms on day 1 → 91.4 s on day 20). Fixed in the world with caches of pure functions, never state: `WaterReach` keeps up to `BODY.WATER_COVER_DISCS` **8** discs (oldest evicted, exact centres reused, `nearDisc` first, tile cache read through `readTile`); `waterWithin` bounded walk answers `camp.waterInReach` (cached in `BodyWorld`, `WATER_WITHIN_CACHE` **8 192**, cleared on a shift); `BodyWorld.groundHere` / `standingFood` reads the ground from the tile alone (`heldGround` 17 samples); reflex 1b — a body on its feet at a bank drinks its fill (`DRINK_FILL_BELOW` **0.98**, one `DRINK_L` per `DRINK_MINUTES`; measured in run `50609784012`, two builders with a heap 12–13 tiles from the bank carried 178/480 and 200/480 minutes of labour and never finished it); `moveToward` skips the route flood for a `drink` body. **Tests:** pace-dependent harnesses read the simulated windows from `simMinutesPerTick` / the world's clock (`world/{body,camp,climate,movement,perception,reproduction,structure,waterreach}`, `server/{api,camp,people,sim,will-share}`, `web/{bodysprite,skywarp,speed}`); 2 new cases in `packages/world/test/waterreach.test.ts` (a place flooded once answers the same when the band walks back and forth; the cache is bounded and evicts the oldest, the answer still the ground's) and 1 in `packages/world/test/camp.test.ts` (`groundHere` agrees with the tile-by-tile reading over picked, fresh and waterside ground). **Measured** (`measure-demography.yml` run `50625234810` on `e144fbe`, 400 days, sample 20, step 1, quiet, ask body, store keep, skill keep, against the four-hour-day run `50601115047` on `2cca731`): seed 7 — **18 alive, 0 died, 2 born** (was 5 died, 1 born); seed 1234 — **3 born, 1 died**, 10 women (same); seed 20260101 — **collapsed 18 → 5 by day 100 (13 died: 10 injury, 3 hypothermia), women 4 → 0 by day 40, 0 born** (was 10 alive at day 380 with 6 women and births) — **declared open**, not isolated between `2cca731` and `e144fbe` (candidates: `TRAVEL_LIMIT_MINUTES`, `DRINK_FILL_BELOW`, the bounded water walk). **Honest limits:** the profiling and diagnosis branches were deleted; the demography run predates the place-rule extraction (no server behaviour changed); seed 20260101's collapse is the next measurement; the sky-warp sweep runs at the 32× mean in unit tests and the 1×–16× rungs are pinned by `skywarp.test.ts`. **Audits:** cap audit: `WATER_COVER_DISCS` / `WATER_WITHIN_CACHE` / `TILE_CACHE` / `LOCAL_CACHE` / `WEATHER_CACHE` are evictable caches of pure functions, never caps; the unit diff's only hit is `BODY.MAX_STEP_MINUTES`, a documented parameter; sandbox audit: no hit in the diff, the deployed world advanced idle with nobody acting; secrecy scan tree clean; 2D-isometric audit: no renderer, tile, sprite or camera changed (only header text/CSS on mobile); scale and art gates not exercised (no pixel changed). `docs/configuration.md` rows updated (`DRINK_FILL_BELOW`, `WATER_COVER_DISCS`, `WATER_WITHIN_CACHE`). Evidence: `MEASURE.md` §"Session 174", `project_vision.md` D89.
- Deployed (2026-12-20, session 173 — **CI first: run `50584328151` on `868dfe7`, all eight jobs green in 7 m 36 s (secrecy, typecheck, the four test shards 160 files / 1 762 tests, build, images `linux/amd64`); then `scripts/deploy.sh`**): the worn-ground stayer guard is runtime, so the world that runs it moved with it. Both images pulled at `868dfe7a4570` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back at `868dfe7a4570`. The world came back from its shutdown save **not reset** — tick **23 060.475**, chronicle **2 920** events, digest `85b150d43ed26e2b` — and, left alone with nobody acting, advanced tick **23 061.725 → 23 062.925** in twelve seconds, digest moving (`9b02194c66bc19d3` → `b548b2a1ffa46bca`), `stall.stalled: false`, `unmovedSeconds` 0.1, weather `clear` at **10.1 °C** with **0** mm precipitation; the snapshot stands at **3 572 856 B** with `lastError: null` (`snapshots: 3`, `history: 3`). No schema change, no migration, no reset (the guard reads existing state). This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Fixed (2026-12-20, session 173 — **issue #27: a worn ground with no grown stayer now sends nobody, so a worn camp stops relocating whole — and the same-people-two-grounds split is observed in a measured run**: session 172's worn ground sent its grown free hands to found a second ground for the same people, and when no grown holder stayed it moved the place **whole**; on seed 7 every grown holder was a free hand, so the whole-move fallback relocated the camp about every five days (25 thin set-outs, 24 foundings by day 118) and the split stayed unit-tested only (`thinSplits` 0, `peopleMaxGrounds` 1, CPU 988 s). Now `comersTo(..., 'thin')` (`packages/world/src/camp.ts`) calls the errand off (`goers: []`, `split: false`) when no grown holder would stay on the worn ground — a second ground needs a carer to keep the first — and `regardCamp`'s thin branch (`apps/server/src/sim.ts`) carries the same stayer guard before naming a mover (no `sentAt`, no `nextPlace`, no `settle` intent). The worn ground stays whole until the hunger or spent path moves it. No new state, record, parameter or engine word; no schema change, no migration, no reset. **Tests:** 1 new (`apps/server/test/camp.test.ts` — the no-grown-stayer scenario on the real runtime: 3 simulated days, 0 set-outs, same camps and settlements, `until` null, every living body still holds the camp) and 1 rewritten (`packages/world/test/camp.test.ts` — the errand called off when every grown holder is free or only small children would stay); the first CI run `50584046176` on `fa171ba` was red on shard 1 only, because the new server test assumed the band at t=0 had no under-16 holders — it has 11, none in a grown holder's care, and `868dfe7` asserts that instead; the other seven jobs were green there. **Measured** (`measure-conflict.yml` run `50584080319` on `fa171ba`, **400 simulated days**, gateway off, 4-minute steps, probe 30, both seeds success): seed 7 — `thinSetOut` **25 → 1**, `thinFoundings` **24 → 1**, `thinSplits` **0 → 1**, `peopleMaxGrounds` **1 → 2**, CPU **988 → 708 s**; the one thin errand (day 359 at the worn camp `k-1646:1128:480600`, 8 holders, set out by `7-11` to (-1636, 1104), 26 tiles) was taken the same day **`split: true`, moved 6 / stayed 2** — the same-people-two-grounds split observed in a real run for the first time, one people holding two grounds; at day 400 seed 7 holds 10 conflicts (all resolved: 1 `quiet`, 1 `exhausted`, 8 `yielded`), 12 schisms, 15 people-conflicts (11 spanning, max 7 grievances / 10 camps, 10 carried), 14 accords (1 kept, 12 broken, 1 open), 4 open peoples, reload / digest mismatches **0 / 0**, `sameAfterReload: true`, 708 CPU s; seed 1234 — 0 thin errands, counts unchanged (1 conflict open, 58 splits / 57 schisms, 57 accords all broken, 3 open peoples), mismatches **0 / 0**, `sameAfterReload: true`, 723 CPU s. The trajectory changed as a consequence (declared: seed 7 against session 172's 15 conflicts, 19 schisms, 32 people-conflicts, 25 accords, 5 open peoples). **Honest limits:** 400 days, gateway off (the model path is unit-tested only); exactly one thin split on seed 7 (day 359) and none on seed 1234; the second ground's deeper-time fate is not measured here (a 1 000-day run was dispatched with the same commit). **Audits:** cap audit no hit in the unit diff; sandbox audit no hit, the idle measurement run produced a thin split, conflicts, schisms and accords with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI. Evidence and audits: [`MEASURE.md`](./MEASURE.md) §"Session 173" and `project_vision.md` D88.
- Deployed (2026-12-20, session 172 — **CI first: run `50570606703` on `e4114b1`, all eight jobs green in 10 m 26 s (secrecy, typecheck, the four test shards 40 + 40 + 40 + 40 files / 470 + 457 + 432 + 402 = 1 761 tests, build, images `linux/amd64`); then `scripts/deploy.sh`**): the worn-ground founding is runtime, so the world that runs it moved with it. Both images pulled at `e4114b1fa4aa` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, and the running container read back at `e4114b1fa4aa`. The world came back from its shutdown save **not reset** — tick **22 301.8**, chronicle **2 835** events, digest `62c8e95d28c41476` — and, left alone with nobody acting, advanced tick **22 304.075 → 22 305.75** in twelve seconds, digest moving (`7e2231d1569aa25e` → `f3c72d4058dedddd`), `stall.stalled: false`, `unmovedSeconds` 0–0.2, weather `clear` at **14 °C** with **0** mm precipitation; the snapshot stands at **3 477 099 B** with `lastError: null` (`snapshots: 3`, `history: 3`). No schema change, no migration, no reset (`thinSince` heals to null in the loader). This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Added (2026-12-20, session 172 — **issue #27: a ground whose harvest is wearing down now sends its grown free hands to found a second ground for the same people — the worn ground keeps whoever carries a small child, so one people can hold two grounds without parting**: a people could hold one ground at a time. `CAMP.THIN_PATIENCE_MINUTES` (4 320, three days) is the clock of a **worn** ground — picked past `CAMP.FRESH_PICKED` (0.25) while still feeding every holder and not spent; `Camp.thinSince` and `CampStrain.worn` record it and clear it when the ground is fresh again or the place fails; `freeHands(holders, bodies, tick)` (`packages/world/src/camp.ts`) is a grown holder with no living child under `BODY.ADULT_AGE_YEARS` of its own; `comersTo(..., 'thin')` sends only those, and only when the walker is one of them, at least `CAMP.SPLIT_MIN_HOLDERS` (4) can go and a grown body stays — a ground kept by small children alone is not a place, and a place with no one in care moves whole as before; `nextPlace` takes a typed `margin` (0 for a thin errand: a worn ground can still be fed to the brim); `regardCamp` / `takePlace` (`apps/server/src/sim.ts`) carry the errand through the arrival `camp` event (`because: 'camp:thin'`), call it off with no founding when the goers came to nothing, keep the people (only a hunger split founds a new one) and close no ground on a split; `CampView`, the chronicle (`placeWhyThin`, en/it: "the ground was getting thin" / "la terra si stava diradando") and the settlement sheet's reason name it; `scripts/measure-conflict.ts` counts `thinSetOut`, `thinFoundings`, `thinSplits`, `openCampsNow` and logs `camp-thin-set-out` / `camp-thin-taken`. **Tests:** 5 new (`packages/world/test/camp.test.ts` 3 — the worn clock starts and clears, free hands and a grown stayer, the errand called off or moved whole; `apps/server/test/camp.test.ts` 1 — a worn ground with a mother and a small child founds a second ground, split `true`, moved ≥ 4, stayed > 0, two open places, **one people on both**, no live founding left, reload keeps digest and both places; `apps/web/test/chronicle.test.ts` 1 — the `thin` taken event in en/it) plus `thinSince` in the exact camp key lists. **Measured** (`measure-conflict.yml` run `50570690955` on `e4114b1`, **400 simulated days**, gateway off, 4-minute steps, probe 30, both seeds success, artifacts `conflict-1234` / `conflict-7`): seed 7 — **`thinSetOut` 25, `thinFoundings` 24, `thinSplits` 0**, `peopleMaxGrounds` 1, 3 open camps and **5 open peoples** (22 total, 17 ended), 15 conflicts (13 resolved: 7 `quiet`, 6 `yielded`), 19 schisms, 32 people-conflicts (14 spanning, max 5 grievances / 5 camps, 16 carried), 25 accords (5 kept, 19 broken, 1 ended), reload / digest mismatches **0 / 0**, `sameAfterReload: true`, 988 CPU s; seed 1234 — **0 thin errands** (`peopleMaxGrounds` 1), 58 people-splits / 57 schisms, 57 accords all broken, 3 open peoples, mismatches **0 / 0**, `sameAfterReload: true`, 696 CPU s. **Honest limits:** in the 400-day window no worn camp held a grown body with a small child of its own, so every thin founding on seed 7 moved the place whole (moved = holders, stayed 0 — the band's own children at t=0 have no recorded mother, and a born child appears only from the second year on): the same-people-two-grounds split is unit-tested only and `peopleMaxGrounds` stays 1, so the S6 gate's two-nations clause is not claimed met; the whole-move branch also made seed 7 relocate about every five days on worn ground (24 foundings by day 118) and changed the trajectory (5 open peoples against 3 in session 171's baseline; CPU 425 → 988 s, declared); the band at t=0 has no mother of a small child, and a longer window is the next measurement. **Audits:** cap audit two hits in tests only (`campLog.slice(-12)`, `grown.slice(0, CAMP.SPLIT_MIN_HOLDERS - 1)`), no state cap; sandbox audit no hit in the unit diff, the idle measurement run made 24 foundings with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; the first CI run (`50570108667` on `3b5c883`) was red on typecheck only (`margin = CAMP.BETTER_MARGIN` inferred the literal `0.05`, so passing `0` failed; `nextPlace` now takes `margin: number`, `e4114b1`), the four test shards were already green there. Evidence and audits: [`MEASURE.md`](./MEASURE.md) §"Session 172" and `project_vision.md` D87.
- Deployed (2026-12-19, session 171 — **CI first: run `50553164740` on `20eebbc`, all eight jobs green in 6 m 53 s (secrecy, typecheck, the four test shards, build, images `linux/amd64`); then `scripts/deploy.sh`**): the wrongs that carry on between peoples and the errands to the shared ground are runtime, so the world that runs them moved with it. Both images pulled at `20eebbcaabca` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `ok: true, worlds: 1, stalled: false`, and the running container read back at `20eebbcaabca`. The world came back from its shutdown save **not reset** — tick **21 126.375**, chronicle **2 732** events, digest `5fc24daaa06ad7b8` — and, left alone with nobody acting, advanced tick **21 128.55 → 21 130.075** in fifteen seconds (**+1.525 simulated minutes = 0.1 simulated minutes per real second**, the 1× pace), digest moving (`f97b0e70d09fa895` → `d77a260604a66040`), `stall.stalled: false`, `unmovedSeconds: 0.2`, weather `clear` at **8.8 °C** with **0** mm precipitation; the snapshot stands at **3 365 667 B** with `lastError: null` (`snapshots: 3`). No schema change, no migration, no reset. This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Added (2026-12-19, session 171 — **issue #27: a conflict between two peoples now spans more than one grievance, and takes on the shared ground are still sent while the wrongs stand**: a `PeopleConflict` outlived the grievance that opened it but carried nothing across a parting (the people closed and the wrongs went with it), and the place-level errands to the shared ground stopped as soon as the one grievance closed. `packages/world/src/people-conflict.ts` adds `carryPeopleConflict(...)` (a record carried onto the group that keeps the wronged ground: canonical pair, the same side keeps presses/loss, `succeeds` the old id, `sentAt` the minute the wrongs were last sent, open once per unordered pair at the same `since`), `peopleConflictLineage(...)` (the record and the records it `succeeds`), and `sentAt` / `succeeds` on the record (normalized on load, legacy snapshots heal to `since` / `null`); `packages/world/src/accord.ts` adds `latestAccordOnWrongs(...)` and `wrongsLaidDown(...)` (wrongs are laid down only while the latest accord of the whole lineage was `kept` and no take came since); `apps/server/src/sim.ts` carries the wrongs in `partWrongedPlace` (a `people-conflict` `phase: 'carried'` chronicle event, rendered en/it), sends both places' errands to the best shared ground every `PRESS.SEND_EVERY_MINUTES` 120 while the wrongs stand (`pressForWrongs`, after `stepPeopleConflicts`, before `stepAccords`; no errand while `wrongsLaidDown`), and `stepConflict` skips the errand when the wrongs between the two camps' peoples are laid down; `apps/server/src/deliberate.ts` `accordAskable` reads the whole lineage (retry a broken accord after `ACCORD.RETRY_MINUTES` 10 080, ask again after a new take, never while a kept accord of the lineage still stands). No new parameter, no new engine word for a nation, a war or a treaty. **Measured** (`measure-conflict.yml` run `50553735768` on `20eebbc`, **400 simulated days**, gateway off, 4-minute steps, probe 30, both seeds success): seed 7 — **12 people-conflicts spanned more than one grievance** (`peopleConflictSpanning` **12**, `peopleConflictMaxGrievances` **8**, `peopleConflictMaxCamps` **7**, 7 `spread` events, 12 `carried`, 14 records total, 13 closed `ended`, 1 open; 8 place-grievances all resolved 4 `exhausted` / 4 `yielded`), **13 accords made, all 13 broken** (a break completed; `accordKept` 0, longest 13 138 min), 13 schisms, **3 open peoples** at day 400, mismatches **0 / 0**, `sameAfterReload: true`, 425 CPU s; seed 1234 — 58 people-conflict records, 56 carried, 57 schisms, 57 accords all broken, `peopleConflictSpanning` 0 (one place-grievance only, so no record reached a second grievance), **3 open peoples**, mismatches **0 / 0**, `sameAfterReload: true`, 595 CPU s. **Tests**: 10 test cases added or rewritten (`packages/world/test/people-conflict.test.ts` 4, `packages/world/test/accord.test.ts` 2, `apps/server/test/conflict.test.ts` 4 — one of them the rewritten schism test) plus assertions in the web chronicle test. CI `50553164740` on `20eebbc` green in all eight jobs (6 m 53 s); deployed via `scripts/deploy.sh` at `20eebbcaabca`. **Honest limits:** 400 days, gateway off (the model path is unit-tested only); `accordKept` 0 in this window (the longest 9.1 days against the 14-day term) because the places keep being sent while the wrongs stand; seed 1234's single place-grievance keeps its records at one grievance each. **Audits:** cap audit no hit in the unit diff; sandbox audit only the substring `quest` inside `question`/`questions`, no objective, the idle measurement run made 12 spanning conflicts and 13 breaks with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI. Evidence and audits: [`MEASURE.md`](./MEASURE.md) §"Session 171" and `project_vision.md` D86.
- Deployed (2026-12-19, session 170 — **CI first: run `50532354020` on `ea32c71`, all eight jobs green in 6 m 02 s (160 files / 1 747 tests across the four shards, typecheck, secrecy, build, images `linux/amd64`); then `scripts/deploy.sh`**): the pace is runtime, so the world that runs it moved with it. Both images pulled at `ea32c7185169` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `ok: true, worlds: 1, stalled: false`, and the running container read back at `ea32c7185169`. The world came back from its shutdown save **not reset** — tick **19 815.575**, chronicle **2 547** events, digest `c4f548e0857e3abf` — and, left alone with nobody acting, advanced tick **19 819.10 → 19 820.30** in twelve seconds (**+1.20 simulated minutes = 0.1 simulated minutes per real second**, the new 1×), digest moving (`d2ab9b2c4e03ae44` → `cc6ce808913c2a73`), `stall.stalled: false`, `unmovedSeconds: 0.2`; the snapshot stands at **3 144 982 B** with `lastError: null` (`snapshots: 3`, `history: 3`). No schema change, no migration, no reset. This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Changed (2026-12-19, session 170 — **one simulated hour costs ten real minutes at 1×, and the live speed ladder reaches 512×**: the world day was two real hours and the band's 16-minute-per-tick ceiling capped the live ladder at 256×; now `WORLD.REAL_SECONDS_PER_DAY` **7 200 → 14 400** (four real hours), `SIM_MINUTES_PER_REAL_SECOND` **0.2 → 0.1** (one simulated hour = 600 s real; one tick at 250 ms = **0.025 simulated minutes**) and the live ceiling is **512×** (12.8 min/tick; 1024× asks for 25.6 and is refused). `BODY.WALK_MPS` auto-scales **0.1125 → 0.225 m per simulated second**, so a person still walks **1.35 m per real second** (~20 km per simulated day instead of 10), and `GAIT_SIM_SECONDS` **6.6 → 3.3** (0.55 s footfall of real time); the tick cadence and the ceiling rule are shared as `WORLD.TICK_INTERVAL_MS` (250) and `maxLiveSpeedFor()` in `@ais/world`, read by both the server ticker and `SpeedMenu`. Tests updated for the four-hour day (`body.test.ts`, `bodysprite.test.ts`, `sim.test.ts`, `skywarp.test.ts`, `speed.test.ts`, fire/will loops preserving simulated duration) and for the doubled stride in the coarse test harness (`camp.test.ts` and `people.test.ts` now step one simulated minute, landed on whole minutes). `docs/configuration.md` rows updated. Cap audit: hits only comments/documentation (`MAX_SPEED`, `MAX_STEP_MINUTES`) and `maxLiveSpeedFor`'s own preset ceiling, no state cap; sandbox audit: only the substring `quest` inside `request(s)`, no objective/end state, the deployed world advanced idle with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed). Evidence: `MEASURE.md` §"Session 170", `project_vision.md` D85.
- Fixed (2026-12-19, session 170 — **the speed select box offered rungs the server silently snapped back**: `SpeedMenu` listed all 20 presets up to 524288× while `/api/world/speed` stores `min(requested, maxLiveSpeed())`, so selecting 512× or above showed a pace the world was not living; it now offers only presets ≤ `maxLiveSpeedFor()` (1× … **512×**), and `App.tsx` `changeSpeed` reconciles the header `speed`/`paused` with the server's answer (and reverts on refusal) instead of leaving the optimistic choice). New tests: `apps/web/test/speed.test.ts` (four-hour day, 600 s per simulated hour at 1×, fastest offered rung 512×, 1024× excluded), `apps/server/test/api.test.ts` (`POST /api/world/speed` keeps 512× and answers 1024× with 512×), plus the pace harness fixes: `packages/world/test/body.test.ts` dt 0.05→0.025, `apps/web/test/bodysprite.test.ts` gait read from `WORLD.REAL_SECONDS_PER_DAY`, `apps/server/test/camp.test.ts` + `people.test.ts` minute steps.
- Deployed (2026-12-19, session 169 — **CI first: run `50517063641` on the code `63dc82d`, all eight jobs green in 8 m 52 s; then `scripts/deploy.sh`**): the schism is runtime, so the world that runs it moved with it. Both images pulled at `63dc82d54737` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `ok: true, worlds: 1, stalled: false`, and the running container read back at `63dc82d54737`. The world came back from its shutdown save **not reset** — tick **18 985.05**, chronicle **2 439** events, digest `72deb1bd64e09453` — and, left alone with nobody acting, advanced tick **18 986.55 → 18 989.0** in twelve seconds with the digest moving (`2c60cb490037b975` → `9a8f1e4d944f155a`), `stall.stalled: false`, `unmovedSeconds: 0.2`, weather `rain` at **13 °C** with **3.99** mm precipitation; the snapshot pushed **2 995 265 B** with `lastError: null` (`snapshots: 3`). No schema change, no migration, no reset (`cause: 'wrong'` heals in the loader). This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Added (2026-12-19, session 169 — **issue #27: a place wronged after its people laid the wrongs down in an accord parts from its people (the schism)**: an `Accord` between two peoples was broken by the next take and the same two peoples went on standing on the same two grounds. Now the take that breaks an open accord also **parts the wronged ground from its people** (`partWrongedPlace` in `apps/server/src/sim.ts`, called from `takePress` after the take is counted on the record between the two peoples): the holders of the wronged place who stood in the wronged people are founded into a new `People` by `splitPeople(wronged, leader.id, place.id, place.id, 'wrong', tick)` — `packages/world/src/people.ts` adds the cause **`'wrong'`** to `PeopleCause` (`'born' | 'hunger' | 'wrong'`; `normalizePeople` keeps `'wrong'` and heals a snapshot written before the cause, or with an unknown one, to `'hunger'`) — and the chronicle hears a `people` `phase: 'split'` event with `cause: 'wrong'`, `by`, `movers`, `stayed` and `from` = `to` the wronged place. **Who leads** follows the spokesbody rule the world already uses (adult holder with the most energy left, ties to the smaller id; any holder when no adult stands; a people id already taken that minute is skipped). **Nobody is moved and nobody dies**: the bodies stay on their ground, the ground stays held by the people that parted, a people that still holds another ground lives on there, and when the wronged ground was its only one `stepPeoples` closes the old people in the same tick (its open `PeopleConflict` record then closes `ended`). **`notePeopleWrong` reads the peoples off the living bodies holding the two places at the minute of the take** (`peopleOfCamp`), so a wrong after a parting is counted between the new people and the taker. No new parameter, **no word for a nation, a war, a treaty, a secession or a political form in the engine**; en/it chronicle wording (`peopleSchism`, `peopleWhyWrong`), and `scripts/measure-conflict.ts` counts `peopleSchisms` and `peopleMaxGrounds`. **Measured** (`measure-conflict.yml` run `50517085340` on `63dc82d`, 400 simulated days, gateway off, probe 30, both seeds success): seed 7 — **2 schisms** (`peopleSplits` 3, `peopleSchisms` 2, `peopleMaxGrounds` 1, `peopleEnded` 2, `peoplesTotal` 4, `openPeoplesNow` 2): day 309 `p444914:7-4` parted from `p441990:7-0` (`cause: wrong`, led by `7-4`, 7 moved / 0 stayed, from = to (-1630, 1152)) 18 min after the first accord was broken by `7-16` (1 605 kcal) and `p441990:7-0` ended the same tick (2 926 min); day 312 `p448792:7-16` parted from `p0:band` (`cause: wrong`, led by `7-16`, 11 moved / 0 stayed, from = to (-1648, 1134)) after the second accord was broken by `7-11` (1 492 kcal, 296 min) and `p0:band` ended the same tick (448 792 min); a take after the first parting (day 309, `7-5`, 1 274 kcal) opened `pc:p0:band>p444914:7-4:444916` on the new people; both people-conflicts closed `ended`; the grievance and its resolution are unchanged from sessions 166/168 (day 310, 4 980 min, 393 / 134, 200 668 / 614 175 kcal, 18 involved); 2 accords, both broken (`accordKept` 0); at day 400 alive 21, reload / digest mismatches 0 / 0, `sameAfterReload: true`, 1 117 CPU s (849 in session 168, declared); seed 1234 one people, no split, no grievance, no accord, 23 alive, mismatches 0 / 0, `sameAfterReload: true`, 460 CPU s. **Tests**: 4 new (`packages/world/test/people.test.ts` 1, `apps/server/test/conflict.test.ts` 3) plus schism assertions in the `apps/web/test/chronicle.test.ts` people-parting test. CI `50517063641` on `63dc82d` green in all eight jobs. Cap audit: no hit in the unit diff; sandbox audit: no hit, the idle measurement run made two schisms with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised. **Honest limits:** 400 days, gateway off (model path and the second-ground branch are unit-tested only); `peopleConflictSpanning` 0; seed 1234 stays one people; two nations, one war with a declared cause, diplomacy and treaties remain open for S6. Evidence: `MEASURE.md` §"Session 169", `project_vision.md` D84.
- Deployed (2026-12-19, session 168 — **CI first: run `50498494387` on the code `6fe84be`, all eight jobs green (the first run `50497739413` on `6290ac8` was red on shards 1 and 2 and fixed in `6fe84be`); then `scripts/deploy.sh`**): the accord between two peoples is runtime, so the world that runs it moved with it. Both images pulled at `6fe84be1d65b` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `ok: true, stalled: false`, and the running container read back at `6fe84be1d65b`. The world came back from its shutdown save **not reset** — tick **15 948.1**, chronicle **1 972** events — and, left alone with nobody acting, advanced tick **15 956.7 → 15 959.15** in twelve seconds with the digest moving (`3d6c88d255ab9556` → `b118f1ddbf7bfbbb`), `stall.stalled: false`, `unmovedSeconds: 0` to `0.1`, weather `clear` at **10.5 → 10.6 °C** with **0** mm precipitation, and the chronicle **1 972 → 1 973** events; the last snapshot pushed `2 354 904 B` with `lastError: null` (`history: 3`). No schema change, no migration, no reset (`accords` heals empty in the loader). This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Added (2026-12-19, session 168 — **issue #27: two peoples may lay their wrongs down in an accord**: a `PeopleConflict` records what two peoples took from each other and a place-level grievance sends each side to the shared ground while it lasts, and nothing in the world could stop the sending while both sides had already lost. `packages/world/src/accord.ts` (new) adds the **`Accord`** record between two peoples (`id = ac:<a>><b>:<round(since)>` in canonical pair order — either orientation finds it, the two spokesbodies swap with the order — `since`, `until`, `term: 'ground'`, `wrongs`, `by` / `with`, `resolved: { kind, at, by, kcal } | null`), **opened outside the tick** by `Deliberator.maybeAccord` on `ACCORD.CADENCE_MINUTES` 720: the model is asked over only what the world measured (`accordQuestion`, JSON, `ACCORD.ANSWER_TOKENS` 160, answer parsed with its reason clipped at 200 chars), or with the gateway off the reflex answers `accordDue` — the wrongs stood at least `ACCORD.MIN_MINUTES` 2 880 (2 days) and each side lost at least `ACCORD.MIN_LOSS_KCAL` 20 000 to the other. **While it stands** the place-level grievance between the two peoples sends nobody to work the overlap (`stepConflict`; the errand resumes when it closes); **the next take between the two peoples breaks it** (`takePress`, the take still counted as a wrong); **a fortnight without one keeps it** (`ACCORD.LIFE_MINUTES` 20 160); **a people gone ends it** (`stepAccords`); a broken accord may be asked again after `ACCORD.RETRY_MINUTES` 10 080. State (`SimState.accords`), loader (a snapshot written before it heals to empty, never invented), digest, four `accord` chronicle phases (`made`, `kept`, `broken`, `ended`) rendered in en/it, and the conflict measurement carry it. **No word for a nation, a war or a treaty exists in the engine.** **Measured** (`measure-conflict.yml` run `50499534723` on `6fe84be`, 400 simulated days, gateway off, probe 30, both seeds success): seed 7 made **3 accords** on `pc:p0:band>p441990:7-0:442012`, all by the reflex — day 309 (`7-8` ↔ `7-2`, 281 takes / 451 600 kcal to that point, broken after 18 min by `7-16`, 1 605 kcal), day 316 (`7-8` ↔ `7-14`, 527 takes / 814 843 kcal, broken after 20 min by `7-11`, 1 786 kcal), day 323 (`7-16` ↔ `7-4`, **kept** day 337 after 20 160 min = 14 days) — `accordsTotal` 3, `accordsOpen` 0, `accordKept` 1, `accordBroken` 2, `accordEnded` 0, `accordMaxDuration` 20 160; the grievance resolution is unchanged from session 166 (day 310, 4 980 min, 393 / 134, 200 668 / 614 175 kcal, 18 involved), reload / digest mismatches 0 / 0, `sameAfterReload: true`, 849 CPU s; seed 1234 one people, no accord (`accordsTotal` 0), 23 alive, mismatches 0 / 0, `sameAfterReload: true`, 329 CPU s. **Tests**: 17 new (`packages/world/test/accord.test.ts` 10, `apps/server/test/conflict.test.ts` 6 around the accord, `apps/web/test/chronicle.test.ts` 1) plus the t=0 ontology naming `accords` empty; the first CI run caught two defects, fixed in `6fe84be`: the broken accord stored the raw kcal while the event carried `Math.round(kcal)`, and `isPersonKey` did not list the record's `with`/`taker` body fields, so the facts panel printed raw ids. CI `50498494387` on `6fe84be` green in all eight jobs. Cap audit: one hit, `because.trim().slice(0, 200)` answer bound (plus `ANSWER_TOKENS` as documented LLM budget), no state cap; sandbox audit: only `quest` inside `question(s)`, no objective or state machine ending the world, the idle measurement run made three accords with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised. **Honest limits:** 400 days, gateway off (the model path and the `ended` close are unit-tested only); seed 7 holds one people-conflict, so all three accords are over the same wrongs and the kept one closed on the full fortnight; seed 1234 stays one people; two nations, one war with a declared cause, one schism, diplomacy and treaties remain open for S6. Evidence: `MEASURE.md` §"Session 168", `project_vision.md` D83.
- Deployed (2026-12-19, session 167 — **the interrupted session 166 closed: CI first, run `50489908597` on the documentation `2479da9`, all eight jobs green (the code commit `2c00fbe` was green in `50448452758`); then `scripts/deploy.sh`**): the record of wrongs between two peoples is runtime, so the world that runs it moved with it. Both images pulled at `2479da9d87c4` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `ok: true, stalled: false`, and the running container read back at `2479da9d87c4`. The world came back from its shutdown save **not reset** — tick **14 857.95**, chronicle **1 777** events, digest `f8f03c937ae3e575` — and, left alone with nobody acting, advanced tick **14 868.7 → 14 870.7** in ten seconds with the digest moving (`d7c70b748ad5abf6` → …), `stall.stalled: false`, `unmovedSeconds: 0`, weather `clear` at **17.1 °C** with **0** mm precipitation; the first scheduled snapshot pushed `2 153 104 B` with `lastError: null` (`history: 3`). No schema change, no migration, no reset (`peopleConflicts` heals empty in the loader). This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Added (2026-12-19, session 166 — **issue #27: the wrongs between two peoples outlive any one grievance**: a `Conflict` is tied to one overlap between places and ends with it, while a `People` (session 165) outlives the places it holds, so `packages/world/src/people-conflict.ts` adds the **`PeopleConflict`** record — one open record per unordered pair of peoples, opened by the first measured take between two distinct peoples, widened by every later grievance between the same two peoples (grievances and places accumulated once each), charged to the side that made the take (`pressesA/B`, `lossA/B` from the calories actually lost), keeping the last take's minute and the bodies involved, and closed `quiet` after `PRESS.PEOPLE_QUIET_MINUTES` 525 600 (a year) or `ended` when one of the two peoples is no more. No name, no nation, no war, no treaty in the engine. State, loader (a snapshot written before the record heals to empty, never invented), digest, two `people-conflict` chronicle events (`open` / `spread` / `closed`) rendered in en/it and the conflict measurement carry it. **Measured** (`measure-conflict.yml` run `50480410720` on `2c00fbe`, 400 simulated days, gateway off, probe 30, both seeds success): seed 7 opened `pc:p0:band>p441990:7-0:442012` on day 307 (1 550 kcal, 1 grievance, 2 places) after the peoples split; the day-307 grievance resolved `exhausted` day 310 (4 980 min, 393 / 134 takes, 200 668 / 614 175 kcal, 18 involved) and the record was **still open at day 400** with the same totals — it outlived the grievance; seed 1234 one people, no record; reload / digest mismatches 0 / 0, `sameAfterReload: true` on both seeds; the trajectory is identical in counts and losses to session 165's run (the record is state and feeds no decision); CPU s 1 338 / 366 against 1 057 / 264 — the difference is declared, not isolated. **Tests**: 18 new (`packages/world/test/people-conflict.test.ts` 9, `apps/server/test/conflict.test.ts` 8, `apps/web/test/chronicle.test.ts` 1) and the t=0 ontology test names `peopleConflicts` empty. CI `50448452758` on `2c00fbe` green in all eight jobs (the run on `91a2150` was cancelled by the concurrency group when `2c00fbe` was pushed). Cap audit: no hit in the unit diff; sandbox audit: no hit, the idle measurement run produced a split, a grievance and its resolution with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised. **Honest limits:** 400 days, gateway off; one grievance between two peoples, so spanning a second grievance and both closing paths (`quiet`, `ended`) are unit-tested only; seed 1234 holds no record; two nations, one war with a declared cause, diplomacy and treaties remain open for S6. Evidence: `MEASURE.md` §"Session 166", `project_vision.md` D82.
- Deployed (2026-12-19, session 165 — **CI first: run `50433831179` on `40c3c92` (code) and run `50434616630` on the documentation `42f23f9`, all eight jobs green in both; then `scripts/deploy.sh`**): the people record is runtime, so the world that runs it moved with it. Both images pulled at `42f23f9bb462` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `ok: true`, `stalled: false`, and the running container read back at `42f23f9bb462`. The world came back from its shutdown save **not reset** — tick **7 770.2**, chronicle **913** events, digest `f405b610b51c7006` — and, left alone with nobody acting, advanced tick **7 770.2 → 7 773.65 → 7 776.05** and the chronicle **913 → 914 → 915** in about a minute (12 s apart: digest `5637580c524861ff` → `863c8c49d26c6af2`), `stall.stalled: false`, `unmovedSeconds: 0.1`; the first scheduled snapshot pushed `1 056 136 B` with `lastError: null` (`history: 3`). A snapshot written before peoples heals in the loader (the band is born into one people at load), so the deploy needed no migration and no reset. This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Added (2026-12-19, session 165 — **a people, a group of living bodies that outlives the place it holds**: a `Camp` is a place with a lifetime and a `Settlement` is that place measured on the ground, so neither endures across a move or a parting — the bodies do): `packages/world/src/people.ts` (new) adds the **`People`** record (`id = p<round(since)>:<by|band>`, `since`, `until`, `origin` `born`/`split`, `fromId`, `by`, `fromCampId`, `toCampId`, `cause` `born`/`hunger`) — **no name, no nation, no culture, no territory, no law in the engine**. Every body carries `Body.peopleId` (inherited from the mother in `makeChild`, copied with the carrier in `carry`); the band is born in one people (`foundedPeople`, every living body joins at t=0); a place that splits on hunger founds a new people off its leader's (`splitPeople` in `takePlace`, the goers join it, the stayers keep the old one); a whole move keeps its people; a people closes only when **no living holder** stands in it (`stepPeoples`, `people` `phase:'ended'` chronicle event with `lastedMinutes`). The people of a place is derived from the living bodies that stand on it (`peopleOfCamp`, majority, ties to the older people then the smaller id, never stored on the place). A grievance records the peoples its two places were held by (`Conflict.peopleA/B`, default `null` on legacy records) and the chronicle adds "two groups stood on the two sides" when they differ. The word a people is called is a **lexicon word** the band invents (`peopleSignature`, `peopleNamingPrompt` describing only what the world measures, `Deliberator.maybeNamePeople`, `NAMING.PEOPLE_CADENCE_MINUTES` 90, model answer or `reflexName`, copied to the holders within earshot with `copyWord`, never for a people nobody living stands in), read with the one `wordHeldBy` rule a place's name uses; chronicle and i18n render `people` split/ended and `word` scope `people` in en/it. Snapshot, loader and digest carry `peoples` (a snapshot written before peoples heals to one band at load). **Measured** (`measure-conflict.yml` run `50431620626` on `d8710e8`, **400 simulated days**, gateway off, both seeds success): seed 7 — **1 people split** on day 307 (`p441990:7-0` from `p0:band`, cause `hunger`, by `7-0`, **7 moved / 11 stayed**, from (-1648, 1134) to (-1630, 1152)); the day-307 grievance `g:k-1648:1134:342658>k-1630:1152:441990:442012` carried **`peopleA` `p0:band` / `peopleB` `p441990:7-0`** (179 tiles, `7-11` took 1 550 kcal), resolved `exhausted` day 310 after **4 980 min**, presses 393 / 134, loss 200 668 / 614 175 kcal, 18 involved, **`peopleWars` 1**; at day 400 alive 21, claims 15, conflicts 1 (all resolved), `peopleSplits` 1, `peopleEnded` 0, `peoplesTotal` 2, **`openPeoplesNow` 2**, mismatches **0 / 0**, `sameAfterReload: true`, 1 057 CPU s; seed 1234 — no split, one people open, 0 grievances, claims 2, 23 alive, mismatches **0 / 0**, `sameAfterReload: true`, 264 CPU s. Up to the first grievance's `since` (442 012.05) the run is identical to session 164's baseline (same day-307 grievance, 179 tiles, 1 550 kcal); it diverges after the split because the people-naming question shares the `WILL.MAX_IN_FLIGHT` 2 gate and people words enter lexicons, so this run resolves the same grievance differently (4 980 min, 393 / 134, 200 668 / 614 175 kcal against 5 940 min, 381 / 203, 306 982 / 587 188). **Tests**: 19 new (`packages/world/test/people.test.ts` 10, `apps/server/test/people.test.ts` 8, `apps/web/test/chronicle.test.ts` 1) plus conflict coverage for `Conflict.peopleA/B` and the t=0 ontology naming `peoples`. CI `50433831179` on `40c3c92` green in all eight jobs (earlier red runs `50431595577` and `50432697398` fixed in `e8b749b` and `40c3c92`). Cap audit: three hits in the unit diff, all LLM-context/prompt slices, no state cap; sandbox audit: only `quest` inside `question(s)`, no state machine ends the world, idle measurement run produced a people split and a grievance with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised. **Honest limits:** 400 days, gateway off (the model path of people naming is unit-tested only); seed 1234 never splits inside 400 days; `peopleEnded` stays 0; the parting cause is `hunger` only; two nations, a war with a declared cause beyond one grievance between two peoples, diplomacy and treaties remain open for S6. Evidence: `MEASURE.md` §"Session 165", `project_vision.md` D81.
- Deployed (2026-12-18, session 164 — **CI first: run `50406868028` on `c7889f2` (code) and run `50409083227` on the documentation `c01e04a`, all eight jobs green in both; then `scripts/deploy.sh`**): the rest rule is runtime, so the world that runs it moved with it. Both images pulled at `c01e04a907e8` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` answered `ok: true`, `stalled: false`, and the running container read back at `c01e04a907e8`. The world came back from its shutdown save **not reset** — tick **5 129.95**, chronicle **541** events, digest `69f18d2aabd8cbf4` — and, left alone with nobody acting, advanced tick **5 129.95 → 5 133.85** and the chronicle **541 → 543** events (two readings 12 s apart moved 5 131.45 → 5 133.85, digest `97e3500bd95d4af4` → `d8d19fda36f9cc42`), `stall.stalled: false`, `unmovedSeconds: 0.1`, weather `rain` at **11.1 °C** with **8.43** mm precipitation; the first scheduled snapshot pushed `661 879 B` with `lastError: null` (`snapshots: 3`). No schema change, no migration, no reset. This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Fixed (2026-12-18, session 164 — **a spent overlap is no longer reopened: 57 of the 67 grievances on seed 7 were the same 179-tile lens reopened after `exhausted`**): a grievance that ended `exhausted` records that its overlap was picked out, and the next take opened a fresh grievance whose first regard closed it `exhausted` again (~60 min later, days 307–316). `restingConflictBetween` (`packages/world/src/conflict.ts`) reads the pair's latest `exhausted` ending from the conflict records already in state (unordered pair, list order independent; only `exhausted` rests — `quiet` and `yielded` leave the pair free), and `takePress` (`apps/server/src/sim.ts`) opens no new grievance between the same two places until `PRESS.REST_MINUTES` = `FLORA.REGROWTH_DAYS × WORLD.MINUTES_PER_DAY` = **8 640** (6 days, the flora's own regrowth time) has passed; a take during the rest still wrongs the bodies close enough to see it (`wrongedNear`). No new state field, no new record, no new engine word; snapshot, digest and loader unchanged (`FLORA` moved above `PRESS` in `packages/world/src/params.ts` so the parameter is the flora's own regrowth time; documented in `docs/configuration.md`). **Measured** (`measure-conflict.yml` run `50406895293` on `c7889f2`, **360 simulated days**, gateway off, both seeds success, compared with session 163's artifact `50329892887` cut at day 360): seed 7 — **8 grievances** (1 `exhausted`, 7 `yielded`, every one with a measured loss, lossA 3 288 686 / lossB 1 953 214 kcal, `maxInvolved` 18, `maxOpen` 1, 0 open at the end, mismatches 0 / 0, `sameAfterReload: true`, 673 CPU s) against the baseline's **64 through day 360** (56 `exhausted`, 8 `yielded`, **57 on the same unordered pair** within days 307–316); the first grievance is identical (day 307, 179 tiles, 1 550 kcal, resolved `exhausted` day 311 after 5 940 min, presses 381 / 203, loss 306 982 / 587 188 kcal, 18 involved), the exhausted pair is never reopened, and the next occasion is day 334 on a different pair (191 tiles, 3 104 kcal); seed 1234 — 0 grievances, 22 alive, mismatches 0 / 0, `sameAfterReload: true`, 192 CPU s (its baseline had no `exhausted` conflict before day 420, so the path is unchanged through day 360). **Tests**: five new (`packages/world/test/conflict.test.ts`: rest within the window and free at the boundary, only `exhausted` rests and another pair is unaffected, latest ending in any order/orientation, parameter ties to the flora's regrowth time; `apps/server/test/conflict.test.ts`: a take during the rest really happens (pick mark rises) with no new grievance, and after the rest a take opens a new conflict with its own id). CI `50406868028` on `c7889f2` green in all eight jobs. Cap audit: no hit in the unit diff; sandbox audit: only the word `ending` as the end of a grievance in comments/tests (not an ending of the world), idle measurement produced 8 grievances and 8 resolutions with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised. **Honest limits:** the measurement ran 360 days (the recorded bug window, days 307–316) rather than 600; seed 7 after day 360 and seed 1234 after day 420 are not re-measured, so 600-day totals are not claimed identical; after the rest passes a still-spent overlap can produce one fresh `exhausted` record per rest window per pair (≤ 1 per 6 days), by design. Evidence: `MEASURE.md` §"Session 164", `project_vision.md` D80.
- Deployed (2026-12-18, session 163 — **CI first: run `50329870521` on `f863354` (code) and run `50363318951` on `c7eda2f` (documentation), all eight jobs green in both; then `scripts/deploy.sh`**): the shared-ground and tile-by-tile claim rules are runtime, so the world that runs them moved with them. Both images pulled at `c7eda2f5c2a7` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` ok (`ok: true`, `stalled: false`) and the running container read back at `c7eda2f5c2a7`. The world the host held at the restart was a much younger state than session 162 left — tick **1 885.7**, chronicle **9** events, digest `d39b6c9340252add` — and the local snapshot written fifteen minutes before the restart already stood at tick **1 694**, so the host's state change predates this deploy; the deploy carries no reset and restored what the host had. Left alone with nobody acting, it advanced tick **1 885.7 → 1 894.9** and the chronicle **9 → 11** events in about ten seconds, digest moving, weather `rain` at **15.7 °C**, `stall.stalled: false`, `unmovedSeconds: 0.2`, and its first scheduled snapshot `210 170 B gz` with `lastError: null` (no schema change, no migration needed). This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Fixed (2026-12-18, session 163 — **the `tiles: 0` `quiet` grievances of session 162 were not a sampling miss: a take was attributed to another place even when it lay outside the taker's own place's claim, and places further apart than 2 × `CLAIM.RADIUS_TILES` (40 tiles) share no ground**): `claimOfOther` (`packages/world/src/body.ts`) now requires the take tile to stand in both the taker's own place claim (`claimCovers(own, x, y)`) and another place's claim (`claimAtPoint`) — a take outside the taker's own place opens nothing between places. `overlapOf` (`packages/world/src/conflict.ts`) counts **every integer tile** in the bounding box of the two discs, dry and walkable only, no sampling stride (`CLAIM.SAMPLE_STEP_TILES` 4 deleted, removed from `docs/configuration.md`): `tiles`, the mean `pickedHere`, the best `workable` point, and a centre that is the measured tile nearest the mean. `scripts/measure-conflict.ts` counts `grievanceZero` beside `quietZero`; the measure workflow's job ceiling moved 80 → 300 minutes (`f863354`) after the old ceiling cancelled seed 7 at day 450. **Measured** (`measure-conflict.yml` run `50329892887` on `f863354`, 600 simulated days, gateway off, both seeds success): seed 1234 — **4 grievances, `grievanceZero` 0, no `quiet`**, overlaps 278 / 753 / 160 / 914 tiles (days 420, 421, 475, 480), 3 `yielded` and 1 open at day 600 (912 tiles, 18 involved), lossA 26 660 576 / lossB 86 048 115 kcal, mismatches **0 / 0**, `sameAfterReload: true`, CPU 432 s; seed 7 — **67 grievances, `grievanceZero` 0, `quiet` 0** (56 `exhausted`, 11 `yielded`), 12 directed pairs, first day 307 on 179 tiles (`7-11`, 1 550 kcal), longest 14 014 min, 0 open at end, lossA 3 563 107 / lossB 4 074 478 kcal, mismatches **0 / 0**, `sameAfterReload: true`, CPU 10 242 s. Seed 1234 ran twice (runs `50313654419` / `50329892887`) with identical counts and losses. **Tests**: four new (`packages/world/test/conflict.test.ts`: brute-force oracle tile count, a thin lens the 4-tile grid missed, `claimOfOther` shared-ground rule; `apps/server/test/conflict.test.ts`: a take outside the taker's place opens nothing), and the exhausted-end test walks every integer tile. **CI**: `50311886510` on `96448bf` green in all eight jobs; `50329870521` on `f863354` green. Cap audit: no hit in the unit diff; sandbox audit: no hit (idle run produced events with nobody acting); secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised. **Honest limits:** on seed 7, 57 of the 67 grievances are the same 179-tile lens reopened after `exhausted` (next unit: a rest or per-pair cooldown on spent ground); seed 1234 keeps one conflict open at day 600; the S6 gate's two nations, one war with a declared cause and one schism remain open. Evidence: `MEASURE.md` §"Session 163", `project_vision.md` D79.
- Deployed (2026-12-18, session 162 — **CI first: run `50244940071` on `9dc8247` (code) and run `50256558500` on the documentation `ade3da2`, all eight jobs green in both; then `scripts/deploy.sh`**): the claim-and-grievance mechanism is runtime, so the world that runs it moved with it. Both images pulled at `ade3da2d629e` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` ok (`ok: true`, `stalled: false`) and the running container read back at `ade3da2d629e`. The world came back from its shutdown save **not reset** — tick **396 188.10**, chronicle **46 048** events, digest `ebe240e41809077d` — and, left alone with nobody acting, advanced tick **396 188.10 → 396 210.35** and the chronicle **46 048 → 46 055**, digest `bb5a6c0fa0ebbb0b`, `stall.stalled: false`, `unmovedSeconds: 0.1`. Claims, conflicts and the child's `campId` heal in the loader/normalizers, so the deploy needed no migration and no reset. This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Added (2026-12-18, session 162 — **issue #12, the second clause of the S6 gate: a claim on the ground and a grievance with a measured cause, never a war written in code**): `packages/world/src/claim.ts` (new) lays a **`Claim`** for the ground a held place answers for (`CLAIM.RADIUS_TILES` 20 = `CAMP.GROUND_RADIUS_TILES`), closed when the place closes, in the snapshot and in the digest — no border, no owner people, no law. A take now carries the taker's place (`PickMark.camp`, `takeFrom(x, y, tick, campId)`); a forage that gains kcal on a tile in another place's open claim emits a `press` body event, and the server (`takePress`, `stepConflict` in `apps/server/src/sim.ts`) opens or feeds a **`Conflict`** (`packages/world/src/conflict.ts`): pressed place `a`, taker `b`, both claim ids, the overlap measured on the ground (`overlapOf`: the two discs sampled at `CLAIM.SAMPLE_STEP_TILES` 4, dry walkable tiles only, `pickedHere` and `workable`), takes each way, kcal lost each side, the bodies involved, and how it ended — one of three reasons the world reads: `quiet` (overlap gone or no take for `PRESS.QUIET_MINUTES` 10 080), `exhausted` (overlap picked past `PRESS.SPENT_PICKED` 0.55), `yielded` (one of the two places closed). While it lasts, each grievance is regarded every `PRESS.REGARD_MINUTES` 60 and each side is sent every `PRESS.SEND_EVERY_MINUTES` 120 one ordinary `forage` errand to the best workable point of the overlap (`PRESS.ERRAND_MINUTES` 180, `because: 'claim:press'`, adult, no intent, energy above `PRESS.MIN_ENERGY` 0.45) — never a command to hurt; wronged bodies of the pressed place within `PRESS.WITNESS_TILES` 8 of the take have their own bond moved by `wronged` (`PRESS.WRONG_RESENTMENT` = half `BODY.BOND_BLOCK_RESENTMENT`, `PRESS.WRONG_TRUST` 0.05). **No engine word names a war, a treaty or an enemy**, and no body is moved or hurt by the mechanism. Two chronicle events `conflict` `phase:'grievance'` and `phase:'resolved'` with the cause and the measured loss, rendered in en/it (`apps/web/src/i18n.ts`, `apps/web/src/ui/chronicle.ts`). **Measured** (`measure-conflict.yml` run `50246144199` on `9dc8247`, 600 simulated days, gateway off, both seeds success): seed 1234 — **10 grievances, all resolved** (quiet 3, exhausted 1, yielded 6), every one with a measured loss (lossA 4 115 831 kcal, lossB 15 336 320 kcal), first grievance day 420 (17 tiles, `ya-7`, 621 kcal), longest 79 242 min, reload/digest mismatches **0 / 0**, `sameAfterReload: true`, CPU 1 561 s; seed 7 — **117 grievances (116 resolved: quiet 27, exhausted 69, yielded 20)**, lossA 11 531 220 / lossB 12 392 116 kcal, **3 open at once**, first grievance day 307 (13 tiles, `7-6`, 1 411 kcal), longest 56 450 min, mismatches **0 / 0**, `sameAfterReload: true`, CPU 4 090 s. **Tests**: new `packages/world/test/conflict.test.ts` and `apps/server/test/conflict.test.ts`; CI `50233328825` on `ad10e90` red on the exhausted-end test (fixed `f117e0d`, CI `50234429448` green), `65197ca` CI `50242667659` green, `9dc8247` CI `50244940071` green in all eight jobs. Cap audit: only the measurement script's truncated display `slice`; sandbox audit: only the workflow `permissions:`, the word `question` in a comment and a test description; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised. Honest limits: most `quiet` resolutions are an overlap sampled as zero dry walkable tiles (3 of 3 on seed 1234, 26 of 27 on seed 7); `yielded` is mostly a small place moving whole; no violence and no politics yet, so the rest of the S6 gate (two nations, one war with a declared cause, one schism) remains open. Evidence: `MEASURE.md` §"Session 162", `project_vision.md` D78.
- Fixed (2026-12-18, session 162 — **a carried child holds the carrier's place, so the live world and its reload agree**): the first 600-day conflict run on seed 7 reported a reload mismatch; the probe run stopped on day 371 with `state.bodies[18].homeX/homeY: -1541, 1115 -> -1559, 1133`. `carry()` copied the carrier's anchor to the carried child but not its `campId`; after the carrier was rehomed, the child's anchor moved with the mother while its `campId` named the old place, and the loader (which reads every body's anchor from the camp it names) put it back. `carry()` now copies `body.campId = holder.campId`, with two regression tests (`packages/world/test/camp.test.ts`, `apps/server/test/camp.test.ts`) and a probe mode in `scripts/measure-conflict.ts` that names the differing field; both seeds now reload with `sameAfterReload: true` and mismatches 0.
- Deployed (2026-12-18, session 161 — **CI first: run `50202364903` on `d012491` and run `50207593450` on the documentation `4f9637e`, all eight jobs green in both; then `scripts/deploy.sh`**): the settlement record, the strain hysteresis and the settle-errand fix are runtime, so the world that runs them moved with them. Both images pulled at `4f9637e2cbab` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` ok (`ok: true`, `stalled: false`) and `/api/status` reporting revision `4f9637e2cbab`. The world came back from its shutdown save **not reset** — tick **392 045.85**, chronicle **45 431** events — and left alone with nobody acting advanced tick **392 045.85 → 392 072.80** in about three minutes (weather `rain`, `stall.stalled: false`, `unmovedSeconds: 0`, digest moving, last backup `126.9 MB gz` with `lastError: null`, `history: 3`). Bodies and camps written before the fields existed come back through `normalizeSettlement` / `normalizeBody`, so the deploy needed no migration and no reset. This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Added (2026-12-18, session 161 — **issue #10, the first clause of the S6 gate: a place can become a settlement, not just a camp**): `packages/world/src/settle.ts` (new) records a founded place as a measured `Settlement` — the **site** read on the quantities the world already computes (`fed, workable, fuel, shelter, picked, water, ford, wind`; disc `SETTLE.SITE_RADIUS_TILES` 12 at `SITE_STEP_TILES` 4), the **footprint** of dry walkable tiles inside `SETTLE.FOOTPRINT_RADIUS_TILES` 6 each with its terrain elevation level, who took it and why (`by`, `because` in `born / whole / hunger / spent / small`), and **no `name`, no `type`, no `cost`** — a name is a word the holders say (`settlementNamingPrompt`, `NAMING.SETTLEMENT_CADENCE_MINUTES` 90, `QUESTION_PEOPLE` 12 as a context budget; `placeWord` reads the lexicon, and the drawer shows coordinates until a word exists). `takePlace` calls `settleAt` on the minute the ground is taken and emits one `camp` event `phase:'taken'` with `by, x, y, tick, because, split, moved, stayed, fromId, settlementId, site, footprint`; the map draws the footprint tiles at their own levels on the 2D overlay (no runtime 3D); the drawer lists place, word, reason and extent; the chronicle renders `taken`, `set-out`, `left`. **Two defects found by measuring and fixed in the unit**: a strain was cleared by the first calm look (failing spells 5.93 h / 8.93 h never reached the 12 h of `CAMP.PATIENCE_MINUTES`, while bridged spells ran 22–29 h) — `Camp.calmSince` and `CAMP.EASE_MINUTES` (1 440, one day) keep an episode open across a short calm, and the camp reads the body layer's own `BODY.HUNGER_BELOW`; and a walker that arrived kept its `settle` intent and re-founded its ground every two minutes, two walkers of one place aiming at two grounds ping-ponging the band for three days — **2 591 foundings from one split** on seed 7 (run `50198910594`). Arrival and `takePlace` now spend the errand (`endSettleErrand`), the founding keeps its start while the target is unchanged so `FOUNDING_LIMIT_MINUTES` can run out, and the expiry gives the errand up. **Measured** (`measure-settle.yml` run `50203732843` on `d012491`, 400 simulated days, gateway off, both seeds success): seed 7 — **23 foundings** (2 splits, 21 whole moves), settlements 24, **two places open for 33 502 min** (split day 307: `7-0` because `hunger`, 7 moved / 11 stayed, footprint 88 tiles at levels 22–23; second split day 374), **three open at once at the end**, all named, terrain / reload / digest mismatches **0**, `sameAfterReload: true`, CPU 942 s; seed 1234 — 1 founding (whole move day 284, footprint 113 tiles at level 21, named `Ni Ga`), settlements 2, one open at 400 days, mismatches 0, `sameAfterReload: true`, CPU 459 s (the errand fix released the walker that used to loop back to its own ground, so this seed does not split inside 400 days — recorded, not hidden). **Tests**: new `settle.test.ts` and camp/naming/sim coverage asserting site, footprint levels, the `taken` event fields, place word, reload healing and the strain/errand semantics. **CI**: baseline `50175738637` on `f0bd408` green; final `50202364903` on `d012491` green in all eight jobs. Cap audit: only LLM-context slices and a disc-test `limit = radius * radius`; sandbox audit: no new occurrence (the diff's only `quest` hits are the word `question`), the world's `taken` event and the idle measurement run produce events with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: footprint drawn from the record's own tile levels on the 2D overlay, no runtime 3D; scale and art gates not exercised (no sprite/palette changed). Honest limits: a small band of 4–10 holders moves whole every 1–2 days on a strained ground on seed 7 (`small`: too small to leave stayers) — bounded churn the next unit should read; two nations, one war with a declared cause and one schism remain open in the S6 gate. Evidence: `MEASURE.md` §"Session 161", `project_vision.md` D77.
- Measured (2026-12-17, session 160 — **issue #17, the growth question of the real-world programme's unit 5**): **the nursing body's own cycle (`amenorrhoeaOver`) lifts the band's population curve above its own calendar control on all three seeds, with no fertility or birth-rate parameter added or moved.** `.github/workflows/measure-demography-matrix.yml` (commits `a18681f`, `3664e35`) dispatches the 2×2×2×2 matrix — `mind` (ask|quiet) × `store` (keep|control) × `skill` (keep|control) × `cycle` (body|fixed) — as 8 arms × seeds 1234 / 7 / 20260101 = 24 parallel jobs per cycle, one artifact per arm and seed, clean-checkout check, gateway off, 1 000 simulated days, no source file of the world changed and **no fertility or birth-rate parameter added or moved**. **Runs**: body-cycle matrix `50153445673`, fixed-cycle control `50159810782` (24 jobs each, success); 2 000-day confirmation (`measure-demography.yml`, full arm ask-keep-keep) `50165978890` (body) and `50165992769` (fixed), both success. **The 1 000-day matrix**: the nursing body's own cycle (`amenorrhoeaOver`, session 129 — the amenorrhoea ends when a mother's own reserve recovers, `AMENORRHOEA_MIN_DAYS` 365 and `AMENORRHOEA_RESERVE` 0.55, against the calendar control `--old-cycle`) is above its control in **18 of 24** paired arms, equal in 4 and below in 2 (the two quiet-control arms on seed 1234, where the extra infants met hypothermia: 6 and 5 deaths against 2 and 2); on seeds 7 and 20260101 it is never below; full-arm endpoints 25 / 24 / 24 against 23 / 22 / 21 (born 7 / 6 / 6 against 5 / 4 / 3, died 0 in both). Main effects at day 1 000: seed 1234 mind +3.00, store +3.50, skill +0.50, cycle +1.25; seeds 7 and 20260101 mind = store = skill = 0.00, cycle +0.75 / +3.00 — across the 48 runs only **15 deaths** occurred, every one hypothermia, all on seed 1234 quiet arms with the store destroyed: the store and the mind are survival mechanisms where there is a hazard, not growth mechanisms where there is none. **The 2 000-day confirmation**: the body's cycle is at or above its control at every sampled day 1 000–1 900 on every seed (one tie, seed 7 at day 1 600), held **34 / 32 / 26** against **29 / 27 / 23**, born **16 / 14 / 8** against **11 / 9 / 5**, died 0 in both; the band rises from 18 (**+89 % / +78 % / +44 %** against +61 % / +50 % / +28 %) — a growth curve, not a constant. **Deaths by cause** (`deathEvent` writes `cause` and `ageYears`, the chronicle renders them) were already attributed. **Tests/CI**: no source or test changed; run `50159793973` on `3664e35` green in all eight jobs, baseline `50151470452` on `43dcf65` green; determinism confirmed (1 000-day and 2 000-day logs agree on every shared sampled row); secrecy scan tree + `--history` clean; cap and sandbox audits clean (the diff is the workflow); 2D-isometric, scale and art gates not exercised (no pixel touched). No deploy (D66): measurement workflow and docs only. Issue #17 is closed with this unit; #16's saturation question remains the recorded open question of S5.
- Added (2026-12-17, session 159 — **issue #16, the S5 clause that was argued but not measured: two individuals with the same architecture and different histories diverge**): **session 158 gave each body a `PolicyDelta` over the one shared network; it did not measure how far apart two bodies' decisions are.** `totalVariation(p, q)` (TVD = ½ Σ |p_i − q_i| ∈ [0, 1], pure and length-checked, `packages/policy/src/net.ts`, exported from `@ais/policy`) and `scripts/measure-divergence.ts` with its hand-dispatched workflow `measure-divergence.yml` (one runner per seed, clean-checkout check, log kept as an artifact): `createRuntime` + `stepRuntime` as the server steps the world, gateway off, 30 simulated days, 4-minute steps, seeds 1234 / 7 / 20260101, 2000 bootstrap resamples. Every living body with a personal delta is asked **the same situation vector** through `forward(effectiveWeights(policy, delta), probe, POLICY.EXPLORE)` at two probes — the band's mean latest situation and one fixed neutral vector (`water 0.5, energy 0.5`, rest 0) — and every unordered pair records both distributions, both TVDs, age gap, camp, reserve gap and mean-gain gap; the summary gives mean / median / min / max and a **95 % percentile bootstrap interval of the mean pair TVD** over bodies (deterministic mulberry32), with the shared control (`totalVariation(shared, shared) = 0`) and a verdict that says `divergence demonstrated` only when an interval excludes zero. **Measured** (run `50149990448` on `c3175b1`): 18 living bodies per seed, **18/18** with a personal step, **18 distinct delta hashes**, **153 pairs**, **153 pairs that differ**; at the neutral probe mean pair TVD **0.016102 / 0.018680 / 0.029629** (median 0.0109 / 0.0154 / 0.0186, max 0.0588 / 0.0597 / 0.1479), 95 % CI **[0.010132, 0.021175] / [0.013458, 0.022953] / [0.014514, 0.041183]** — excludes zero on every seed: **divergence demonstrated**. At the band's own mean situation the mean TVD is **0.000014 / 0.000003 / 0.000033** (CI excludes zero but two orders of magnitude smaller) because the shared network puts 0.924 of its distribution on `forage` there and the softmax is saturated — recorded as the finding and as what would make the divergence larger at the band's own situation (a less saturated shared policy, deeper histories), not as a missing feature. **Tests**: 5 new — `packages/policy/test/net.test.ts` (2: metric properties and the two-delta probe against a zero-delta control) and `packages/world/test/divergence.test.ts` (3: zero deltas identical, different histories diverge with the shared hash unchanged, opposite outcomes on the same action diverge). **CI**: baseline run `50089269913` on `40b33d8` green; run `50145935324` on `49c212c` red on shard 4 (the test called `forward` with a delta where it meant `effectiveWeights(base, delta)`) and measurement `50146140941` failed (the script imported `POLICY` from the wrong package) — both fixed in `a6bf29e`, CI run `50147859403` green in all eight jobs; run **`50149937532`** on `c3175b1` green in all eight jobs with both probes reported at six decimals. Cap audit: no cap added — the script holds the living bodies and reads the policy's own bounded pool, `totalVariation` is a distance not a bound. Sandbox audit: no new occurrence — a distance between two bodies' survival decisions assigns the player nothing. Secrecy scan clean. 2D-isometric, scale and art gates not exercised (no pixel changed). No deploy (D66): pure helper, measurement script, tests and docs; #16 is closed with this unit.
- Deployed (2026-12-17, session 158 — **CI first: run `50083168879` on `913c2cf` (code) and run `50086439566` on `922fe69` (documentation), eight jobs green in both; then `scripts/deploy.sh`**): the per-body checkpoint is runtime, so the world that runs it moved with it. Both images pulled at `922fe6918471` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` ok (`ok: true`, `stalled: false`) and `/api/status` reporting revision `922fe6918471`. The world came back from its shutdown save **not reset** — tick **384 398.1**, chronicle **44 449** events — and, left alone with nobody acting, advanced tick **384 398.1 → 384 425.0** and the chronicle **44 449 → 44 453**, `stall.stalled: false`, `unmovedSeconds: 0.2`, weather reporting `rain` at **13.9 °C** with **4.91** mm precipitation. Bodies written before the field existed come back with a zero delta (`normalizeBodyPolicy`), and the `policy_steps` migration adds its columns to the existing database in place, so the deploy needed no reset. This documentation commit changes no runtime file; no rebuild or restart is needed for it.
- Added (2026-12-17, session 158 — **issue #15, the S5 clause the milestone still listed as open: a checkpoint per body, on the one shared network**): **one world record could not say whose weights were rolled back.** `PolicyRecord` held the shared weights, one baseline and one hash, and the body layer's step trained it for the whole band; the headcount's record is the record of every body it trained. The unit gives each body a **`PolicyDelta`** over the unchanged shared base (`packages/policy/src/net.ts`, `packages/world/src/policy.ts`): `{ w1, b1, w2, b2, baseline, steps, hash, at, rollbacks }` starts at zero, a body decides with `effectiveWeights(base, delta)` (a zero delta decides exactly as the shared network), and `trainDelta` writes back only into the delta. A **personal step** (`trainBodyPolicy`) reads only the body's own experiences from the shared pool, waits until the pool holds `POLICY.PERSONAL_MIN_SAMPLES` (**4**) of them, runs at most once per `POLICY.PERSONAL_TRAIN_EVERY_MINUTES` (**60** simulated minutes) on `POLICY.PERSONAL_BATCH` (**8**), labels them with the world's own `labelBatch` and marks what it read `used`. A step refused by the arithmetic (`non-finite`, `out-of-bounds`) leaves the delta at its last good weights; one that passes arithmetic but fails the watchdog (`decisionHealthy` on the effective weights) restores the delta, baseline, step count, timestamp and hash from the checkpoint kept before the step; both increment `delta.rollbacks` and touch neither the shared network nor any other body. Rollbacks are queued on `BodyWorld.policyRollbacks`, drained by the server outside the tick and written into `policy_steps` as rows with **`kind='rollback'`, `body_id`, `reason`, `batch`, `lr` and the hashes before/after** through an in-place migration (`apps/server/src/db.ts`); `policySummary` reports the bodies with a personal step and the total rollbacks; `exportBodyPolicy` / `importBodyPolicy` are a versioned, length- and finiteness-checked strict format that refuses a delta whose hash does not recompute; a body written before the field existed heals to a zero delta (`normalizeBodyPolicy`). **Measured** (`scripts/measure-checkpoint.ts`, workflow `measure-checkpoint.yml`, run `50077275909`, seed 1234, 3 simulated days): **18 of 18** people have a personal step, **1 219** personal steps, **0** rollbacks, delta **5 527 B** mean / **5 904 B** max against **7 974 B** of shared weights, **1.975 µs** overlay per decision (2.353 µs shared, 4.328 µs with delta), **211.4 µs** per personal step, **1.8 s** CPU over 3 days (0.61 s/day); delta and effective-weight hashes consistent, decisions healthy; the reviewed rollback (a NaN gain on `ya-0`) restored the same hash with the shared weights untouched. **Tests**: **17** new — `packages/policy/test/net.test.ts` (6), `packages/world/test/checkpoint.test.ts` (9) and `apps/server/test/checkpoint.test.ts` (2). **CI**: baseline run `50045815469` on `47d0695` green; the unit's first run `50077176727` on `88680ee` was red on shard 1 (the watchdog test corrupted `w1[0]` where ReLU masks NaN, a journal-ordering expectation, and the camp split scenario); runs `50079402688`, `50079968059`, `50080870484` and `50081976136` followed that camp test's own scenario and diagnostics (the scenario's preparation, not the mechanism); run **`50083168879`** on `913c2cf` is green in all eight jobs (typecheck, secrecy, four shards, build, images). Cap audit: no cap added — only copies of fixed-size weight arrays, a diagnostic `slice(-12)` in a test and the documented `PERSONAL_BATCH`. Sandbox audit: no new occurrence (a policy assigns the player nothing). Secrecy scan clean. 2D-isometric, scale and art gates not exercised (no pixel changed). #15 is closed with this unit.
- Deployed (2026-12-17, session 157 — **CI first: run `50041756519` on the fix commit and run `50043463509` on the documentation commit, eight jobs green in both; then `scripts/deploy.sh`**): the skill law is runtime, so the world that runs it moved with it. Both images pulled at `ae115a129067` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried and the unit restarted; `/api/health` ok, `/api/status` reporting revision `ae115a129067`. The world came back from its shutdown save **not reset** — tick **381 843.7**, chronicle **44 134** events — and left alone advanced tick **381 843.7 → 381 855.7** and the chronicle **44 134 → 44 138**, `stall.stalled: false`, `unmovedSeconds: 0`. Bodies written before the field existed came back with `skills: []` (`normalizeBody`), so no migration and no reset were needed.
- Added (2026-12-17, session 157 — **issue #11, second clause: a body that works one task for a season is measurably better at it than the body beside it**): **`Body.skills` was a field nothing read.** It is now a law (`packages/world/src/skill.ts`, new; `SKILL` in `params.ts`): one completed act closes `SKILL.GAIN_PER_ACT` (**0.01**) of the remaining gap to full practice (`level += 0.01 × (1 − level)`, kept in [0,1]); a level not used halves every `SKILL.FORGET_HALF_DAYS` (**30**) days — read at the minute the skill is used from the stored `{task, level, lastAt}`, so no pass has to decay anything and a reload heals malformed rows without inventing a past; and a full level multiplies the plant yield of `forage` by `1 + SKILL.YIELD_GAIN × level` (**0.6**, at most **+60 %**) in `completeAction` and in the meal ranking of `scan`, while `decide` lets a practised gatherer go out with more reserve left (`appetiteBelow + SKILL.PLAN_THRESHOLD_GAIN × level`, **0.2**, capped at `APPETITE_MAX_BELOW`). The task key is the primitive act itself (`'forage'`) — no task catalogue, no name, no culture; skills live in the snapshot and in the digest (body rows only, so the hot-state digest moves), heal in `normalizeBody`, and the inhabitant sheet prints one row per skill (*Practice* / *Pratica*, en/it: the act's own word and `+N %`). **Measured, and "not demonstrated" is an outcome** (`scripts/measure-skill.ts`, new workflow `measure-skill.yml`, run `50041291127`, seeds 1234 / 7 / 20260101, 40 paired tiles each): the same needs, the same tile, the same tick, one novice and one practised body take one meal from that tile — **novice 2 174.27 kcal/h, practised 3 459.15 kcal/h**, paired difference **1 284.89**, 95 % CI **[1 198.29, 1 371.48]**, relative gain **0.591** against the expected 0.6, *demonstrated* on every seed (relative gain 0.600 / 0.600 / 0.582); the metric is one completed act over `BODY.FORAGE_MINUTES` (20 min), the interval is `mean ± 1.96·sd/√n` over pairs, and a CI low ≤ 0 prints *not demonstrated*. The control arm (`--no-skill`, `measure-demography.yml` `skill=keep|control`) sets `SKILL.YIELD_GAIN = 0`, the pre-unit world. CI run `50041756519`: `typecheck`, `secrecy`, the four shards (`skill.test.ts` **10 tests**, 0 failed) and `images` green. Cap audit: no bound added to the world — `level` is clamped in [0,1] because it is a fraction, not a cap on anything. Sandbox audit: no new occurrence — a skill assigns the player nothing. 2D-isometric, scale and art gates not exercised (no pixel changed: a sheet row and a law). #11 is closed with this unit.
- Deployed (2026-12-16, session 156 — **CI first: run `49844049788` on the code tree and run `49846439812` on the documentation, eight jobs green in both; then `scripts/deploy.sh`**): the mechanism this session builds is a runtime one, so the world that runs it moved with it. Both images pulled at `b3bd7a322cab` (`amd64`), the revision label matched `HEAD` before the restart, the compose was carried into the stack directory and the unit restarted; `/api/health` **200**, `/api/status` reporting revision `b3bd7a322cab`, and the world came back from the shutdown save **not reset** — tick **368 672.5**, chronicle **42 469** events, digest `91593f81c0eb72fd`. With nobody acting and no browser open it then advanced tick **368 673.8 → 368 694.45** and the chronicle **42 469 → 42 474** in three minutes, `stall.stalled: false`, `unmovedSeconds: 0`, weather reporting `rain` at **16.1 °C** — the idle world producing its own events, which is the §"It is a sandbox" check and the proof the new image really runs. Bodies that existed before the field did come back with an empty bundle (`normalizeBody`), so the deploy needed no migration and no reset.
- Added (2026-12-16, session 156 — **issue #11, the S6 clause that had no mechanism: a body could not produce more than it ate, because the world destroyed every surplus it made**): **the surplus of a meal was thrown away.** `storeMeal` and the end of a forage turned a meal into glycogen, then into fat at `BODY.FAT_FROM_SURPLUS`, and **destroyed whatever the fat reserve had no room for** — and the reserve stands at its capacity from about the twentieth day on every measured seed (`meanReserve` **1.000** at day 180 on 1234, 7 and 20260101), so the part destroyed was *every surplus the world produced*. A band at capacity could not store, could not trade, had nothing to give and no reason to be more than a camp; the exchange machinery of sessions 100–117 moved matter only out of a handful, a hand-carry or a debt, never out of an abundance. **What a body keeps now** (`packages/world/src/store.ts`, new; `STORE` in `params.ts`; `Body.storeKcal` + `Body.storeSpoiledKcal` in the snapshot and in the digest): after the reserve has taken its share, the matter that would not become fat is **kept beside the body**, up to `STORE.MAX_KCAL` (**6000** kcal — two to three days of an adult's food, carried, so it bounds *this body's cache* and never the world: a hundred bodies keep a hundred bundles), and what exceeds it is the handful left on the ground where it was picked. **Keeping costs something, from the air the body already feels**: `spoilFractionPerDay(airC)` is a **Q10 law** — `STORE.SPOIL_PER_DAY` (**0.25**) of the bundle a day at `SPOIL_REF_C` (**18 °C**), doubling every `STORE.SPOIL_Q10` (**10 °C**), clamped into [0,1] — and `spoilKcal` compounds it over the step (`1 − (1 − f)^(minutes/1440)`), so a bundle kept through a frost is the food a band has in the spring and one kept through a heat wave is not; the loss is booked in `storeSpoiledKcal`, a **measurement**, never a balance that feeds anybody. **The store is eaten before a body walks hungry**: `eatFromStore` takes one meal (`STORE.MEAL_KCAL` **600**, never more than the stomach holds, never below `STORE.MIN_KCAL` **40**) only when the body is under the *same* `appetiteBelow` its gathering plan is drawn from, so keeping can never become a way of eating without working. **And it is the first exchange the world has that a surplus caused**: after the band is spaced, a body holding more than `STORE.GIVE_ABOVE` (**0.5**) of what it can carry and not failing itself hands **one meal** to the emptiest failing stomach (`BODY.SHARE_RECEIVER_BELOW`) within `BODY.SHARE_REACH_TILES`, through `exchange` — so the kcal leave one bundle, arrive in one stomach, and the account moves on both bonds as it does for every other share; the chronicle records a `share` marked `surplus: 1` (**out of what was kept**, not out of a patch, the hands or a store a mind opened), in both languages and with both ids. Nothing is created, nothing is capped: the state, the snapshot and the digest carry it, the sheet prints `Kept … kcal · lost to the air` and the harness prints `store` / `storeKcal` / `storeMax` / `storeSpoiled` / `surplusShares` per window. **The control arm**: `--no-store` sets `STORE.MAX_KCAL = 0`, which is the pre-unit behaviour exactly (the surplus destroyed), so the same tree and seed can be read with the bundle kept and with it thrown away — a control of the instrument, never a mode of the game. Cap audit: the only bound in the diff is `STORE.MAX_KCAL`, a body's carried cache; no `.slice(`, no `limit`, no state truncated. Sandbox audit: no new occurrence — a store is matter, and it assigns the player nothing. 2D-isometric, scale and art gates not exercised (no pixel changed: a sheet row, a chronicle sentence). **Measured, two arms on the same tree** (`measure-demography.yml`, 200 days, `mind=quiet`, `cycle=body`, gateway off, seeds 1234 / 7 / 20260101; run `49840755025` with the bundle, run `49841091985` with the control `store=control`, i.e. `--no-store`): with the bundle the band's mean glycogen never falls below **0.72** on any seed and **54 of 54 bodies are alive** at day 180; without it, on seed 1234, **one body dies** and the band's mean reaches **0.345** — the same seed, the same band, one number changed. The bundle saturates at **5 877–5 986** of the 6 000 a body carries (on day 180 the 18 bodies hold 3 900–5 300 kcal each), the air takes back **2.8–7.8 million kcal** over 180 days against the 70–96 thousand held at the end, and the surplus gift fires on two seeds (**26** and **41** gifts) and on the third its condition — a failing body in reach — never holds. The control arm is named `control` and not `off` because a `workflow_dispatch` choice with that name is parsed as a YAML boolean. CI run `49844049788`: `typecheck`, `secrecy`, the four shards (`store.test.ts` **13 tests**) and `images` green. The two assertions that were red in the first run were the **test's** fault and are stated rather than hidden: a body with half its glycogen room eats the whole handful, so the surplus tests now leave the stomach at 99.5 % (and the fat-first case asserts the surplus really went into the reserve), and the bundle is charged by the air in the same step, so what the mouth took is measured **net of what the air booked**.
- Security (2026-12-16, session 156 — **the author of a commit is repository content, and thirteen commits carried a personal address**): the secrecy gate was pointed at the **commit objects**, not only the tree, and it found that the last **13** commits — 12 of them pushed on 2026-12-15 — carried a personal e-mail address in their author and committer fields, while the other 440 commits of the history carry the repository's placeholder. The cause was the local `user.email`, which no diff and no file scan can see, which is why the gate now reads history and why the rule is written down: the history was rewritten with `git filter-repo --mailmap` for the **author and committer fields only** (all 453 trees byte-identical), the branch force-pushed once, the single dependabot branch that still carried the old commits deleted (its pull request closed and will be reopened against the new base), and the local identity set to the placeholder. Verified over the fetched refs (`git log --format='%ae' --all | sort -u`): **only the placeholder and the bot's address remain, on every branch**. The pre-rewrite SHAs quoted by earlier sessions no longer resolve — which is the reason this file and `docs/status.md` cite **run ids**: a rewrite cannot invalidate one. `CONTRIBUTING.md` gained the rule and `project_vision.md` the dated decision. No code, no schema, no runtime behaviour changed.
- Fixed (2026-12-15, session 154 — **issue #20, the limit session 139 declared: a world that answers but has stopped moving was invisible; now it says so itself, once per episode**): **the tick is the only thing that says a world is alive, and nothing watched it.** A process whose event loop is wedged stops answering `/api/health`, but a process whose *ticker* has died while the loop still serves requests looks perfectly healthy from outside — the same tick for ever, a chronicle that never grows, a frozen screen, and silence. The host probe could not tell it from a **paused** world (§"It is a sandbox": pause is an observation tool, so a paused world is legitimate state an admin may hold for hours), and "the chronicle is quiet" is not a signal either, because a quiet world goes twenty minutes without an event. **The watch** (`apps/server/src/stall.ts`, new): `StallWatch` holds the age of the last advance, in real time, and is fed by the tick itself — `note(tick)` only when `stepRuntime` really moved the row, so "how long has this world held this minute" is a reading and not an assumption. Three rules, each a false alarm it exists to prevent: a **paused** world is anchored to the present on every look, so it never alarms and a resume is never read as an hour without a tick; a **slow save** never alarms, because the threshold is a real number of seconds (default **60**, i.e. 240 cadences) against a 250 ms cadence; and an episode is announced **once**, then `recovered` once when the tick moves again. It runs on a **timer of its own** — never inside the loop whose silence it watches — and writes one warning line with the tick and the age, and one info line on recovery. **It is not state of the world**: it never enters the snapshot, the digest or anything the simulation reads, because the world's clock is simulated time and a wall clock in the world would break a replay (§"Determinism, LLM, replay"). **What a stranger can read**: `/api/status → stall` (`cadenceMs`, `thresholdSeconds`, `unmovedSeconds` — **0 while paused** —, `stalled`, or `null` with no live world) and `/api/health → stalled` for a monitor that never reads the status; `WORLD_STALL_SECONDS` is the one knob, clamped to `[5, 86400]`, documented in [`docs/configuration.md`](./docs/configuration.md) and `.env.example`. **The probe is now three states, not two** (`scripts/host/world-watch.sh`): the status is read once and the world is **down** (nothing answers), **stalled** (it answers, it is not paused, and the tick has held past the server's own threshold) or **up** (and a paused world is logged as `world up (paused at tick …)`, not announced); a stall is one line with the tick and the age, at most a repeat every `WATCH_COOLDOWN_S`, and one line when it moves again. **The rule is a function, not a closure in a timer**: `sweepStalls(worlds, log, now)` takes the worlds (id, paused, watch), a logger and the instant, and decides the line — so the server's interval holds no rule of its own and the behaviour is testable without waiting a minute of real time. **Verified (baseline first): baseline CI run `49569519906` on `cd142b5` success; then CI run `49578618921` on this commit — all eight jobs green in 6 m 24 s (`typecheck` 22 s, `secrecy` 15 s, the four shards **148 files / 1 584 tests / 0 failed**, `build` 16 s, `images (linux/amd64)` 55 s)**. **Proven**: `apps/server/test/stall.test.ts` (**9** tests, the clock driven by hand so an hour of a stalled world costs a number) — three on the sweep (one warning with the tick and the age and silence while it lasts, nothing at all across two hours of a pause with one line on recovery, the stuck world spoken of and the moving one never), and — the age against the threshold, no alarm and no carried age across a two-hour pause, 14 400 cadences of a moving world that never says a word, one `stalled` + one `recovered` per episode and a second stall as a second episode, a stall shorter than the threshold that is no episode at all, and the env clamp; plus `api.test.ts` (§"a world that answers but does not move is visible for what it is") — a fresh world not stalled, `cadenceMs` **250**, the same world two minutes without a tick *stalled in both endpoints* with `unmovedSeconds ≥ 120`, and a **paused** world `stalled: false, unmovedSeconds: 0`. §"It is a sandbox" holds: it reports a fault of the machine, it asks the player for nothing, and it grades nobody. Cap audit: no `.slice(`, no `MAX_`, no truncation — the watch holds one number and one flag. Secrecy gate clean. 2D-isometric, scale and art gates not exercised (no pixel changed). No deploy (D66).
- Fixed (2026-12-15, session 153 — **baseline first: CI run `49559743137` on `a7e7c14`, success in 7 m 36 s, all seven jobs; then, on this machine and declared as local, `tsc -p apps/server` and `tsc -p apps/web` `EXIT=0`, `store-readonly` + `debris` + `harness-world` → 3 files / 10 tests / 0 failed, `api.test.ts` → 18 / 18**, then **CI run `49567650762` on this commit: all eight jobs green (typecheck 25 s, secrecy 13 s, the four test shards 147 files / 1 574 tests / 0 failed, build 16 s, images 54 s)**): **a harness read a world by opening it for writing.** On 2026-12-15 the live world was found holding an account nobody had made through the product — `shot-user`, `shot@local.invalid`, `created_at` 0, **owner of the initial world** — inserted straight into the deployment's `world.db` by a capture session. The rule that was supposed to prevent it ("a harness takes its own copy") was a paragraph in `docs/operations.md`, and a paragraph is not a door: the ordinary `Store` constructor *creates* the directory, sets WAL, **migrates and bootstraps** the file it is pointed at, so *reading* a world with it writes to it, and the harnesses read through a raw `node:sqlite` handle with no guard at all. **The reading door** (`StoreOptions.readOnly`, `openReadOnly` in `apps/server/src/db.ts`): `new Store(file, undefined, { readOnly: true })` creates nothing — no directory, no pragma, no migration, no bootstrap — opens the file `readOnly` and sets `PRAGMA query_only=ON`, so SQLite itself refuses any statement that would change a row; a missing file throws a message that names itself instead of quietly making one. `scripts/probe-llm.ts` — the one harness that asks a deployment's own saved configuration a question — now reads through it and falls back to the environment when the file cannot be read, because a live writer is a reason to fall back, never a reason to open for writing. **The guard** (new `scripts/lib/harness-world.mjs`): `ownWorldDir()` is the only way a harness gets a directory (a `mkdtemp` this process remembers making), `scratchEnv(dir)` forces `DATA_DIR`/`DB_FILE`/`MEMORY_FILE`/`USERS_SEED_FILE` inside it **and deletes the inherited ones**, `assertOwnDb(file, who)` is the door of every direct SQLite read; `capture.mjs` and `chronicle-check.mjs` go through all three. **The defect becomes visible instead of remembered**: `Store.debrisAccounts()` lists the accounts of this world that the world did not create (a row with `created_at = 0`, or an address in a domain no message reaches — RFC 2606/6761), excluding the accounts bootstrap writes and the master a deployment names, and **deletes nothing**; one warning at boot, `GET /api/admin/debris` for the administrator (403 to a member, 401 to nobody), and a panel in **Admin → Diagnostics** that renders *nothing* when the world is clean — a report, not a task list. §"It is a sandbox" holds: the panel asks the player for nothing, grades nothing and completes nothing. Found by running the gate on its own fixture: the address that proves a real-looking row is not debris was itself flag-shaped, so it now sits on a hostname with no public suffix (`person@intranet`) and `scripts/secrecy-scan.sh` is **clean**. Cap audit on the diff: one `slice(` — a domain read out of an e-mail string, no state truncated. 2D-isometric, scale and art gates: not exercised, the diff touches no renderer, sprite, tile, camera or asset. No deploy (D66): server, harness, docs and one panel; images come from CI.
- Made public (2026-12-15, operator pass — **the repository is now public, so it no longer names anybody**: typecheck of the server project `EXIT=0` and the four files this pass touches to the seed accounts (`seed-accounts`, `paths`, `api`, `llm-chat` → `46 tests / 0 failed`) on this machine, because CI is billing-refused; declared, not hidden). **What was wrong.** A private repository had been free to carry its operator's own infrastructure in the tree and in the history: two real e-mail addresses in `db.ts` and in twenty test files, a LAN address as the default of `LITELLM_BASE_URL` in the code and in the compose file, the deployment's host and domain in three thousand lines of documentation, and every one of the 431 commits authored under the operator's personal address. A public repository makes all of that permanent and indexable — a value deleted in a later commit is not deleted from a history, a fork or a cache. **What was done.** Every private value was replaced by a **placeholder that is the documented meaning of the value**: `owner@example.com` / `member@example.com` for the two seed accounts, `192.0.2.10` / `192.0.2.11` / `192.0.2.12` (TEST-NET-1, reserved for documentation) for the game, model and build hosts, `game.example.com` for the deployed domain, `ops@…` for the operator's login, `gamehost` / `armhost` for the machine names — in the tree and, by a rewrite, **in all 431 commits and in every author and committer identity**; the two seed accounts became **configuration** (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_MEMBER_EMAIL`, `SEED_MEMBER_NAME`, `SEED_MEMBER_LEGACY_EMAIL`, read by an idempotent bootstrap, documented in `.env.example` and in the README table) instead of two addresses compiled into a public engine, and the legacy-spelling adoption became a no-op when a deployment names nothing. **The gates that keep it that way**: a secrecy scan of the tree, the diff and the history for e-mails, private IPs, hostnames, credentials, hashes, tokens and private domains, written into `CONTRIBUTING.md`, into the pull-request template and into `SECURITY.md` ("never paste `.env`, `app.secret`, a `rclone.conf` or a hash into an issue"). **The project a stranger now finds**: `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue forms that refuse a secret and a feature request that asks the Rule Zero question, a pull-request template that asks for the six audits, [`docs/README.md`](./docs/README.md) as the documentation index, a front page with badges, a screenshot, a quickstart and an explicit *what this is not*, a `FUNDING.yml` that shows the Sponsor button, and a project site in `site/` published by its own workflow (static, no CDN, no build step, itself placeholder-only). **Not changed**: not one mechanism, not one threshold, not one parameter of the world — this pass touches the names of two accounts and the place they are read from, and nothing else.

- Added (2026-12-13, session 149 — **verified on this host and declared as such: CI is billing-refused — **this commit's own run `49138286771` was refused in 3 s with 0 steps, annotation: *"The job was not started because recent account payments have failed or your spending limit needs to be increased"* — the same refusal as sessions 143–148, so the baseline is a local `npx tsc -p packages/world|apps/server|apps/web --noEmit` → `EXIT=0` and the four files this unit touches → `4 files / 64 tests / 0 failed / 73.35 s`, re-run after the release fix → `66 tests / 0 failed`**): **the hand can ask the band to build, and it still cannot invent anything.** §"The player in the world" grants construction of **only** what society has already invented, executed by the inhabitants; what was missing was the one channel for it, and the hand's `build` action had no mechanism behind it. A `WorkOrder` (`packages/world/src/orders.ts`, new) is now a **record of the world** — the *signature* of an idea (`ruleSignature`, so any drifted copy answers it, whatever the body calls it), a place, an author and a life of `ORDER.LIFE_DAYS` (**10**) — in the snapshot and in the digest, and never a command: a body hears it only within `ORDER.SEEK_TILES` (**32**), only when nothing is failing on it and nothing of its own is in force, and only for the shape of idea its own hands already carry (`openOrderFor`), so a world that has invented nothing cannot be asked for anything. Decision step **3d** (`body.ts`) sits **below the will** (`pursueIntent`) and below the survival layers, one pair of hands at a time (`takenBy`), and the heap it raises goes through the same `startRaising → planStructure → completeBuild` an invented rule uses: the ground decides, the body pays its own hours, the trial judges the band's rule and never the hand's mistake (a site the earth refuses **lapses** the ask instead of counting as a loss of the technique). The world closes an ask once, in one pass (`stepOrders` → a chronicle `order` event, `raised` with the heap or `expired` with nobody's name). The hand's side: `POST /api/world/order` + `DELETE /api/world/order/:id` (`player.commission` / `cancelOrder`) with refusals `NO_IDEA` (no idea in the Codex raises matter), `TOO_MANY_ORDERS` (`ORDER.STANDING_MAX` **3**), `TOO_SOON` (`ORDER.COOLDOWN_MINUTES` **30**), each act journaled as a `WorldAction`. On screen: the map's context menu gains **Ask the band to raise…** (disabled with its reason when nothing the Codex holds raises matter), a `BuildForm` lists the Codex's raising ideas by their world word or by the mass they move, and standing asks are drawn on the isometric map **at their own elevation level** — a gold ring and a pin, mint once a body has taken it — takeable back from the same menu. **Found while auditing the unit and fixed**: `releaseOrders` — a request booked to a taker that then put the work down (dead, failing, or raising somewhere else) stood again for anybody; without it a hand's ask could stay booked to a body that had walked away until the ten days ran out. **Proven**: a body holding a *sleeping* raiser (a condition that never fires) picks the ask up, walks to the site and raises the heap, `order.structureId === heap.id`; a body holding nothing leaves it standing; the release pass frees it in the three ways a taker can be gone. §"It is a sandbox" holds: the act is a means, not a task — it has no reward, no tracker and no completion of anything the player owns.
- Re-enabled (2026-12-15, same pass — **CI is green again, and the repository is public**): **the workflow the account had been refusing since session 142 now runs.** From session 142 the Actions minutes were not honoured and every push produced a run refused in 3–5 s with zero steps, which is why ten sessions verified on a fallback host and said so. A public repository's standard runners are free: run **`49532017633`** is `typecheck` **success**, `test (shard 1/4 … 4/4)` **success ×4**, `build` **success** — and `images (linux/amd64)` **failure**, `denied: permission_denied: read_package` on `ghcr.io/blastbeng/ai-society-game-server`, because that package belonged to the repository the purge had just deleted and recreated. The two packages were deleted so the next run would create them linked to the new repository, and run **`49534565052`** is **green in all seven jobs**, `:latest` published as the run's own `sha-<commit>` tag. **Fixed in the same pass, found by auditing what the pass itself had done**: making the seeds configuration left a trap — a deployment that named its own two accounts would have gained, on its next boot with the plain repository and no `SEED_*` named, `owner@example.com` and `member@example.com` with the generated password `default` **and membership of the initial world**, and the master-admin pass (whose default is the first seed account) would have cleared `is_master` on every real row. The placeholders are now a **first-boot** default — a database that already holds users and names nobody gains none — the world and its memberships are written only for accounts that exist, and `is_master` is re-decided only when the master address is an account of this world; `seed-accounts.test.ts` §"the placeholder accounts" (**2** tests) proves both, and `tsc -p apps/server` `EXIT=0` plus `seed-accounts`/`api` (**25** tests) are green. **Not deployed**: the site still runs `b1a77e4655f2`, a revision that no longer names a commit; the next deploy pulls what CI has published. The workspace also gained its public face: `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue forms, a pull-request template that asks for the six audits, `.github/FUNDING.yml` (the Sponsor button renders: `fundingLinks` → `GITHUB blastbeng`), `docs/README.md` as the documentation index, and `site/` published to **GitHub Pages** by `.github/workflows/pages.yml` — <https://blastbeng.github.io/ai-society-game/> answers **200** on `/`, `/style.css`, `/img/day.png` and `/img/follow.png`.
- Reorganised (2026-12-15, same operator pass — **the public front door, and the last identifiers out of the tree and the history**): **a repository is read from its README, and this one had become the project's diary** — 2 513 lines of milestone narrative, per-session verifications, host tables and a parameter dump, so the first thing a stranger met was the state of a workspace. `README.md` is now **177 lines** and describes the *project*: what the world is, what it is not (the sandbox rule, in plain words), how it works, a four-line quick start, the handful of keys that matter with a pointer to the rest, the documentation index, the layout of the packages, how it ships, and contributing/security/licence/sponsor. **Nothing was dropped**: the state moved, unchanged, into [`docs/status.md`](./docs/status.md) (milestones and their gates, the running verification log, the known limits), [`docs/configuration.md`](./docs/configuration.md) (every environment variable and every scale parameter with its default) and [`docs/operations.md`](./docs/operations.md) (running it, the reference deployment); the three are indexed from [`docs/README.md`](./docs/README.md); 23 relative links that pointed at the root from inside `docs/` were corrected, and every reference of the form `README §N` is dated as historical in the headers of this file and of `MEASURE.md`. **The last identifiers left the tree**: the build host's username (`/home/blast` → `/home/ops`, in `MEASURE.md` and `project_vision.md`), a hostname that never resolved (`blastrpi` → `gateway.internal`), a public IP inside a test fixture (`142.250.180.138` → `203.0.113.1`), and the bare account tokens that this very file had quoted when it described the first purge — a sentence that names a secret is a secret. **`LITELLM_BASE_URL` now defaults to `http://127.0.0.1:4000/v1`** instead of a TEST-NET address: a placeholder belongs in documentation, not in a working default (`packages/llm/src/config.ts`, `docker-compose.yml`, `.env.example`, the README table). The history was purged again for those five strings and the repository **deleted and recreated once more**, so that no unreachable object survives on GitHub; the dead SHAs this file and `MEASURE.md` had quoted were replaced by **run ids** (`49532017633`, `49534565052`), which a rewrite cannot invalidate. **The rule became executable**: `scripts/secrecy-scan.sh` reads the tree (tracked *and* untracked text, so a stray note is caught before `git add`) and, with `--history`, every patch of every commit, and fails on a real e-mail address, a private or LAN address, a token, a key or a password hash — placeholders (`example.com`, TEST-NET-1/2/3, loopback) are the only reason it can be strict. It is a CI job (`secrecy`, full history) and a line in `CONTRIBUTING.md` and in the pull-request checklist; measured at **10 s** over the whole history, clean, and proved to fail on three planted values. **The public face gained what a real project has**: `.github/dependabot.yml` (weekly npm, monthly actions) and `.github/CODEOWNERS` (the files whose rule is not visible in a diff — the constitution, the art bible, the ontology, the exits, the database, the workflows); the site gained a favicon and a 404. **Found by checking the new front page against the tree, and fixed**: it listed a `packages/shared` that does not exist, an `ADMIN_EMAIL`/`ADMIN_PASSWORD` no code reads (the administrator is the first seed account, and the master flag is `MASTER_ADMIN_EMAIL`), a `TILE_PX` of 72 px for a person where `iso.ts` says `HUMAN_HEIGHT_PX = 64`, a Redis that is not in the repository (the model queue lives in the process), and a `scripts/deploy-remote.sh` deleted in session 101 — `CODEOWNERS` named it too. A public README that promises what the code does not do is the same defect as a wrong number. **Verified**: `tsc -p packages/llm` `EXIT=0` and 51 client tests green; every relative link in the eight public documents resolves (a checker over them reports 0 missing); `git log --all -p` is clean of all thirteen patterns; CI green on the pushed tree.
- Fixed (2026-12-11, session 148 — **verified on the game host, third tier of README §7: typecheck `EXIT=0` on the seven projects, the whole `packages/world` suite `55 files / 722 tests / 0 failed / 3 470.50 s`, and the four server files this change reaches (`invent`, `persistence`, `sim`, `digest`) `54 tests / 0 failed`; CI billing-refused, `48624970372` on `72762ff` refused in 4 s with 0 steps**): **the trial that judged a windbreak asked it to repay a day of labour in three days, and rejected two thirds of the heaps that really paid.** D65 (session 146) gave the world a way to *propose* a lee from a measured burden and left the verdict on the wrong yardstick: `settleRaisingTrial` compared the warmth a heap booked inside `LEE_TRIAL_DAYS` (3) against the **whole** metabolic fuel its hours cost. A heap is a capital good — one day of labour, warmth every hour it stands — so that comparison is a category error. **Measured first** with the new `scripts/measure-lee.ts` (seed 1234, 150 days, gateway off): **38 trials, 5 worth the hours, and 19 of those same 38 (52.8 %) had returned more warmth than their hours cost** by the end (median 30 kcal at the verdict, 650 by the end, against 703 of labour). Two defects were separated: the **attribution** (the heap with the largest shelter is paid, never a sum) was measured and **kept** — 39 heaps, 1–4 reaching a body in a lee, winner's share **0.52–0.74**, 17–18 of 18 bodies sheltered, every heap the winner somewhere; the **window against the life** was the defect. New `leePaysForItsHours(savedKcal, costKcal, elapsedDays)` in `structure.ts` is the one expression — the warmth booked **per day the heap stood** against the labour spread over `STRUCTURE.LIFE_DAYS` (**120**, a season, a **declared assumption** while nothing erodes a mound) — with `STRUCTURE.MIN_WINDOW_DAYS` (**1**) under the divisor so a displaced trial is never made generous by measuring five minutes; the trial event carries `windowDays` and `lifeDays`. **Measured after**: **38 trials, 33 worth / 5 not** (the loss branch still fires), and scored against the truth the run can tell (each heap's own rate over its whole standing life — 40 heaps, 35 worth, mean standing life 20 days): the 3-day **total** reading was right **27.0 %** of the time with **27 false negatives**, the 3-day **rate** reading **91.9 %** (1 false positive, 2 false negatives), 7 days 94.3 %, 14 days 100 % of 27. **400-day demography on the fixed tree**: 18 → **19 alive**, 1 birth, **0 deaths**, 70 heaps, the rule adopted early (61 heaps in the first 100 days, 44 worth). D66; unit 5's clause (a population curve) stays open. Also **audited and kept, priced**: the 79 ms `JSON.stringify` of the 11.5 MB hot state is ≈ 0.013 % of a core at the save cadence the world keeps and changes no observable behaviour. No deploy (CI billing-refused): what is proven is what the tree does.

- Fixed (2026-12-10, session 146 — **verified on the game host, third tier of README §7: typecheck `EXIT=0` on the seven projects, whole suite `139 files / 1 440 tests / 0 failed / 4 792.25 s`, plus a second run of typecheck + the five touched suites on the final tree; CI still billing-refused**): **the windbreak was invented only in the minute a body was cold, and now it is invented from the heat the air has already taken.** Session 140 declared the defect (seed 7 raised nothing in 1 000 days) and this session measured why: on seed 1234 the band is cold-failing in **1.05 % of its body-minutes** while the moving air takes **279 kcal/day from each body** — a naked body defends its core and pays for the wind in fuel long before `COLD_SEEK_BELOW_C`. `Body.windKcal` now holds that burden (exponential mean over `BODY.WIND_MEASURE_MINUTES` 720, rational smoother, deterministic); `metabolize` computes the dry loss once as `dryAt(windEff)` and reads it at three points (actual air, the air of its own lee, still air) so the measurement and the counterfactual cannot drift; `windPaysForALee` compares `windKcal × LEE_TRIAL_DAYS` against `heapLabourKcal(massKg)` — the labour the largest heap really costs this body, the same function the trial and the sheet read — and `proposeFromHistory` + the ask pool in `deliberate.ts` ask that question, without displacing a hunger or a wound. **Measured after** (gateway off, 120 days, the harness now prints the burden and the first-heap day): seed 1234 first heap **day 10**, **34 by day 110**, median **1.51 m**, **0 under 0.30 m**, **18 alive**; **seed 7 first heap day 50**, **15 by day 110**, median **1.38 m**, **0 pancakes**, **17 alive**, one hyperthermia death (a lee is worth nothing in a heat wave). The burden is on the inhabitant sheet (`windCost`, en/it). D65; unit 5's clause (a population curve) stays open with the matrix to be re-run on this tree.
- Closed (2026-12-10, session 145 — **gated on the game host, third tier of README §7: typecheck `EXIT=0` on the seven projects, `98 files / 1 126 tests / 0 failed / 4 911.86 s` on the pushed HEAD `37c585d`; CI still billing-refused, `48438745995` refused in 4 s with 0 steps**): **the healed heap now has a picture, and the two commits that closed sessions 143–144 are gated as a whole.** Sessions 143 and 144 pushed the fix but could not deploy it — GHCR `:latest` cannot be rebuilt while Actions refuses to start a job and the fallback host refuses its key — so the deployed world still runs `bf5d90924a40`, i.e. the pancakes of D61, while the art gate the docs declared (*screenshots of the heaps as the world now raises them*) had no site to be taken on. Two things can be closed without a deploy, and this session closes them: the **gate** session 144 left at 4 files is now the whole `packages/world` suite + the whole `apps/web` suite + `apps/server/test/invent.test.ts` on the exact pushed tree (**98 files / 1 126 tests / 0 failed**, 81 min at 2 CPUs, nothing adapted), and the **shape gate is drawn by the shipped modules** — new `scripts/heap-sheet.mts` + `heap-sheet.page.mjs` ask `@ais/world` for `heapBaseM`/`structureHeightM`/`MATERIALS` and paint with the game's own `heapFrame` + `paintHeap` in a real browser, at 1× and at the follow zoom, beside the slab the same mass used to be drawn as (the replaced formula, quoted from `4cf79de^` and imported by nothing): **400 kg → 0.52 m tall on a 1.50 m base (18.8 px at 1×), 9 600 kg → 1.51 m on 4.32 m (54.4 px), against an adult 1.78 m / 64 px; the before: 0.01–0.15 m over a claimed 12 m base (0.2–5.5 px)**. Sheet in `docs/verification/heap-shape-145.png`; idle run read from the deployed world (tick **261 450.65 → 261 467.05**, events **28 230 → 28 235**) while the gate ran beside it. **No deploy**: what is proven is what the shipped painter draws, not what the site serves — the deploy of `37c585d` and the live screenshots stay owed by the next green CI run (D64).
- Optimised (2026-12-10, session 144 — **verified on the game host, third tier of README §7: typecheck `EXIT=0` on the seven projects, `4 files / 93 tests / 0 failed / 310.63 s`, CI still billing-refused**): **every record was writing its own measurement log into every save.** A `Concept.evidence[]` entry is appended by every settled window and the trail was capped at a literal **24**, while nothing reads past the sixth: `techniqueViews` shows `slice(-6)`, and adoption is decided by `adoption.realisations/wins/losses` plus the open windows in `effects`. Read from the live save (`world.db`, tick 259 403, read-only through `python3 -c sqlite3`): **11 506.3 kB of hot state, 4 326 records, 85 703 evidence entries (19.8 per record) — the trail was 6 171.9 kB, 53.6 % of the whole state**, and every entry past the sixth was `JSON.stringify`-ed on each `applySavedWorld`, uploaded in each snapshot and folded into each digest for no reader. `ONTOLOGY.EVIDENCE_KEEP` (**6**) is now the one number two writers read — `trimEvidence` in the settlement that appends and `techniqueViews` in the view that exposes, so the two cannot drift — and `normalizeBody` runs the same heal at load, deterministically and keeping the newest, so a snapshot written with 24 comes back at 6 with no migration. **At 6 the same world is 6 987.7 kB: −39.3 %** of the save, the upload and the digest, and the inhabitant sheet shows exactly what it showed before. Tests: `packages/world/test/ontology.test.ts` §\"a record is not a log: the trail is a cache of a measurement\" (**2**, the window and the load heal, idempotent). No rule, no threshold and no record was removed: the parameters this touches are a cache bound, annotated in the cap audit (`MEASURE.md` §\"Session 144\"). No deploy (CI billing-refused, so no image was built); the numbers are read from the live save and from the verified tree.
- Fixed (2026-12-10, session 143 — **verified on the game host, third tier of README §7; typecheck `EXIT=0` on the seven projects, `9 files / 151 tests / 0 failed`, CI still billing-refused and the fallback host unreachable**): **a heap of earth was a pancake, and a mind held one idea many times.** Two defects measured on the deployed world (tick 259 685, 17 living bodies): **124 heaps, median height 0.10 m, 121 of them under 0.30 m** — because the height came from the *claimed* footprint (2–3 tiles) instead of from the heap's own mass, so the earth spread flat and `shelterOf`, which weighs the lee by height, broke almost no wind and the cold rule kept firing; and **4 319 technique records against 715 distinct shapes, 1 119 copies of a shape the same mind already held (25.9 %, worst 15 in one mind), 9.69 MB of the 11.19 MB state** — the invention door appended a duplicate and transmission compared the *teacher's* signature instead of the copy's, so drifted copies piled up. **The heap now stands on its own base** (`heapBaseM`: a cone of its own volume at the angle of repose, always inside the ground the rule claims; `shelterOf` and the sprite use that base; `planStructure`/`normalizeStructure` re-derive the height on read, so the shipped 124 heaps come back at median **0.71 m** with **0 under 0.30 m**). **One idea, one copy** (`holdsSignature` at the invention door and in the general draw, the copy's own signature in transmission, `collapseTechniques` on load keeping the working copy). A fresh 400-day band on the fixed tree (gateway off, seed 1234, the new `scripts/measure-heaps.ts`) raises **50 heaps that stand for 12 living bodies — median 1.51 m, none under 0.30 m at any sample** — and the band is not worse for it (**12 of the founding 18 alive at day 395**, the six dead of hypothermia off days 100 and 170). Two alternatives were written, measured and rejected: a guard refusing to raise inside an existing lee, and moving the heaps to the camp (the band died of hypothermia).
- Optimised (2026-12-09, session 142 — **verified on the fallback build host: typecheck `EXIT=0` on all seven projects, `143 files / 1 521 tests / 0 failed` (266.31 s, then 271.35 s on the final tree) on the tree this session commits, CI still billing-refused**): **the per-second feed was carrying every mind's records to every screen.** Session 141 left it declared: the `tick` payload shipped each body's full `techniques` list — about **250 records per mind**, **4 241** in the live band — for a sheet open on one body at most, rebuilt and `JSON.stringify`-ed once a second. Measured with the new `scripts/measure-bodysheet.ts` (gateway off, the band stepped and deliberated as the server does): at 100 days (18 bodies, 181 records) the records are **169.2 kB of a 212.8 kB view — 79.5 % of the feed**; at 200 days (17 bodies, 233 records) **221.6 kB against 30.2 kB of live view (88.0 %)**, at **0.55 ms/call** on top of the live view's 0.54 ms — ≈ **0.95 kB and 2.4 µs per record**, so the cost grows with the age of the world (the live 4 241-record band ≈ **3.9 MB per view**). **D60**: `bodyView` keeps `techniqueCount` and loses the list; `bodySheetView` (same state, same derived function) adds it, served by **`GET /api/world/body/:id/sheet`** (zod params, `404 NO_BODY`); the web's sheet receives the records as a **prop** and `BodySheetLive` fetches them on selection and again when the count moves, so the panel is live while the section costs nothing until it is opened; `/api/world/state` carries the light view too. It is not a cap: the records stay in the state, the snapshot and the digest, and the sheet fetches all of them. A duplicated `.sort` over `practices` in `bodyView` was removed, and one static-render test was adapted — it had stopped reading the record card when the card moved behind the fetch, and it now renders the sheet with the records the way the container hands them over. No deploy this session (CI billing-refused), so the numbers are an in-process measurement of the verified code, not a live CPU reading; the next cost in this area is the `JSON.stringify` of the hot state on every save (79 ms).
- Optimised (2026-12-09, session 141 — **verified on the fallback build host: typecheck `EXIT=0` on all seven projects, `143 files / 1 519 tests / 0 failed / 262.32 s` on the committed tree, CI still billing-refused**): **the world was paying a third of a CPU core to build, encode and throw away a picture nobody was looking at.** `docker stats` read the server at **22 %**, `/proc/<pid>/stat` over 30 s gave **9.65 CPU-s = 32.2 % of one core** (RSS 388 MB, hot state **11.5 MB**, 17 bodies). A V8 profile of the **live** process (20.6 s / 14 961 samples, inspector over `SIGUSR1`) put **35.9 %** of the wall in JS, and inside it **`broadcast` 10.2 % inclusive**, **`bodyView` 14 % self** (`bodiesView` 10.7 % of wall), **the naming scan 5.3 %**, **`ruleSignature` 8.2 % self**, **GC 2.9 %** — while the actual tick (`stepSlice`) was only **4.1 %**. The cause is the shape of a long-lived band: **4 241 technique records against 35 distinct signatures** (~250 records/mind for ~13 ideas/mind) and **2 697 lexemes**, so every per-second body view rebuilt a signature per record and rescanned each mind's whole lexicon once per record — and the tick loop did it **even with no socket open**, then `JSON.stringify`-ed the result and wrote it to zero screens. Three changes, none a change of the simulation: **`broadcast` returns before encoding when `sockets.size === 0`** and the tick site skips `bodiesView` entirely (the first open screen is answered by `/api/world/state`, then the feed); **`ruleSignature` memoises per record in a `WeakMap`** (a record's shape never changes after it is written); **new `wordIndex`** resolves a mind's words for all its ideas in one pass, used by `techniqueViews` and `maybeNameConcept` instead of `wordFor` per record. Measured on the live 4 241-record state: **body view 19.616 → 8.392 ms/call (2.34×)**, **naming scan 7.740 → 1.940 ms (3.99×)**, body view with no socket open **zero work**. No test was adapted — a cache of a pure function and a skip for an absent audience change no assertion, and the digest of a reloaded snapshot is still the same world. **The standing rule written down** (`project_vision.md` §"Session 141"): **the game must stay lightweight and well optimised** — work that produces nothing anyone can see is a defect with the priority of a wrong number. Declared, not hidden: no deploy this session (GHCR `:latest` cannot be rebuilt while CI is billing-refused), so the "after" CPU is the sum of the hot spots the profile named that are now zero or memoised, not a fresh live reading.
- Deployed (2026-12-09, session 141 — **owner-authorized, built on the fallback build host, owner asked for it explicitly, CI still billing-refused run `48293077530` 4 s / 0 steps**): **the optimisation of this session is now live.** With CI unable to produce images, the owner asked to **compile on `192.0.2.12` and deploy to `192.0.2.10`**. The committed tree (`git archive HEAD` → 568 files) was installed (`npm ci`, 271 pkgs) and built with **CI's own two commands** on the x86 build host; the two `linux/amd64` images were built **natively (no QEMU)** tagged `sha-bf5d909…` + `:latest` with `org.opencontainers.image.revision=bf5d909…`, **pushed to GHCR** with a `write:packages` token given on **stdin** (never argv/logs, logged out after), and `scripts/deploy.sh` ran **unchanged** — it found the manifest, pulled `:latest` with the game host's own read-only credential, **verified revision = HEAD and `amd64`**, carried the compose, restarted the unit and verified the running revision. **Result:** both containers on `bf5d90924a40`, `/api/health {"ok":true,"db":"ok","worlds":1}`, `/api/status` tick **251 811 / 26 720 events / digest `404b2f0eed168844`**, served bundle `assets/index-CN6aOu7c.js`, world **not reset** (tick 251 755→251 811, events 26 708→26 720). **The fix is measured live:** no browser open, `/proc/<pid>/stat` over 30 s = **568 ticks = 18.93 % of one core**, down from **32.2 %**, RSS **248 MB** (was 388 MB). Not a CI run — the tree it deployed was verified on the fallback host the same session; the default stays CI→GHCR→deploy (D59 in `project_vision.md`).
- Fixed (2026-12-09, session 140 — **verified on the fallback build host
(7 projects typecheck `EXIT=0`, 143 files / 1 519 tests / 0 failed / 264.22 s), CI still billing-refused, run `48280676212` 5 s**): **a band was one of a handful of templates, and a newborn was not born on its own growth curve.** `makeBody` drew every property with `hash4(seed ^ 0xb0d1e5, index, n, 7)`, and a hash that folds seed, ordinal and channel into one accumulator collapses when all three are small — **seeds 2 and 3 produced the same eighteen draws up to a permutation**, 20 of the 780 pairs among seeds 0..39 were exact multiset duplicates, and **43 of 80 small seeds put 12 of 18 bodies on one side of a coin**. Every demography verdict since session 129 had been read off bands that were not independent samples, so the 1 000-day matrix was measuring the wrong world. `mix3` (`packages/world/src/noise.ts`) folds the ordinal and the channel in **separate rounds**, each through a full murmur3 avalanche, and `makeBody` draws with it: **0** duplicate multisets among seeds 0..3999, p(female) **0.496**, sd of women per band **2.13** against the binomial's 2.12, pinned by `determinism.test.ts` §"draws a band from the seed, not from one of a handful of templates". Measuring it exposed the second defect: `makeChild` started a newborn at `HEIGHT_AT_BIRTH_M`/`MASS_AT_BIRTH_KG` while `heightForAge(sex, 0, adult)` gives **0.3 × the adult height**, so a newborn **jumped onto its curve on its first three-minute step** — it now starts on the law's own first point, with mass from `massForHeight` of that height, so height and mass agree from the first minute. **The matrix, re-run** (8 arms × 1 000 simulated days, gateway off): the mind raises heaps on **two seeds of three** (**57** and **15** standing against **0** in every quiet arm; adoption 8 worth / 49 costly) and the band is not worse for it (seed 1234: 21 living / 6 born / 1 dead against the quiet arm's 19 / 5 / 4), but **the population does not rise above its quiet control on any seed** (21.33 against 20.67) and **on seed 7 the ask arm raises nothing at all** (`lee` 4 kcal — the cold-with-wind minute never comes). **Unit 5 stays open**: its clause is a curve that rises because the world changed, and no curve rose. **Ten test files were adapted and none of them was a mechanism** — every one was a draw-dependent precondition now read through the world's own predicate (`ageYearsAt`, `heightForAge`, `massForHeight`, `agreedDecision`, `fireShape`), and the climate test now compares **person by person** where the means had hidden that 17 of 18 bodies were colder (36.663 vs 36.604 °C). **Verified**: typecheck `EXIT=0` across the seven projects; the ten affected files **10 files / 147 tests / 0 failed / 207.89 s** on the exact committed tree (the twelve changed files checksummed against the host's copy, `md5sum -c` all OK); the full suite when the fixes landed and again whole on the committed tree **143 files / 1 519 tests / 0 failed / 264.22 s**. Idle run with nobody logged in: tick **250 199.999 977 809 → 250 839.549 977 660**, chronicle **26 429 → 26 541** events, three digests. Declared, not hidden: the raising condition is **seed-fragile**, and three infants died of hypothermia on day 800 of `quiet-1234` because a newborn has no thermoregulation of its own (README §8, `project_vision.md` §"Session 140", D57/D58).
- Added (2026-12-09, session 139 — **proved on the game host, the only machine the fault exists on; CI still billing-refused, run `48259080409` 3 s, no TypeScript changed**): **the world now tells a phone when it stops answering.** Session 137 closed the *cause* of the 44 invisible minutes (a credential restored before the pull, a healer that sees a unit with no containers) and left the *silence* open. `scripts/host/world-watch.sh` (installed at `/storage/docker/bin/world-watch.sh`) probes the published `/api/health` every five minutes from `world-watch.timer`, and announces **one** line when the world is down and **one** when it answers again. It is deliberately **not** the server's own alerting: `apps/server/src/alerts.ts` speaks through the MCP gateway, this deployment runs with `MCP_ENABLED` unset, and a dead server sends nothing — so the probe is host-side and independent of the stack (no `After=`/`BindsTo=` on the compose unit). One line per **episode**: an outage is two consecutive failed probes (`WATCH_FAILS_BEFORE` 2), a repeat at most every six hours (`WATCH_COOLDOWN_S`), the recovery once, and `up` means HTTP 200 **and** `"ok":true` — a proxy answering 502 with HTML is not a healthy world. The credential is its own (`/storage/docker/configs/ai-society-game/alert.env`, mode 600, root, **outside the repository**) and is handed to curl through `--config -`, so the token never enters `argv`/`ps`; only the message id is logged. It only reports — recovery is `dockerctl heal`'s job — and it always exits 0. **Proved, without inventing downtime** (the down arm is a closed port, which is what "nothing is listening" looks like from the host): world up → `world up`, silent; one failed probe → `1/2, not yet an outage`; the second → **one** message, `delivered message_id:37626`; a third → `still down (0 s), quiet for another 6 h 0 min`; the probe answering again → **one** recovery line with `down for …`, `tick:… events:…`, unit state; again → silent; the installed unit → `Result=success`, `ExecMainStatus=0`; `systemctl list-timers` → `world-watch.timer` **NEXT 09:27:01** (last 09:22:01), and it then **fired on its own at 09:27:18**, logged `world up`, sent nothing and scheduled 09:32:18. The two test lines carried a `WATCH_TAG` saying they were delivery tests. Declared limits, in [`docs/ops/game-host.md`](./docs/ops/game-host.md) §4: a world that answers while the tick is stopped is not detected (a paused world is legitimate, a quiet one goes twenty minutes without an event), a game host that is off cannot report that it is off, and a revoked token is logged (`delivery failed …`) rather than alarmed.
- Audited (2026-12-09, session 138 — **CI billing-refused, so no build and no suite: the audits are `grep` on the tree and the live `/api/status`**): **two current-status declarations the code had outgrown were found and corrected, and the four closure audits were re-run on the tree and on the live world.** The README milestone table (S10) still declared that "the vertical faces of a moved terrace still wear the biome's wall art", but the session-80 face rework already draws a face's **body** from the substance it exposes (`faceOf(MATERIALS)`, `art.body(tile.material)`) and its **brim** from the cover (`coverOf(biome, earth)`) in both the play band (`world.ts:3699/3711/3726`) and the overview map (`farmap.ts:435/452`), with `WALL_GROUPS`/`wallGroupFor` gone; the declaration is removed and dated. README §8 still said "a mind cannot ask a body to keep a portion for a named person", but session 117's `share` with `"pick": true` fills `Body.handFor` and carries the meal to the named mouth (`body.ts:2958/3830/3905`); corrected. **The audits, on the current tree.** Sandbox: **0** for objective/quest/mission/victory/defeat/achievement/unlock/level-up/game-over/campaign/chapter in `apps/web`, `apps/server`, `packages/*`; the only hits are `score` (21, all the deterministic **spawn** suitability metric in `spawn.ts` or an explicit "not a score" comment — `params.ts:3084`, `sim.ts:1473`, `app.ts:1058`, `Memories.tsx:15`, `Drawers.tsx:290`), one `game over` (a comment stating a dead band is *not* one, `extinct.ts:4`) and four `ending` (word fragments), none a player score or an end state. Cap: **0** for `populationCap`/`MAX_ENTITIES`/`MAX_BODIES`/`MAX_POPULATION`/`MAX_EVENTS`/`MAX_CONCEPTS`/"last era"; every `MAX_*` and every `.slice(0, N)` is a render / perception-attention / LLM-context / queue budget (`BODY.ATTENTION_MAX`, `BODY.BOND_VIEW_MAX`, `COLLECTIVE.QUESTION_MEMBERS`, `WILL.MAX_IN_FLIGHT` 2, `PLAYER.SPEAK_MAX_CHARS`, the spawn shortlist of 30) or a physical parameter bound, never a truncation of the simulated state. 2D isometric: `pixi.js` over `WebGL2` (`world.ts:2`, `world.ts:161`), **no** runtime three.js/babylon (the "three" hits are "three rules/forms/acts"), elevation lives in the state (`Tile.level` / `edgeRightLevel` / `edgeLeftLevel` / `terrainHeight`, `chunk.ts:47/48/116/118`), not only in a sprite offset. Scale: the floors are enforced in `bodyScreenPx` (`iso.ts:95-102`, `MIN_HUMAN_PX` 28) and asserted at every zoom in `iso.test.ts` (≥28 at the minimum, ≥36 at the 1× default, 120-144 at 2×, 48 at the mobile 0.75×). **Idle run**, nobody logged in (every call unauthenticated): with no player action the live world advanced tick **249 308 → 249 431** and the chronicle **26 326 → 26 342** events across the session's observation window, the digest moving on every sample — the world produces history on its own. **No TypeScript changed**, so no rebuild or restart is needed; the baseline remains the last green CI run (README §8) because CI is billing-refused, and the audits above run without a build by design.
- Fixed (2026-12-09, session 137 — **proved on the game host, the only machine the fault
  exists on, CI still billing-refused**): **the world was down for 44 minutes after a reboot and
  nothing said so; it now heals its own credential before the pull, and a stack that dies before
  creating a container is visible to the watch.** At **05:36** the host rebooted; at 05:36:49
  `docker-stacks.service` started the stack with `--no-block`; the unit died in `ExecStartPre` on
  `Head "https://ghcr.io/v2/blastbeng/ai-society-game-server/manifests/latest": unauthorized`, and
  from then until **06:20** `http://192.0.2.10:18090/api/health` answered nothing on the LAN and
  through the proxy. The credential file is the evidence: `/storage/.docker/config.json`
  (`mtime 01:56`) **had lost the `ghcr.io` entry and kept the Docker Hub ones** — the deploy had
  gone on working, because the daemon still held the token, and the boot had not. And the five-minute
  healer (`docker-stacks-retry.timer` → `dockerctl heal`) ran the whole 44 minutes **and could not
  see it**, because it only read *containers*: a unit that dies before creating one is invisible to
  it. Both halves are closed, host-side, and written down in
  [`docs/ops/game-host.md`](./docs/ops/game-host.md): a new
  **`scripts/host/registry-guard.sh`** (installed at `/storage/docker/bin/registry-guard.sh`,
  called from `docker-compose@.service` immediately *before* the pull) keeps a root-only copy of that
  one entry (`/storage/docker/configs/ai-society-game/registry-auth.json`, mode 600, 128 B) and puts
  it back when the live file has lost it, refreshing it when the live one rotates, never printing
  the secret and **always exiting 0**; and `dockerctl heal` gained a third case — a `docker-compose@…`
  unit that is `failed` with **no containers** is started again through systemd, which is the source
  of truth. `scripts/deploy.sh` now names that same directory (`HOST_DOCKER_CONFIG`, default
  `/storage/.docker`) on **every** host docker call, login and manifest checks included, so a deploy
  can no longer leave a credential the next boot will not see. **Measured, on the live file, no
  downtime invented for the test**: entry stripped → `docker manifest inspect` **unauthorized** →
  guard → `manifest: OK` and `compose pull` **Pulled** both images → entry stripped **again** and
  `systemctl restart` → unit **active in 20 s**, `/api/health` ok, guard logged
  `credential restored` at **06:38:17**, and the world **did not rewind**: no restore line, tick
  247 615 → 247 678, events 26 085 → 26 096, the next backup `58.0 MB` at tick 247 671. The healer's
  new case was proved separately with the fault standing (`heal: unit … failed senza container ->
  start` → `start di ai-society-game fallito`) and then with it gone (`Result=success`,
  `ExecMainStatus=0`). **What it does not claim**: the writer that rewrote the 1.9 kB config is not
  recoverable (no stack mounts it, no host script logs in, journald rotated past the boot), and
  **nobody is still told when the world is down** — `alerts.ts` speaks through the MCP gateway, which
  this deployment runs off, and a dead server cannot report its own death. A host watcher with its
  own bot is the declared next unit (README §8).
- Added (2026-12-09, session 136 — **verified on the game host, in a throwaway container, CI
  billing-blocked**): **the journal's plaintext history is rewritten as gzip a budgeted window at a
  time, so the record the world keeps actually gets smaller.** Session 134 compressed what the world
  *writes from now on* and declared the 15 099 pre-existing plaintext rows (382 MB of the durable
  433 MB) its next unit. The missing piece was not a migration: SQLite never shrinks a page by
  itself, so the history gets lighter only if it is **rewritten**, and only the backup's `VACUUM
  INTO` turns the freed pages into a smaller file. `Store.reclaimJournal` (`apps/server/src/db.ts`)
  walks at most `WORLD.JOURNAL_RECLAIM_ROWS` (512) rows per save from a cursor kept in the `settings`
  table (`journal.reclaim.cursor.<world>`), reads them in chunks of 32 and stops at
  `WORLD.JOURNAL_RECLAIM_MS` (120 ms) **between** chunks; `saveNow` calls it right after the state
  is written and swallows a failure, and `/api/status → writes.journalReclaim` publishes the last
  pass. The digest does not move — the fold hashes the decoded text — so the same seed + journal
  still folds to the same hash. **Measured** on the deployed journal's shape (15 099 rows, 24.6 kB
  each; live database on a tmpfs, `VACUUM INTO` copies on the SSD): `entry` column **371.4 MB → 6.9
  MB (−98.1 %)**, the file the backup uploads **378.9 MB → 7.8 MB (−97.9 %)**, **0** rows left
  `text`, **421 passes / 124 s of CPU** (mean 294 ms, worst 579 ms per save), digest unchanged,
  `integrity_check ok`. **A defect the measurement found and the session fixed**: the first pass read
  a whole window and then asked the clock *inside* the read, which on a disk-backed database
  reclaimed **~2 rows a minute** (cursor 1343 after 10 minutes); the chunk boundary is the fix and
  it is now a test. Gate: `npm run typecheck` (seven projects) exit 0; `journal-reclaim` 7/7;
  `apps/server` suite **41/42 files, 308/315 tests, 0 failures**, the one file a vitest worker
  timeout dropped (`digest`) re-run green with `journal-compression`+`journal-reclaim`+
  `persistence` (**31 tests, 0 errors**); the server bundle builds from the patched tree
  (3 005 129 B, `reclaimJournal` present). No schema migration: the cursor is a `settings` row.
- Added (2026-12-09, session 134 — **verified on the game host, in a throwaway container, CI
  billing-blocked**): **the decision journal stores an entry's JSON gzipped when that is
  smaller, and reads it back to the byte.** The durable world measured 382 MB of 433 MB in
  `decision_journal` alone (15 099 rows, 24.6 kB average), and it was the declared next unit of
  §8. `encodeJournalCell`/`decodeJournalCell` (`apps/server/src/db.ts`) compress on append and
  decompress on every read, and the **fold that makes the world's digest now hashes the decoded
  text** — so the state hash is unchanged: the same seed + journal still folds to the same
  digest, and the existing `digest`/`persistence`/`journal` tests (20) prove it after a save and
  a boot. A plain string row written before this change is read as it is, so the migration is a
  read of two shapes, never a rewrite of history. **Bounded, and honest about its edge:** it
  compresses what the world writes from now on; it does **not** rewrite the 15 099 existing
  plaintext rows (declared next unit — a budgeted re-encode plus a `VACUUM INTO` on the durable
  copy reclaims that history). Measured: a representative 3.4 kB prose entry stores as **378 B
  (9.1×)**, a short number-dense entry 2.3×; decoding a whole 15 099-row journal in the boot
  fold cost **328 ms** of CPU on the x86 host (pages of 64, bounded memory). Gate: `npm run
  typecheck` (seven projects) exit 0; `apps/server` `digest`+`journal`+`persistence`+
  `journal-compression` **26/26**, `packages/world` `purity`+`determinism` **19/19**, exit 0.
- Rewritten again (2026-12-08, session 133 — **verified on the game host, in a throwaway
  container, CI billing-blocked**): **the fauna's masses, its layering and its head-on view.**
  The owner had asked the same thing twice — *"gli animali sembrano brutti, intendo graficamente"* —
  and a rework that has to be asked for twice was not enough. Session 132 had made every animal
  **one silhouette**; this session found what one silhouette still got wrong. **The chest had no
  width** (`Morphology.width`, 0.30–0.66 of a shoulder height: a gazelle is narrow, a bison as wide
  as it is deep), so head-on every animal was a pipe. **The head-on neck was drawn at half its
  length**, so a front view stood over its own profile and read as a llama; `END` is rebuilt around
  a foreshortened neck (`axis` 0.14, `rise` 0.34, `headGrow` 1.22) and a small yaw (`HEAD_BIAS`
  0.35) so the muzzle is a wedge and never a badge. **The masses were painted in the wrong order**,
  and since the ink pass strokes every mass before any fill, a mass painted after another keeps its
  stroke across it — that line is the seam. The neck now goes down before the trunk, the cheek
  before the skull, the ears and horns before the head, and the **chest over all four legs** (a
  quadruped's front legs are *behind* its chest: body-then-legs was a table with a bag on it). The
  trunk shares **one** ramp (body, neck, head, mane) so a shoulder is one coat, and `rampOf` lights
  each mass along its **minor axis** (a leg is round, not striped). The tail was gated on `bushy`,
  so the **lion and the boar walked tailless** and the lion read as a lamb. The far pair of legs in
  the end views was drawn 0.6–1.5 px *below* the ground (`hare/front: expected 0.69 < 0.23`, red) —
  the sign, not the art. **Measured**: end/profile height **0.83–1.16**, front width/height
  **0.41–0.93** (the old totem stood at 0.15), stature **0.93–1.42**. `apps/web/test/faunaart.test.ts`
  grows to **17 tests** (the end view is not a totem, the masses are laid down in a seamingless
  order, every trunk mass carries a ramp, every animal with a tail has one); `npm run typecheck`
  exit 0; **apps/web 42 files / 400 tests, exit 0**; five sheets are archived in
  `docs/verification/` (`fauna-*-133.png`), painted by the real modules.
- Rewritten (2026-12-08, session 132 — **verified on the game host, in a throwaway
  container, CI billing-blocked**): **the fauna is one silhouette built from a body.**
  The owner, looking at the live game: *"puoi migliorare anche la fauna? inoltre gli
  animali sembrano brutti, intendo graficamente."* They were not ugly, they were **wrong**.
  `apps/web/src/render/faunaart.ts` is rewritten (+472 / −144) behind its unchanged
  signature, `apps/web/test/faunaart.test.ts` is new (14 tests), `docs/art/style-bible.md`
  §20 is rewritten, and four sheets are archived in `docs/verification/`.
  **The five defects.** Every part carried its own outline (a leg with a ring of its own,
  the head with another): a drawing of glued parts, not an animal. The front and back views
  drew the **whole neck** of an animal facing the camera, so a head-on deer stood 1.5× its
  own profile height and every species was a llama (`hare/front height: expected 19.91 <
  18.68`, red). The texture frame was a guess (`Math.max(headTop, earTop, hornTop) + …`) and
  clipped turned heads and antlers (`deer/front/0.82/2 left: expected 1.775 ≥ 1.916`, red).
  One `mane: boolean` had to mean a bison's cape, a boar's ruff and a lion's face ring at
  once. The hoof was drawn *above* its ankle point, so an animal stood on a fang.
  **What replaced it.** The animal is **pure geometry painted twice**: `animalGeometry`
  (closed polygons in the animal's own space, feet at the origin, deterministic) and a
  painter that strokes *and* fills every ink shape in one dark value — one fused silhouette
  — then fills the same shapes in colour on top, exactly as a person's sprite does. The body
  is a smooth loop of anatomy anchors with the haunch and the shoulder as their own masses;
  a leg is a jointed ribbon with a knee, an ankle and a foot of its own shape.
  **The end views are the same animal foreshortened**: five documented constants (`END`) —
  a barrel narrower than deep, a skull that is a tall oval and not a disc (`skullWide` 0.8),
  a neck of which only a foreshortened part is drawn, a head hung from the chest line the
  profile uses — plus a `turn` read from the octant so a front or back view is always a
  three-quarter: the head to one side, one ear, one eye, the muzzle round the corner.
  `ruff` is `'none' | 'shoulder' | 'head'`, because three animals are three shapes.
  `animalFrame` is now **measured from `animalBounds`** over every stride phase and turn, so
  the texture can no longer be smaller than the drawing.
  **Two more, found on the sheets and fixed in the same session.** A head-on deer wore its
  antlers at full profile height and read as a *cross*: a beam grows up and back, so it now
  spreads 0.8·`hn` wide and rises 0.52·`hn`. The camel's end-view skull was wider than its
  own barrel — a teddy bear — so the skull narrowed and the barrel deepened
  (`depth 0.4 → 0.5`, `hump 0.26 → 0.2`).
  **Measured**: the end view is **0.77–0.98** of the profile height for all eleven species
  (was ~1.5), its width/height **0.56–0.98**, stature **0.90–1.42** inside the documented
  `[0.85, 1.45]`; the frames follow the drawing (deer profile `98×67 → 95×86`, bison
  `146×72 → 126×88`), and the shoulder heights at the default zoom did not move by a pixel
  (hare 10.8 px … bison 62.9, camel 66.5). Gate on the final tree: `tsc -p apps/web`
  **exit 0**, `faunaart.test.ts` **14/14**, and the **whole web suite — 43 files, 398 tests,
  exit 0**. Four screenshots painted by the **real modules** (before/after at 1×, eleven
  species at 2×, camel/bison/deer at 3×, the herd on grass at 2×).
- Fixed (2026-12-08, session 131 — **verified on the game host, in a throwaway
  container, CI billing-blocked**): **a heap of earth is drawn as a pile, not as a
  half-moon.** The owner, looking at the live game, asked what the half-moons on the
  map were and whether they were the inhabitants' constructions: they are — the heaps
  a body raises (`structure.ts`, `create`), the only thing the world builds with its
  own hands so far — but the *picture* was wrong. Two commits, because a screenshot
  found a second bug inside the first fix.
  `c681f63` — **the silhouette.** Every heap was baked as `ellipse(cx, baseCy, halfW,
  heightPx, PI, 2*PI)` over the footprint's diamond: a symmetric arc on a flat base,
  which on the grass reads as a bubble or a painted dome and never as earth somebody
  tipped out of a basket. `heapCrest(frame, seed)` (pure, exported, tested) now returns
  19 samples left-to-right whose two ends sit on the ground line, whose **peak sample
  stands exactly at `heightPx`** — a heap is never taller than its own metres and never
  a sliver — whose peak leans off centre by up to a quarter of the half-width, and
  whose flanks are a rounded cone (`tanh(k·u)/tanh(k)`, `k = 1.6`: the angle loose earth
  stands at, never a spire), broken by three harmonics of lumps that fade to zero at
  both ends and at the apex so neither the height nor the ground contact moves. The
  painter fills the **union** of crest and foot in one winding (no seam along the base),
  shades it from the sun up-left, seats it with a contact AO squashed into the ground
  plane, and breaks the surface with clods of two size classes, earth spilled at the
  foot, slides down the flank, larger clumps with a lit cap and one lit ridge to the
  summit — all deterministic in the heap's own seed.
  `060af16` — **the frame and the foot, found on the screenshot.** Painting the
  realistic range (400 kg of soil spread on 16 m² is **0.06 m**) drew the low heaps with
  a straight horizontal top edge: the frame reserved `TOP_PAD + heightPx` above the base
  centre while the footprint reaches `baseHalfH` above it, so any heap lower than its own
  footprint's half-depth (≈ 0.45 m on one tile, 0.9 m on two, 1.3 m on three — the common
  case) was **cut flat** by its own texture. `heapFrame` now reserves `TOP_PAD +
  max(heightPx, baseHalfH)`, and the foot is no longer an `ellipse()`: `heapCrest` returns
  `rim`, a closed loop of 28 points whose radius wanders ±3.5 %, because a smooth ellipse
  under a low mound reads as a decal pasted on the grass. The first gate run of this
  second commit was **red** (`error TS2304: Cannot find name 'baseHalfH'` and 6 of 14
  tests failing) — fixed and re-run; recorded because it is the gate biting.
  **Measured**: `apps/web/test/structureart.test.ts` **14 tests, 14 passed, 0 failed**
  (4.67 s, exit 0), eight of them new — ground contact at both ends with the exact peak
  height; a monotone-`x`, bounded, finite surface over spans 1–3 and heights 0/0.4/1.4/
  3.5 m; the lean bound and its spread over 12 seeds; the foot loop inside the frame and
  not a perfect ellipse (radius 0.99–1.07); the frame holding the whole footprint at
  heights 0–3.5 m and spans 1–3; determinism; the flat heap; and the union contract. And
  two before/after sheets painted by **the two real modules** (the session-130 bundle and
  HEAD) in Chromium — four materials at span 2 / 1.4 m, span 1 / 0.6 m, span 3 / 2.4 m,
  the 2× follow zoom, and the realistic metre range on grass beside 1.78 / 1.62 / 1.10 m
  bodies: the old cells are domes, the new ones are piles, and nothing touches a texture
  border (top row 5–6, side margins 6–10 px).
- Added (2026-12-08, session 130 — **verified on the game host, in a throwaway
  container, CI billing-blocked**): **a pregnancy that overlaps a lactation now has
  a price.** Session 129's declared defect — a nursing mother who conceived again
  still gave her older child a full day's milk, so the overlap was carried by the
  body alone — is closed. `milkYield(body, tick)` reads the pregnancy record and
  returns a fraction that falls linearly from 1 at conception to
  `LACTATION_PREGNANCY_FLOOR` (0.2) at `GESTATION_DAYS`, the day's milk a mother can
  give her older child dropping **520 → 312 → 104 kcal/day** because progesterone and
  oestrogen suppress the prolactin that makes milk; `nurse()` applies it to the kcal
  and the water alike, so less matter moves and the child draws on its own store
  sooner. It is a state of the body, never a stored field and never a fertility
  constant (D7 untouched). The demography harness prints `overlap` / `milkMin` and
  takes `--old-milk` (floor 1 = flat yield), the control that makes the claim
  falsifiable on the same tree. **Measured**: the yield curve **1.0000 → 0.6000 →
  0.2000** at conception / mid / term, and one step of the same pair shows the child's
  recorded debt from its mother shrinking as the pregnancy runs. **Not run this
  session**: the 1 000-day controlled demography (fallback build host key refused,
  game host capacity-bound), declared as the next measurement — **unit 5 stays open**.
  See `MEASURE.md` §"Session 130".
- Fixed (2026-12-08, session 129 — **verified on the fallback build host, CI
  billing-blocked**): **a nursing mother's cycle returns from her own store, and the
  weaning date is only its ceiling.** The last constant inside the birth interval is
  gone: `WEAN_DAYS` (730) was used as the *length* of lactational amenorrhoea, so no
  abundance of food could shorten it and unit 5's clause ("a curve that rises because
  the world changed, not because a constant moved") was **structurally unreachable**.
  `amenorrhoeaOver(body, tick)` is now a predicate on the body — not nursing, or past
  the weaning, or **`AMENORRHOEA_MIN_DAYS` (365) of nursing gone by *and*
  `reserveFraction ≥ AMENORRHOEA_RESERVE` (0.55)** — and `fertileNow` reads it. Both
  numbers are the human figures (median return of ovulation in a well-nourished nursing
  mother; suckling suppresses ovulation only while the mother is in energy balance), and
  **no fertility constant was moved** (D7): the only thing that shortens the interval is
  food reaching a mother's store, so a starving band now breeds **slower** than under
  the old law, not faster. The birth the rule needs is **derived** (`nursedSince` =
  `nursingUntil − WEAN_DAYS × MINUTES_PER_DAY`), so no field and no snapshot migration
  were added (D33); tandem nursing is allowed and there is no second store of milk
  (D34 — a second child draws what one child draws, out of the same body). The
  demography harness grew `amenorrhoea` / `cycleBack` columns and a `--old-cycle`
  control that puts the old law back on the same tree, so the claim is falsifiable by
  the same instrument. **Measured** (gateway off, 1 000 simulated days, seed 1234, the
  two arms side by side): bit-identical to day 600, then **8 births / 24 living / 2
  dead** with the body's cycle against **5 / 22 / 1** with the calendar's, the same 18
  bodies and the same ground — and a price is declared: the extra life cost one, an
  **infant of 1.15 y with its energy store at 0** (starvation, then cold), taken in the
  window in which three of the five nursing mothers conceived again; the harness records
  the dead, not their kin, so that attribution is a hypothesis with a date and belongs to
  the next measurement. **Unit 5's clause is not closed**: whether the curve rises *with
  the ground* over deep time and several seeds is the next measurement.

- Added (2026-12-08, session 128 — **verification pending, CI billing-blocked**):
  **a heap is adopted on the warmth it returned, measured against the fuel its own
  hours cost.** The debt session 127 declared is closed: `noteRaising` used to be
  called with "the ground accepted the heap", so a rule could be adopted at a real
  cost in food with no warmth measured at all. A finished heap now opens a trial
  on itself (`RaisingTrial`, `STRUCTURE.LEE_TRIAL_DAYS` 3 = `LEE_TRIAL_MINUTES`
  4 320) whose two sides are both kcal: the metabolic fuel of the errand's hours
  above resting (`labourKcalOf` = `BMR × (ACTIVITY.work − idle)`), and the dry
  heat loss the bodies standing in the lee did not suffer. The second is booked by
  the physiology on the heap that **won** the lee (`Structure.savedKcal`), as the
  counterfactual of the formula that already computes the loss — the same `wind`
  with the heap taken out of `shelter` — so a wood or a hillside that broke more
  wind than the heap credits it with nothing and there is no second formula to
  drift. The verdict is the ontology's: `savedKcal ≥ costKcal ×
  STRUCTURE.LEE_WORTH_RATIO` (1) is *worth the hours*, less is a **loss**; the
  chronicle prints the two energies with the heap's place, the raising carries
  `costKcal` + `trialUntil`, the server's ground-cut skips the verdict (it is a
  `structure` event), `measure-ideas` stops counting it as a heap, and the
  demography harness prints `leeKcalReturned` / `raiseWorth` / `raiseCostly` /
  `raiseAdoption`. `leeIn()` names the heap whose lee wins, `local()`/`localSense`
  keep the ground's own shelter (`wild`) apart from the heaps' (`built`) because a
  measurement that cannot tell the wood from the heap would credit the heap with
  the wood, and the body layer books the warmth on the heap and settles the trial.
  **Verified on the fallback build host, not in CI**: the first run
  (`48029044909`) found two wrong assertions in the new tests — a measurement hour
  cold enough to kill its subject (a dead body books no warmth) and a rule
  re-realised when the body retries a refused heap — fixed in `d7ae398`, after which
  GitHub Actions refused to start every job with a billing notice. The gate then ran
  on the owner's build host (decision of the same date, `project_vision.md` §1):
  `typecheck` green on all seven projects and **140 files / 1 475 tests, 0 failed,
  274.77 s**; the `npm run build` step is declared unconfirmed because the host
  stopped answering while it ran. See `MEASURE.md` §"Session 128".
- Added (2026-12-08, session 127): **the harness asks the world its own questions,
  and a band that builds stops dying for it.** The opening of unit 5. The demography
  harness stepped only the ticker's `maybeConvene`, so every previous run measured a
  band **with no mind at all** — no hypothesis, no heap, no name — and any capacity
  number was zero by construction. It now drives `Deliberator.turn(rt, willTurn)` (the
  server's own cadence; the clock gates real time only), keeps `--quiet` as the same
  world with the questions switched off, and prints heaps standing, the lee bodies
  stand in, heaps built, herds taken and game kcal; the workflow takes a `mind` input.
  The measurement then exposed two defects, both fixed here. (1) A lee was a walk of
  **every heap the world had ever raised, per body per step** — now filed by the ground
  each can shelter (`ShelterIndex`, `STRUCTURE.INDEX_CELL_TILES` 8, `structureShelterAt`
  kept as the reference): 20 000 reads **1 033 → 32 ms at 1 000 heaps (32.3×)**,
  0 mismatches, and the ask run's CPU on seed 1234 **5 448 → 3 684 s (−32 %)**. (2) The
  heap's errand sat above every need inside the step, so a body worked eight hours
  through thirst, an empty store and a core under the cold reflex: the labour now stops
  on the four thresholds the reflex layers already use and the minutes are kept on the
  errand. Gateway off, 1 000 days, three seeds: the quiet arm is **identical in every
  column but CPU** before and after, which is the control; the ask arm on seed 1234 goes
  from **18 → 10 alive, 11 dead, 333 heaps, 5 448 s** to **18 → 23 alive, 0 dead, 164
  heaps, 914 s**, and seed 20260101's one newborn dies in the quiet arm and lives in
  the ask arm (a correlation on one birth, written as one). **Unit 5 stays open**: a
  curve that rises because the world changed is not yet demonstrated, the brake is
  still the pool of fertile women, and adoption still judges "the heap stood" rather
  than "the lee was worth the hours" — the next unit.
- Added (2026-12-08, session 126): **the band invents the heap it raises, and the
  ground answers a tile in bounded time.** Unit 4 closes. The deterministic proposer
  — the mind a world has when no model answers — reaches a `create` effect from a
  failing need: a body still warm enough to labour, in the open
  (`ground.shelter < BODY.SHELTER_MIN` 0.28) and in moving air
  (`ONTOLOGY.SHELTER_RAISE_WIND_MPS` 2) works out *raise the largest mass a pair of
  hands can raise on the narrowest footprint*, and the invention prompt offers the
  same heap beside the forage modifier. The record names nothing (no kind, no label,
  no object): what it is called is the world's to say. `Deliberator.maybeInvent`
  now asks the body **with a problem** and not the next one in a cursor (16 cold
  asks out of 2 878 with the cursor; 410 by problem), which is the difference
  between a band that never raised a heap and one that did: gateway off, seed 1234,
  **52 heaps standing at day 30 (17 holders), 104 at day 120 (14 holders)**. The
  measurement also found a cost defect and this session fixed it: the elevation
  field walked every act of the world per tile and folded the whole history into a
  signature per tile read, so the world got slower every day it lived and the
  120-day harness was abandoned past 900 s. Acts are now filed by the boxes they
  can reach (`actIndexOf`) and the signature by the list itself (a memo of a pure
  function on a list that is replaced, never mutated, as `poolAt` already was),
  proven to answer the full walk tile for tile: **30 days 77 s → 33 s, 120 days
  >900 s → 138 s**, 20 000 tile reads **1 697 ms at 200 acts → 143 ms**
  (`scripts/measure-act-index.ts`).
- Added (2026-12-08, session 125): **a heap digs the hole it was raised from, and
  is drawn where it stands.** The first half of unit 4 closes the two debts session
  124 declared. (1) *Physics*: a raised heap's per-tile ledger (`kg/(ρ·A)`) becomes
  the elevation field's fourth geometry, a **cut** — a take with no give. The tiles
  the matter came from are that much lower and no other tile rises (the matter is
  standing in the heap, not lying downhill), so matter is conserved on the tile
  lattice, the slope a body climbs and the air above the new height agree with the
  heap beside them, and a scrape near water can pool. A cut lays no earth (the dug
  meadow stays meadow, lower) and the map offers no "put this ground back" over it
  (the hand is refused `SHIFT_NOT_HAND`; putting it back would create the matter
  twice). `apps/server/src/sim.ts` appends the cut the tick a heap is finished,
  idempotently, and brings a legacy snapshot up to the record by reading it.
  (2) *Picture*: `apps/web/src/render/structureart.ts` bakes a dome-on-skirt 2D
  isometric sprite whose height is `heightM × BODY_PX_PER_M` (a 1.4 m heap stands a
  little under an adult), whose base is the footprint's projected diamond
  (`spanTiles × 64 × 32`), whose colour is `MATERIALS[material]` (the substance that
  gave most of its mass) and which is anchored on the south vertex it meets the
  ground at. `WorldEngine.setStructures` keeps the sprites across chunk streaming,
  y-sorts them on their southern tile (`DEPTH_LAYERS.rock`) and casts each one's
  shade with `objectShadowPose` from the same `skyAt` every stone and crown read; a
  heap that would hide the followed body fades. Nothing is authored: no building
  name, no cost table — the sprite reads the record's own quantities. Deferred and
  declared: inventing a `create` rule from a failing need is the second half of
  unit 4 and the next unit. Proof: the cut geometry/matter in
  `packages/world/test/ground.test.ts` and `structure.test.ts`, the sprite
  scale/anchor/shadow in `apps/web/test/structureart.test.ts`, the cut across a save
  and reload with the same digest in `apps/server/test/sim.test.ts`; green in CI
  (run in `MEASURE.md`).

- Added (2026-12-07, session 124): **matter can be raised.** Unit 3 of the
  real-world programme gives `create` — the interpreter's third operation — its
  first consumer: a rule whose effect is `{ op: 'create', record: 'structure',
  matterKg, spanTiles }` is now a thing a body can **do**. A body that holds such
  a record takes the errand on (`Body.raising`, state, in the snapshot and the
  digest), walks to the ground it can raise on and lifts the earth for the hours
  the mass costs (`KG_PER_MINUTE` 20, so 600 kg is half an hour and the 9 600 kg
  ceiling is a day); when the hours are paid the heap is in the world
  (`SimState.structures`, handed to the body layer by reference like the picks and
  the herds) and the chronicle records the act. Nothing is authored: there is no
  `hut`, no `wall`, no cost table. The **mass is taken, not conjured** — a ledger
  per tile, bounded by that tile's own `MaterialDef.massKgPerM3` (rock 1 800, peat
  600, snow 400 kg/m³) and by `TAKE_DEPTH_M` 0.3, so rock raises a heavier heap
  than peat and a heap of snow holds nothing; the **height is a heap's**, a cone
  on its own base (`3·V/A`) capped by the 35° angle of repose, so a narrow heavy
  heap stands higher than a broad one of the same mass; and the **lee is derived,
  not written** — `shelter = height / FULL_SHELTER_M` (2.2 m) falling off linearly
  over `REACH_TILES` (2), the *maximum* over the heaps standing there and never a
  sum, read through the same `LocalSense.shelter` a wood and a lee slope feed, so
  `metabolize` cuts the wind with it without knowing a structure exists. The
  ground refuses what physics refuses (`water`, `steep`, `no-matter`, `occupied`);
  a refused site is recorded as a **realisation of the rule** (`noteRaising` →
  `settleAdoption`, the same arithmetic a modifier window uses), so an idea that
  asks for a heap the planet cannot supply is rejected by the world and a body
  that never tries collects no evidence either way. The will gains the verb
  `build`, gated by the same `canRaise` the reflex layer uses (`no-rule`), and the
  prompt's closed list is now built from `INTENT_ACTIONS` so a verb cannot exist in
  one place and not the other. On screen: the World drawer's matter block (heaps,
  earth moved, tallest — quantities, never a name), a `build` badge with its own
  glyph, the chronicle kind *Matter raised* with a story in kilograms, metres and
  tiles, and the Codex card of a `create` record read as *raises N kg over M
  tiles*; both languages. The audit found and fixed **three defects by reading**:
  `startRaising` was called with the firing's kilogram count where a site belonged
  (a type error that would have refused to compile), the Codex card assumed every
  effect was a `consume` (a `create` would have rendered `undefined`), and a
  snapshot written before this unit had no `raising` key on its bodies
  (`normalizeBody` now defaults it and rejects a corrupt errand). CI found a
  fourth, which reading had not: the t=0 key list of `sim.test.ts` pins the shape
  of the state, and `structures` is now named there with the reason it is physical
  state — run 47944202918 was red on shard 3 for exactly that, run 47945497890 is
  the green one (**139 files / 1 442 tests**, 6 min 51 s). **Declared**
  (README §8): the take is a ledger and the elevation field is not lowered yet;
  the heap is not drawn as a sprite yet; a `create` rule proves the ground
  accepted the heap, not that its lee is worth the hours; the deterministic
  proposer does not yet propose a `create`. Pinned by
  `packages/world/test/structure.test.ts` (**8 groups, 14 cases**) and the
  save/reload case of `apps/server/test/sim.test.ts`.
- Added (2026-12-07, session 123): **the food chain has its second link.** The
  biosphere was half a biosphere — the flora grew and the band ate it, and nothing
  else existed: no grazing, no prey, no predator, no animal on the map. Unit 2 of
  the real-world programme gives it consumers: **11 species in two guilds** over
  7 body plans, each with a climate and productivity envelope, founded per
  territory cell (24 tiles) by that cell's own temperature, moisture and ground
  cover — so no herd stands where its climate forbids it, and none on water, ice or
  a bare summit. A herd **grazes** the ground cover a body also forages, and the
  same `grazeLoss` draws the plants of a tile down, so the meadow a herd is on is
  thinner for the eyes *and* for the hands; it is **small game** (a hare ≈ 3 150
  kcal, taken at 0.004 per gathering act, the herd smaller by exactly the animals
  that left and regrown in 90 days) and **danger** (fear within 14 tiles, a bite,
  a charge from a disturbed boar or bison); and it is **perceived**, entering
  `LocalSense`, the sense rank and the single `workable` predicate, so a body will
  walk to thin ground that has small game on it. Nothing about the population is
  stored: a herd is a pure function of the seed, its cell and the minute
  (`herdAt`), and only what the band took is state (`FaunaMark`), so the world
  stays infinite and a replay draws the same animals at the same minute. On screen:
  a new painter per body plan, 8 directions, three views, a four-frame walk, the
  animal's own plan-view shadow and `BODY_PX_PER_M` scale (`faunaart.ts` + the
  fauna layer of `render/world.ts`), never a smaller animal, never a runtime 3D.
  The audit fixed **six defects** found by reading: `herdsNear` missing the herd
  across a cell edge, `gameAt` promising a whole herd where one animal is on offer,
  `takeOf` recording 60 % missing while taking the last animal, a painter called
  with a number where a view belonged, a canvas never cleared between poses, and a
  danger path with magic numbers; `workable` is now one predicate and three test
  suites say explicitly which ground they mean. CI then found **four more**
  (the herd-land lookup handed bare, `home.test.ts` blind to the game, a rank
  weighing meat and grass in two currencies — now one, `WORTH_HUNT_KCAL` — and a
  `reproduction.test.ts` that conceived at day 110), and the fourth exposed a real
  defect: **`stepBodies` stepped a slice of any length as one step**, so a caller
  handing it ten minutes got one decision and one movement per ten minutes. The
  cut now lives in `stepBodies` (any slice longer than `BODY.MAX_STEP_MINUTES` is
  walked in pieces), so a slice is a length of simulated time and never a knob of
  the caller — the day-110 band is now the day-21–25 one of the tick.
- Measured (2026-12-07, session 122): **the band is not broken — it is small
  because the band is small.** Unit 1 of the real-world programme, run on CI:
  three seeds × 1 000 simulated days, gateway off. **No extinction**, **10
  conceptions and 10 births**, **3 deaths, all hypothermia** (reserves 0.41–0.50,
  no starvation, no thirst), the band growing **+2 / +4 / +1** people. The brake
  is the **pool**: the band holds 2–5 adult women at t=0, a birth costs a woman
  280 days of gestation + 730 days of lactational amenorrhoea ≈ 2.8 years, and the
  pool is empty at every sample after the first births — so `withMan ≈ 0` is a
  sampling of a 1.5-day window over an empty pool, not a mating defect (the one
  sample with an open pool had `withMan` 1, and that seed's first 100 days
  produced 4 conceptions). **Verdict: equilibrium, not a bug.** No fertility
  constant was touched. The harness was extended (age bands on deaths, store
  stress, `conceived`, `adultWomen`/`fertileWomen`) and its lying `everBorn`
  label fixed; the run is a dispatch-only CI workflow, never a local one.
- Documented (2026-12-07, session 121): **one real-world programme instead of two
  overlapping roadmaps.** Session 120's five steps and session 119's list numbered
  the construction unit differently, so a reader had to reconcile them by hand.
  `project_vision.md` §"The real-world programme (canonical, 2026-12-07)" now holds
  the single ordered plan: five units (demography measurement → fauna → build verb
  + `Structure` → visible and invented → growth as evidence), each with the files
  it touches, the observable proof it owes, the milestone it belongs to and the
  anti-pattern that would falsify it (fauna shipped as decoration, building shipped
  as content, invention shipped as a cutscene, growth shipped as a dial), plus the
  explicit prohibition on fertility dials and on objectives/scores. The two older
  roadmaps and README §1 point at it. No code, no run, no measurement: the audits
  re-run are cap 636, sandbox 473 and fauna 8 raw hits, all annotated in
  `MEASURE.md`, and the demography verdict remains the next session's work.
- Documented (2026-12-07, session 120): **the roadmap for a real world.** The
  owner named three things in the deployed world — the band does not grow, nothing
  is built, and there are no animals at all — and they were audited against the
  code and written down as one ordered cycle instead of three wishes: **measure**
  the demography, then give the biosphere a **consumer** (fauna: a physical species
  with a climate envelope, a herd that grazes the flora a body eats and is food and
  danger, derived from the seed with only its change in the state, drawn at true
  scale in the 2D isometric world), then give `create`/`bind` a **build** verb and
  a `Structure` record, then let the ontology **invent** the thing, then read
  growth as **evidence**. Binding decisions: fauna is biology, not culture (the
  *word* is the world's); fauna is simulated, never decoration; the animal
  population is derived and only what the world changed is state; no cap; the S0
  *minimal flora/fauna* clause stays a **declared** debt until the fauna unit
  closes it. No code, no run and no measurement this session — `MEASURE.md` records
  the static audit and the numbers still owed.
- Added (2026-12-07, session 119): **a place can split, so the world can hold
  more than one.** Until now a ground that failed moved the whole place, so a
  world could only ever hold one place at a time — a band too big for its ground
  had nowhere to send its hungry, only to walk all of itself elsewhere. A place
  whose ground is failing only *some* of its mouths now sends those and keeps the
  old ground open: the hungry holders, the body that walked the errand and the
  children of those who go take the new ground (`comersTo`), the fed stay on the
  ground still feeding them, and the world holds two places at once (`openCamps`,
  `currentCamp`, `campOf`; every open place regarded on its own clock). A spent
  ground still moves everybody. A reload gives each body back the ground its own
  `campId` names instead of collapsing the world onto the last open camp. A
  hunger strain over 18 holders measured on the real runtime: **10 moved, 8
  stayed, 2 places open** — and the split survives the save.
- Added (2026-12-07, session 118): **the world can tell its keeper that something
  is wrong.** The durable copy of the world had been failing visibly and silently:
  `/api/status` carried `lastError` and every refusal was a log line, but nobody
  was told, and the constitution's one channel for it — an admin alert through the
  MCP gateway — did not exist. `packages/mcp` is now the client the constitution
  asked for (streamable HTTP over JSON-RPC 2.0: `initialize` +
  `notifications/initialized`, `Mcp-Session-Id`, JSON **or** `text/event-stream`
  answers, `tools/list`, `tools/call`), with the guards that make an optional exit
  safe: a local **allowlist** checked *before* the wire, a timeout, a retry budget
  that applies to **reads only** (an act is sent once — a dropped connection may
  already have delivered it), a **circuit breaker** with half-open re-entry (two
  answers to close), a cache for facts and never for acts, and failures returned
  **as values** so every caller keeps its deterministic fallback. The server builds
  it only when `MCP_ENABLED=1`, hands it the backup's warnings through
  `AdminAlerts` (a queue pushed synchronously by the save clock and flushed by a
  clock of its own — **no MCP call in the tick**), publishes its health in
  `/api/status`, and Admin → Diagnostics shows it. With the gateway off the client
  is never constructed and the game is identical. The backup now says an episode
  **once** when the cloud starts refusing (`[backup] the durable copy is failing:
  …`) and once when it comes back, and every line passes `redact` on the way in, so
  no URL credential, bearer token or `token=…` pair can leave the machine.
- Added (2026-12-07, session 117): **a mind can ask for a meal to be picked for
  the person it named.** Sessions 114–115 gave the will a `share` that names a
  person, but the gift could only come out of the giver's own store: an order to a
  body with nothing above its own floor died at `hasSomethingToGive`, and a gift
  always cost the giver its reserve. A `share` may now carry `"pick": true`: the
  body walks to a patch, keeps part of the handful in its hands for that person
  (`Body.handFor` — the name on the hands, runtime state in the snapshot and the
  digest), carries it to them and hands it over, so what reaches the mouth is
  fresh matter and the store is never opened. The named person is walked to first
  (within `HAND_SEEK_TILES`) and paid before any creditor's account; the name is
  dropped the moment the person is dead, recovered or the hands are empty, so a
  name can never hold a meal hostage, and one pair of hands carries one person's
  meal. Measuring it found and closed two defects: the post-step hand pass cleared
  the name on the first step (the hands are still empty while the body gathers, so
  the handful was kept for nobody — 3 of 3 errands delivered nothing) and a reflex
  dividing the handful at the patch left nothing for the person the mind had named.
  Measured (60 days, gateway off, Node 24, harness asking one body an hour):
  seed 1234 → **35 offers, 2 meals picked (173 kcal), both to the named person, 0
  to a wrong mouth**; the store control on the same seed → 7 gifts (2 413 kcal), 7
  named mouths. **No survival gain is claimed**: 17 living and one hypothermia
  death against 18 and none for the store run.
- Added (2026-12-07, session 116): **a carried meal is taken to the one it is
  owed. Session 113 gave a debtor's hands a store, but nothing made the carrier
  *go* to the creditor: the meal was handed over only where a forage or a meeting
  happened to bring the two together, so an account with somebody standing across
  the band waited in the hands until chance. A body that owes, is not itself
  failing and has nothing more urgent on it now turns its walk toward the one it
  owes (`'repay'`, a body reflex like mourning — no mind needed, and no new store:
  the payment is still the post-step hand pass through `exchange`), re-reading the
  creditor's position each step. The radius is `HAND_SEEK_TILES` (24): beyond it
  the meal waits in the hands exactly as before, because a bandmate who has gone
  far is not a reason to abandon the ground a body lives on, and a creditor dead,
  gone, no longer owed or a carrier under the floor all end the errand. On screen
  the walk has a badge, a sheet label, an inhabitants verb and a chronicle verb in
  both languages. Measured (30 days, gateway off, Node 24, the **same seeds with
  `--noseek`**): seed 1234 → **17 bodies walked a meal to a creditor**, the
  standing debt **636 → 353 kcal**, the fullest hands **415 → 373 kcal**; seed 7 →
  2 walking, debt 0 → 22 kcal on 6 carried meals against 4. **No survival gain is
  claimed** — the walk costs the band (17 living and one hypothermia death against
  18 and none on seed 1234, minimum energy 0.836 against 0.850): what the unit
  buys is that an account no longer waits for a coincidence.
- Added (2026-12-07, session 115): **a mind names the person to feed, not the
  place they stand.** Session 114 gave the will a `share` verb, but it named a
  *place*: the observation reported distance, posture, kin and a cry and never the
  condition of a body, so a mind could not tell hunger from closeness and the
  choice of *whom* belonged to a reflex. The observation now reads **every visible
  person's condition** (`energy`, `water`, `warmth`, `health`, `injury`, `failing`)
  from the same body the world steps — `null` for somebody only heard, because a
  cry carries and a body does not — and a `share` may name one of them (`of`),
  refused as `unknown-person` when the observation never carried that id. The body
  follows that person (`Body.shareOf`, state and digest), re-reads their position
  each step, and gives the meal **to them and to nobody else**: a named person
  already fed receives nothing, and one who is gone ends the errand instead of
  becoming a gift to whoever stands at the old place. The three limits stay the
  body's (the giver not failing, the named one failing, the giver's own floor).
  Measuring it found a second defect and closed it: an agreement written on the
  same turn **replaced a member's own live order** (`applyCollective`), so a body
  walking to feed a person it had named never handed anything over; the group now
  keeps a member that already holds an order of its own, exactly as `carry.ts`
  already did for carried orders. Measured (20 days, gateway off, Node 24, a
  harness asking one body an hour): **12 offers, 5 meals handed to the person the
  mind named (2 000 kcal), 0 wrong mouths**; seed 1234 → 4 meals to the named
  person, seed 99 → 1, seeds 42 and 7 → none offered (nothing failing in sight).
  **No survival gain is claimed** (seed 1234's minimum energy is slightly lower
  with the mechanism, seed 99's 0.071 higher): what is proven is the aim.
- Added (2026-12-06, session 114): **a mind can ask for a meal to be given.**
  Matter changed hands only when a reflex found somebody failing at the patch
  somebody was picking (`handOver`) or when a debt travelled in the hands
  (session 113): the body could give, and no mind could ask it to. That was the
  last place at S4 where §"if a behaviour can be decided by the AI, it must be"
  was unmet, and it is closed. The will's closed vocabulary has **`share`**, it
  names the place of the person to be fed (a share with nowhere to go is refused
  as `no-place`), and the body walks there and hands over part of its own store:
  at most `SHARE_MAX_KCAL` per order, only what it holds above
  `SHARE_RECEIVER_BELOW` of its own capacity, only to a body that is failing, and
  through `exchange`, so the account moves on both bonds as the matter does —
  what leaves one store is what arrives in the other, and a gift can settle a
  debt because that is the same act. The order is spent at the handover
  (`intent = null`): one sentence is one meal, never a standing tap. A group is
  never asked for it (`COLLECTIVE_ACTIONS` is the same list minus `share`,
  refused as `not-a-group-act`), and the collective prompt now **reads that
  array** instead of a hand-kept list, so the prompt and the validator cannot
  drift apart. On screen the act has a badge (a hand holding a morsel), a sheet
  label and a chronicle verb, in both languages. Measured (20 days, gateway off,
  Node 24, a harness asking one body per hour to carry a meal to the emptiest
  body it could see, against the same seed untouched): seed 1234 → **17 of 480
  hours with somebody failing within sight of a body with something to spare, 5
  meals given from a store (1 475 kcal), the debt standing 107 → 46 kcal, mean
  energy 0.775 → 0.811**; seed 42 → nobody ever failing in sight, **0 gifts**
  (the negative control); seed 7 → 1 hour, 1 meal (259 kcal), the debt 5 → 2,
  mean energy 0.971 → 0.931 and the spread 0.072 → 0.164 — the giver eats less,
  which is the honest shape of a gift. **No survival gain is claimed**: on these
  seeds nobody was going under. Pinned by `apps/server/test/will-share.test.ts`
  (8, including the proof that with no mind answering this path never fires).
  Still open: the will names a *place* and the body layer feeds the emptiest
  mouth standing there; **reading another body's condition in the observation**,
  so that a mind can recognise hunger at a distance instead of aiming at a place,
  is the next step and is declared in README §8.

- Added (2026-12-06, session 113): **a meal can be carried, so a debt can be paid
  away from the patch it grew on.** A body that owes somebody a meal could only
  settle the account at the instant it happened to pick food within reach of the
  creditor, because a share was a division of a handful and nothing left the
  patch. Now a picker that owes somebody and is not itself failing keeps **part of
  the handful in its hands** (`Body.handKcal`, a store beside the stomach, in the
  snapshot and in the digest), and hands it over wherever the two actually meet:
  at most what is still owed, at most `HAND_KEEP_FRACTION` of the handful, never
  more than `HAND_KCAL_MAX`, `SHARE_MAX_KCAL` per step and never past the
  creditor's room. The payment moves through `exchange`, so what cancels the
  account is exactly the matter that reached the mouth; the hands are eaten when
  a carrier falls under `SHARE_RECEIVER_BELOW` or owes nobody living, and death
  empties them. Measured (30 days, gateway off, Node 24, carrying on vs off):
  seed 1234 → **162 meals handed over from hands (15 669 kcal), 17 carriers (the
  fullest hands 415 kcal), debt standing 636 kcal against 5 574 without
  carrying** (12 of 18 bodies still owing a meal against 16); seed 7 → 4 carried
  (338 kcal, 3 carriers), debt **0 against 47** (0 debtors against 1); demography
  unchanged in kind (18 living and no deaths on either run; mean energy 0.946 on
  / 0.950 off on seed 1234, 0.965 / 0.978 on seed 7). Pinned by
  `packages/world/test/hand.test.ts` (14). **No survival gain is claimed**: on
  these seeds the band is well fed, and the unit's value is that an account can
  now be paid.

- Added (2026-12-06, session 112): **standing is how many people followed, not how
  many times.** Session 111 counted follow-*events* and credited a carrier the
  moment an order was handed out, so 13–17 of 18 adults held standing by day 20
  and "a leader everybody has" was nobody. `Standing` is now the **set of distinct
  people** who took a body's lead (`lead.ts`), one entry per person with the minute
  it last fell in, sorted by id so two runs hash the same record; a person who
  follows ten times is one follower. A carrier is credited only after the band has
  acted and only when the follower **actually adopted** the order's action and
  place on its own step — being handed an order is not following it — and the
  intent is marked so one person stays one follower. A dead follower is dropped at
  the next pass instead of counting for a month. A snapshot with the old
  `{ follows, lastAt }` is not turned into a headcount it never took: it starts
  empty (`normalizeBody`). Measured (20 days, gateway off, Node 24, 3 seeds): day-20
  distinct-follower count crosses `MIN_FOLLOWS` for **11 of 18** (seed 1234, 4 of 8
  divided groups led, 2 leaders), **4 of 18** (seed 42) and **6 of 18** (seed 7),
  against 13–17 before; the seed-1234 distribution is `[11, 8, 6, 5, 5, 5, 5, 5, 5,
  4, 4, 2, 2, 2, 1, 1, 0, 0]`. Pinned by `packages/world/test/lead.test.ts` (17) and
  `apps/server/test/lead.test.ts` (4, including "counts people, never events and
  never the body itself" over four simulated days). The honest limit, written
  rather than hidden: a small, tightly connected band still gives most adults
  *some* standing; what discriminates is the relative order and the threshold.

- Added (2026-12-06, session 111): **a leader is a body others followed, and it is
  counted, never declared.** The fallback of an agreement with no language was a
  majority — and a majority is nobody: it said what most of a group's own bodies
  were about to do, not *who* the group was following. The carried order
  (`carry.ts`) already hands a decision to the hands that see it happen; each hand
  that falls in with a body's placed order now adds to **that body's standing**
  (`lead.ts`), a count of the hands that took its lead and the minute of the last
  one, forgotten in `LEADER.FORGET_DAYS` (30 simulated days) of silence exactly
  like a practice. When a group convenes and **no mind answered**, its
  highest-standing living member — at least `LEADER.MIN_FOLLOWS` (3), with a
  *placed* answer that differs from the majority's — has **its own reflex carried
  for everyone** instead of the majority's, and the chronicle records who was
  followed (`ledBy`, `ledFollows`). No chief, no rank, no election, no title on a
  body: it is a shape a decision grows and loses, never a role anybody is given,
  and a model's answer still wins over any leader. Measured (20 days, gateway off,
  Node 24): seed 1234 → **6 of 8 divided groups followed one of their own**
  (`ledOfDivided` 0.75), 6 distinct bodies followed, mean standing 10.17; seeds 42
  and 7 had no divided group to lead and correctly kept the majority. Pinned by
  `packages/world/test/lead.test.ts` (14) and `apps/server/test/lead.test.ts` (3,
  through the real deliberator: the leader's placed answer replaces the majority
  and the event names it; no followership falls back to majority; the same state
  twice follows the same body, so it is not a race). The standing proxy counts
  adoptions, not distinct followers — a caveat written down in project_vision and
  MEASURE, not hidden.

- Added (2026-12-06, session 110): **the will is read from the record, not
  from the window.** The runtime keeps only the tail of `decision_journal`
  (`WORLD.JOURNAL_TAIL_ENTRIES`, 128), and `/api/admin/will` read that array: after
  128 entries the first deliberations a world ever used were unreachable, and the
  panel could not tell a window from the record. The route now answers one bounded
  page (`WILL_PAGE_ROWS`, 25, max 100) of the table through a keyset cursor on
  `seq` (`?before=`, exclusive), with the record's own length, an exact `hasMore`
  and the in-memory window stated beside them, and it merges the live head (the
  entries a save has not written yet) so the panel is never stale between saves.
  The admin panel walks older pages with `apps/web/src/ui/willpages.ts`: rows
  deduped by `seq`, a refresh keeps what the reader scrolled to. Pinned by
  `apps/server/test/journal.test.ts` (300 entries saved, window cut to 128, the
  walk reaches `seq` 0 in 30 pages and repeats nothing) and
  `apps/web/test/willpages.test.ts`.

- Added (2026-12-05, session 109): **the chronicle can be read backwards.** The
  drawer showed the last screenful and called it the history: `/api/chronicle`
  answered `SELECT * FROM events … ORDER BY id DESC LIMIT ?`, so the world's
  past stopped at row 500 and the UI asked it for 100, and the kind filter was
  applied to whatever had already been loaded — a filter of a page, not of the
  record. A page is a *view* and the table is the record, so the record is now
  what gets asked: a keyset cursor (`?before=`, the oldest row shown, exclusive)
  through `Store.pageEvents`, the filter answered by the whole record
  (`countEvents(worldId, kind)`), `total` and `hasMore` from the store, and a
  "Load older" control at the bottom of the list; two indexes
  (`events_world_id`, `events_world_kind_id`) so a page reads an index range
  instead of sorting the world's history. The count beside the list is the
  record's own length, not the rows on screen. Pinned by
  `apps/server/test/chronicle.test.ts` and `apps/web/test/chroniclepages.test.ts`
  and proven by `scripts/chronicle-check.mjs`, which idles its own world until it
  has written more than a page — 134 rows in 1.8 simulated days, no player action
  — and then walks it back to the first row.

- Fixed (2026-12-05, session 108): **a boot is not the age of the world.** The
  deployed `game-server` was in an OOM restart loop — 259 restarts, `oom=true`,
  exit 137, a process that listened and died ~45 s later — because `createRuntime`
  read the **whole** decision journal into memory and hashed it again at every
  boot: **12 967 entries, 276 MB of JSON, the largest entry 231 661 B**, on top of
  a 9.96 MB hot state, inside a 1.28 GB cgroup (`memory.peak` 1.317 GB, anon
  932 MB). A runtime now holds only the **tail** (`WORLD.JOURNAL_TAIL_ENTRIES`,
  128), the hash of the rest is folded straight from the table in pages of 64
  rows, and a save appends only what the world produced since it was opened and
  cuts the array back to the tail — so memory is a function of the window and
  never of the world's age. The table is the record and no entry is deleted: the
  panels read `journalTotal(rt)` (12 967, not 128) and the digest still covers
  every entry. While auditing, a **pre-existing determinism bug** fell out: a
  `world.reset` emptied the table but not `journalSaved`/`journalHash`, so the
  running world's digest changed the moment the process reopened — the reset now
  restarts the journal bookkeeping with the table (`resetJournal`), with a test
  that compares a reset runtime with its own reboot.
- Fixed (2026-12-03, session 107): **a biome border is a band of ground, not a
  ruled line.** Biome classification is a cascade of thresholds on temperature,
  moisture, height and slope, so two neighbouring tiles a hundredth of a degree
  apart can be two biomes, and the map painted the whole difference of their
  ground palettes on the one lattice line between them — **43.4 luma** where the
  meadow meets the rainforest on the seed a new world is given. The chunk's
  block pass now derives `Tile.ecotone` (the surrounding biome that is most
  numerous in the tile's 3 × 3 window, with its share of that window) over the
  same one-tile halo the relief uses, so a chunk edge sees the same nine world
  positions; the renderer lays that neighbour's ground sprite over the tile's own
  at that share, under the same tint, and the strategic band mixes the same
  colours into its texels. The *labels* are untouched — what grows, what a body
  forages and what a fire crosses are the same tiles as before: the field is the
  drawing's, like the low-passed relief. Measured on chunk `(-120,-23)` of that
  seed: **47 boundary pairs, the worst step the eye sees 0.25 of the palette
  difference (43.4 → 10.8 luma), 12 tiles now in the band**, the interior of
  every biome identical to before (`900/900` tiles with no ecotone), and the
  chunk-edge band continuous across the seam (60 tile pairs checked, 8 mixed on
  both sides). The overview band moved with it (29 128 texels, 10.2 % of the
  chunk's ground, max 77 summed RGB), because a strategic map that drew a ruled
  line while the play band drew a gradient would be the same world contradicted
  by its own picture. Screenshots at the boundary, 1× and 2×, night and 390×844:
  `docs/verification/s107-ecotone-{before,after}-1x-1600.png`,
  `s107-ecotone-after-2x-1200.png`, `s107-ecotone-night-1x-1600.png`,
  `s107-ecotone-mobile-390.png`. Declared debt: at 2× the three-tile band still
  shows its alpha steps as tile-shaped diamonds; the feathered atlas variant is
  the next art unit (README §8).
- Added (2026-12-03, session 106): **Home goes where the people are.** The spawn
  is a fact of the generation and the band walks away from it, so the Home
  button returned the player to an empty meadow. The engine now groups the
  living bodies of every tick into anchors — a 24-tile grid of cells united
  8-way, each anchored on the body nearest the group's centroid, sorted by
  population (`peopleAnchors`, pure and total) — and Home goes to the first
  one, falling back to the spawn only when nobody is alive. When a band has
  split, a second control in the camera bar cycles the groups, keeping the
  player's zoom; with one group it is not drawn. The minimap marks the groups
  (the crowd with the gold diamond the spawn used to wear) and the Home key is
  the Home button. Nothing is stored: an anchor is a way of looking at
  positions the tick already carries, never a "main camp" and never a change to
  the world's spawn.
- Fixed (2026-12-03, session 105): **a phone opens at the zoom the table
  promises.** `DEFAULT_ZOOM` was documented as *1× on the desk, 0.75× on a phone
  (390×844)*, but `WorldEngine` set `this.zoom = DEFAULT_ZOOM` — 1× — on every
  surface, so the first frame of a 390 px screen showed six tiles across and the
  zoom readout said **100 %**. `defaultZoomFor(width)` (`iso.ts`) now answers the
  documented pair from one constant (`MOBILE_BREAKPOINT_PX` 620, also read by the
  compact layout in `App.tsx`/`NpcChat`, the world menu and the ground editor — all
  of them, and `iso.test.ts` pins 390 → 0.75 / 620 → 0.75 / 621 → 1 / 1600 → 1 plus the
  48 px body at 0.75×. Measured on the preview at the spawn, same seed, camera and
  clock: the mobile frame's readout **100 % → 75 %**, eight and a half tiles
  across instead of six, and the desktop frame still 100 %. In the same session
  the oldest declared ground debt was re-tested and **closed as not a defect**
  (README §8): the stripes are the sum of relief light, `Tile.tone` and texture,
  none of which alone draws the diamond, so no texture rewrite was made. What the
  audit did find is the real next art unit: a **29-luma palette step at a biome
  boundary**, an ecotone with no blend.
- Fixed (2026-12-02, session 104): **the meadow stopped reading as a hedge maze.**
  Four separate lines of code were all making the same mistake — reading the
  *step of a terrace* as the *slope of a hill*: the light was cast with each
  tile's own gradient; it was hardened by a `clamp(…, 0.74, 1)` whose edge is a
  contour line drawn in brightness; its vector carried the shadow's half-turn, so
  every hill was lit from the side opposite its shadow; and the ground's base
  tone, before any sun, read `Tile.slope` with the same clamp. A fifth line was
  the bake: the ground texture shifted its palette by a *ten-step* variant tone
  and switched 14 % straw on at a variant boundary — a contour map of a
  quantised field. Now the light, the base shading and the dryness read the
  low-passed relief (`Tile.reliefX/Y`, a 3×3 block computed in the chunk's halo
  so no seam opens), the responses are soft (`tanh`) and the warmth of dry ground
  is a continuous multiplier (`Tile.dry`): `HILLSHADE_RANGE` 0.09,
  `HILLSHADE_SOFTNESS` 1.4 m/tile, `GROUND_SLOPE_SHADE` 0.1,
  `GROUND_SLOPE_SOFTNESS` 8.33. Measured on the spawn view at 15:21 (same seed,
  camera and clock, `docs/verification/s104-meadow-before-1600.png` →
  `s104-meadow-after-1600.png`), on flat 8 × 8 blocks of ground: the step between
  neighbours falls **p90 4.05 → 2.30 luma** and **p99 12.81 → 7.97**, the tone
  spread falls 52.9 → 34.1, and the relief runs *across* the field instead of
  tracing its steps. Nothing of the simulation moved: `gradX/Y` — which the walk
  and the fire read — are untouched, and the state digest of a seed is unchanged.
  What still shows on a dry prairie is the per-tile canvas itself, proven by two
  controls to be the bake and not the light, and declared in README §8.
- Fixed (2026-12-02, session 103): **the cloud keeps three copies, and its
  housekeeping is final.** The alias a cold boot reads first (`world.db.gz`) is
  deleted and copied again on every snapshot because Drive has no unique names —
  and Drive's delete only moves to the trash, which counts against the account.
  Fifteen-minute snapshots therefore put one whole database in the bin every
  quarter of an hour: **912 objects and 5.679 GB of a 15 GB Drive**, the account
  answering `403 storageQuotaExceeded` and the uploads stopped. `Backup.del` now
  asks rclone `--drive-use-trash=false` (only on a `gdrive:`/`drive:` remote — the
  flag does not exist elsewhere), and `BACKUP_KEEP_HISTORY` defaults to **3** and
  is **clamped to `WORLD.SNAPSHOT_HISTORY_MAX` (3)** in the constructor, so an
  environment still saying 24 is refused. The cloud was cleaned the same day:
  `history/` 10 pairs → the 3 newest, 4 orphan memory snapshots deleted, **914
  trashed objects emptied** — `Used 5.751 GiB → 299.6 MiB`, `Trashed 5.290 GiB →
  0 B`, uploads resumed.
- Added (2026-12-02, session 102): **a debt can be paid.** Session 100 gave the
  world an exchange — a handful divided at the patch between a picker and a body
  that is failing — and the record it wrote could only grow: the eater remembered
  the kcal, the giver remembered nothing, and "reciprocity" was a word without a
  mechanism. Now the account has two sides (`relation.ts`, `exchange`): the matter
  a body hands to somebody it already owes leaves **its** debt first and only what
  is left becomes the eater's, so `paid + owed === kcal` and a meal pays a meal
  back. A body this one owes is also a mouth earlier than a stranger
  (`SHARE_CREDITOR_BELOW` 0.45, the body layer's own hunger) — but never ahead of
  a hungrier body, and above the failing threshold it is paid **at most what is
  owed**, and only by a picker that is not itself failing: a debt buys a place in
  the queue, not a gift and not a claim on a hungry body. The design was measured
  before it was built and the first one was wrong: a preference *among* failing
  candidates fires 5 times in 34 shares, so the door was the eligibility of the
  single candidate (7.1 % of a debtor's foraging minutes stand a creditor in
  reach). Measured, 30 days, seed 1234, gateway off: **192 shares and 76 meals
  that paid a debt (7 009 kcal) against 168 and 29 (2 785 kcal) with the claim
  removed**, the debt standing in the world **11 935 → 5 487 kcal**, the energy
  spread 0.056 → 0.048 — and **no survival gain claimed**: the same seed ends
  with 15 alive instead of 17, the two extra dead being 48-year-olds lost to cold
  (feeding changes whom a body trusts; trust changes whom it huddles with). 400
  days, no extinction on either seed: seed 1234 15 alive at day 200 and 1 birth
  against 17 and 2 without the claim; seed 7 18 alive, no deaths, 3 pregnant. The
  sheet now shows both sides of the account (`kcal owed`, `kcal owed to it`) and
  the chronicle tells a repayment as one.

- Changed (2026-12-02, session 101): **the build leaves the house.** Nothing of
  ours compiles, tests or packages the project any more: every push runs the whole
  verification in GitHub CI (typecheck, the suite on four shards, the two bundles,
  the two `linux/amd64` images and their boot check) and a green run on `main`
  publishes them to GHCR as `sha-<commit>`, moving `:latest` onto that commit only
  after both images exist. The game host runs `ghcr.io/blastbeng/ai-society-game-*:latest`
  with `pull_policy: always`; `scripts/deploy.sh` waits for the immutable tag,
  pulls, compares `org.opencontainers.image.revision` with its own `HEAD` before
  *and* after the restart, and refuses to leave a stack running that is not this
  commit. `build.sh`, `deploy-remote.sh` and `test-unit.sh` are deleted with the
  x86 build host they existed for. Found on the way, because CI now runs the suite
  on the container's own Node major: the two red digest suites of session 100 were
  never a Node artefact — `normalizeBond` rebuilt a bond in a fixed field order
  while the runtime appended a clock at the end, so a state and its own snapshot
  hashed differently over an identical world. Fixed, with a test that reloads a
  world and compares the two JSON strings byte for byte.
- Added (2026-12-02, session 100): **a meal is divided where it was picked.**
  The world had no exchange between two adults: milk was the only matter that
  moved, and a child is not a peer. The obvious design — a gatherer hands on its
  surplus — was measured first and was **false**: a forage yields a mean 342 kcal,
  bodies eat to the brim, and 6 simulated days produced **0** meals with a
  surplus. What exists is a failing body beside one that is picking, so the share
  happens at the handful: `handOver` gives up to half of it (max 400 kcal) to the
  emptiest store within 2.6 tiles that is under 30 % and has room, and the picker
  eats the rest — conserved to the calorie, nothing carried, nothing created. The
  eater's bond records the kcal and the trust (`fedBy`), the chronicle says one
  line per pair per four hours, and `normalizeBond` now keeps the clocks session
  99 added (they were being dropped at every reload). Measured, 30 days, gateway
  off: seed 1234 → **166 shares, 18 327 kcal (35.9 per body-day), 16 of 17
  bodies owing a meal**; seed 7 → 3 shares. Honest about what it is not: no
  survival gain on these seeds (one hypothermia death with, none without).

- Added (2026-11-22, session 89): **the band has a place, and it can leave it.**
  Session 51 pinned the band and said why: *"give the band a place that belongs to
  the group; then the band can travel, and it can travel together."* The place is
  now a record of the simulation (`packages/world/src/camp.ts`): ground, minute
  taken, minute left — no name, no kind, no leader, because who is on it is read
  off the bodies. A place is **held** while the ground feeds it and is **let go**
  when it does not: the ground is read hourly, and when a quarter of the holders
  are hungry (half a day of patience) or the ground is eaten down past
  `SPENT_PICKED` (three days of patience) the band sends one adult to look, on
  rings from 26 to 100 tiles out, and takes the first ground that is dry,
  watered, fresh and feeds better than the one they stand on. Nobody is
  teleported: the walker walks, and on arrival the place is taken and every holder
  is rehomed — *that* is "the band moves together". Measured on the shipped
  runtime: a band of 18 on the spawn ground eats it to `picked 0.35` in 20 days
  and **never leaves** (`places 1`, energy 0.867, 209 tiles walked per body a
  day); the same band over 200 days holds the same place (`picked 0.27`, no
  deaths) — the world says *stay*. At 60 bodies on the same seed and ground it
  says the opposite: **13 places taken, 12 moves, 24.2 tiles of drift in 60 days,
  all 55 living holders on the current ground**, energy 0.802 — a band that
  outgrew its ground walks, and it walks together. Three defects were found and
  fixed on the way, all of the same family — a number that looked right and was
  measuring the wrong thing: the hourly look was a `tick % 60` on a clock that
  advances in hundredths of a minute, so the ground was never read at all; the
  water of a place was sampled on a 8-tile disc for a bank, so the spawn read
  *dry* while bodies drank there (it now asks `BodyWorld.waterPath`, the same
  flood the bodies use); and "spent" was the absolute food standing on the ground,
  which declared a band's sustainably grazed ground exhausted (it is now the share
  the band has actually eaten). 11 tests in `packages/world/test/camp.test.ts`, 4
  in `apps/server/test/camp.test.ts` (born on a place; the place survives the save
  with the same digest; a spent ground sends a body, the ground is taken, every
  holder is rehomed). In the Codex, **Places** lists the grounds held and left
  with their world dates and a *hold ground* button that centres the map on them.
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
  Screenshots this session were produced on the x86 build host (see *Host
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
  (screenshots in MEASURE.md). Still open, declared: the **vertical faces** of a moved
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
  declared in README.md §8). Bodies that stand within reach of each other with the same need
  failing are a group: they are asked one question outside the tick, a validated
  answer binds every member as one intention (`sharedBy`), and with no model the
  group does what most of its own reflexes were about to do. An agreement changes
  *where* a body goes, never *what* it wants — measured over 30 simulated days:
  194 and 117 groups, 7.2 and 4.8 minds per decision, 28 % of them about to do
  something else, 9–11 tiles from where their own legs would have taken them
  (`npx tsx scripts/measure-collective.ts`). The same session measured the S3 gate
  over 20 000 simulated days on two seeds (1 363 and 1 402 copies, 25 and 19
  rediscoveries) and found that the band does not survive that long — README.md §8.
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

## Session by session

### 2026-12-10, session 146 — the lee is proposed from the heat the air has taken, against the
heap's own labour

**What was wrong.** Session 140 left one item declared in §8: the raising condition was
**seed-fragile**, because it fired only when a body was *cold at the instant the world asked
it* — `failingNeedOf` returning `body.coreC` on the failing side of the store, at the moment of
a turn. On seed 7 the condition never came in **1 000 days** (`lee` 4 kcal) and the band lived
exactly as in the quiet arm, so the mechanism was indistinguishable from there being no answer
at all.

**Why it was the wrong question, measured.** Over 40 simulated days on seed 1234 the band is
**cold-failing in 1.05 % of its body-minutes**, while the moving air takes a mean **279
kcal/day from each body** (`dryAt(windEff)` against `dryAt(0)`). The two numbers are not the
same quantity: a naked body defends its core by vasoconstriction and shivering and pays for the
wind **in fuel** long before its core crosses `BODY.COLD_SEEK_BELOW_C`. A condition waiting for
the core to cross therefore waits for a coincidence — one that seed 7, whose air is warm
(97 kcal/body-day taken), never produces.

**What changed.**

1. **The burden is a measurement the body holds.** `Body.windKcal` (`kcal/day`) is an
   exponential mean of the heat the moving air takes from *this* body, over
   `BODY.WIND_MEASURE_MINUTES` (**720**, half a day — long enough to hold a shivering night and
   a moving afternoon), with a smoother rational in the step (`dt / (τ + dt)`) so it needs no
   clock and replays identically. `normalizeBody` heals a snapshot that predates it to `0`, and
   both body factories start at `0`: a body that has measured nothing pays for nothing.
2. **One formula, three readers.** `metabolize` computes the dry loss once, as a function of the
   effective wind it is given, and reads it at the air as it is (`dry`), at the air of its own
   lee (`leeW`, the heat a heap would save it) and at still air. `windKcal` accumulates
   `dry − still` and the counterfactual that prices a heap uses the same function, so the number
   that proposes a heap and the number that judges it cannot drift apart.
3. **One yardstick for the question and for the verdict.** `windPaysForALee(host)`
   (`structure.ts`) is `windKcal × STRUCTURE.LEE_TRIAL_DAYS × LEE_WORTH_RATIO ≥
   heapLabourKcal(massKg)`: the right-hand side is `labourKcalOf(massKg, workMinutesFor(massKg))`
   — the labour the largest heap really costs this body, the function the trial and the
   inhabitant sheet already read — and the left is the burden over exactly the window
   (`LEE_TRIAL_DAYS`, 3) in which the trial will judge it. `LEE_WORTH_RATIO` is **1**: the world
   builds when the fuel being lost merely pays for the fuel the work costs, with no margin
   invented on top.
4. **Who works the idea out.** `proposeFromHistory`'s lee branch asks that question instead of
   the cold minute (`failing == null || (failing.fact === 'body.coreC' && failing.healthy ===
   'gte')`, and then `windPaysForALee`), and `apps/server/src/deliberate.ts`'s ask pool admits
   `windPaysForALee(b)` beside `failingNeedOf(...) != null`, so a body that pays for the wind
   reaches the invention turn while it is at ease. A more urgent failing need is **not**
   displaced: hunger, thirst, fatigue and pain still own the turn, and the tests pin that (a
   hungry body with a paid burden proposes about hunger).
   The rule's `when` is untouched — *warm enough to labour, no shelter, air moving* — because
   what the rule says was never the defect: it was who could arrive at it.
5. **The measure is visible.** `BodyView.windKcal` (rounded, `bodySheetView` inherits it) and a
   stat row on the inhabitant sheet (`Heat lost to the wind` / `Calore perso nel vento`, en/it),
   so an observer can read a body's burden beside its needs.

**Measured after the change** (`scripts/measure-heaps.ts`, gateway off, 120 simulated days; the
harness now prints the band's mean wind burden and the day of the first heap, from the same
run):

| seed | first heap | heaps at day 110 | median height | under 0.30 m | alive at day 110 | burden (kcal/body-day) |
| --- | --- | --- | --- | --- | --- | --- |
| 1234 | **day 10** | **34** | **1.51 m** | **0** | 18 (no deaths) | 217 → 287 → 85 … 1 658 |
| 7 (never fired before) | **day 50** | **15** | **1.38 m** | **0** | 17 (1 hyperthermia) | 54 → 39 → 74 → 133 → 140 → 378 |

The one death on seed 7 is a hyperthermia, and it is left in: a lee is built for the cold and is
worth nothing in a heat wave, which is the world's answer rather than a guard.

**Tests.** `packages/world/test/body.test.ts` §"the wind is a cost the body pays in fuel, and it
is measured" (**4**: still air takes nothing; more wind costs more and a lee costs less; a memory
of half a day, hour < day < 2 days, magnitude 200–6 000 kcal/day; a legacy snapshot loads at 0
and a saved value round-trips). `structure.test.ts` §"the yardstick of a lee is the heap's own
trial" (**5**: the boundary at `rate × 0.99` false / `rate` true, 120 kg at 60 kg's rate false, 0
false, NaN false). `ontology.test.ts` (**3** new: the lee is worked out while nothing else is
failing when the air has taken enough heat; no heap is raised in air it does not pay for however
cold the moment is; a hunger is not displaced by a lee however much the air takes). Six existing
preconditions that asserted the old cold-minute trigger now set `windKcal` from
`heapLabourKcal(massKg) / LEE_TRIAL_DAYS` — the world's own predicate, not a literal.

**What this is not.** Not content and not a cap: no new record, no new noun, no threshold on the
world — each body's number is its own measurement. Not a tuned enthusiasm: the ratio is 1.
**Open:** programme unit 5's clause is a population curve that rises because the world changed,
and this session measured heaps and survival, not a curve; the 1 000-day eight-arm matrix has to
be re-run on this tree (D65).

### 2026-12-10, session 143 — a heap stands on its own base, and one idea is one copy

**What was wrong.** The session was opened on the two items the raising condition left
declared (sessions 140 and 142), and both turned out to be shape defects measured on the
**deployed** world rather than hypotheses.

1. **A heap of earth was a pancake.** `structureHeightM` derived the height from the
   footprint the *invented rule* claimed (`spanTiles`: 1–3 tiles, 4–12 m) instead of from
   the heap's own mass, so the same earth was spread over a disc metres wide: on the live
   world at tick **259 685** (17 living bodies) there were **124 heaps, median height
   0.10 m, 121 of them under 0.30 m**, claims of 2 tiles ×62, 3 ×17, 1 ×45. `shelterOf`
   weighs the lee by the heap's height, so those pancakes broke almost no wind: the cold
   rule kept firing on the same ground, the band kept piling flat discs a stride apart, and
   the thing the rule asked for never actually happened.
2. **One idea was held many times.** The transmission path has always refused to hand a
   mind a second copy of the shape the *teacher* showed (only the word changes hands), but
   (a) it compared the teacher's signature and not the **copy's own** — and `copyTechnique`
   drifts a threshold or a factor across a band, so drifted copies piled up — and (b) the
   delivery of an invention (`Deliberator.maybeInvent`) appended a technique whose shape
   the mind already held. Measured with the engine's own `ruleSignature` on the same live
   state: **4 319 records against 715 distinct shapes, 1 119 copies (25.9 %) of a shape the
   same mind already held, worst 15 in one mind, `techniques` 9.69 MB of the 11.19 MB
   state.** A copy is not extra knowledge: it fires on its own clock and two live windows
   of one modifier multiply each other (`modifierFactor`).

**What was built.**

- **`heapBaseM(matterKg, density)` and `reposeSlope()`**
  ([`packages/world/src/structure.ts`](./packages/world/src/structure.ts)) — the base a
  heap stands on is the base of a cone holding its own volume at the angle of repose
  (`r = ∛(3V/(π·tan a))`, `V = m/ρ`); `structureHeightM` is `(base/2)·tan a`. `spanTiles`
  stays what the idea asks for and is validated against `SPAN_MIN_TILES`/`SPAN_MAX_TILES`,
  but it is a **claim**, not a base, and the base is always inside it.
  `shelterOf`/`shelterCellRange` take their half-width from `heightM / reposeSlope`, so the
  lee a body feels is the heap's real footprint. `planStructure` and `normalizeStructure`
  re-derive the height **on every read**, so a snapshot written by the old formula heals on
  the next boot: the live 124 heaps come back at **median 0.71 m (min 0.48, max 1.22),
  0 under 0.30 m**, median base 2.03 m at median mass 1 000 kg.
- **The sprite follows the state** ([`apps/web/src/render/structureart.ts`](./apps/web/src/render/structureart.ts),
  [`world.ts`](./apps/web/src/render/world.ts)) — `heapFrame(baseM, heightM)`,
  `heapFootHalfWidthPx`, `HeapPaint.baseTiles`; `createHeap` reads `heapBaseM` from
  `matterKg`/`densityKgM3`; `placeHeap` y-sorts on the record's own tile (the claim no
  longer offsets it); the focus fade reaches by the real base; `heapSignature` carries
  mass, density, height, material and position. A heap is drawn as the mound the
  simulation says it is — never as the ground an idea claimed.
- **`holdsSignature(host, signature)`** ([`ontology.ts`](./packages/world/src/ontology.ts)) —
  one door for "does this mind already hold this shape". The **invention delivery** refuses
  a held shape and journals `accepted: false, reason: 'known-idea'`; **`proposeFromHistory`**
  falls through to the general draw when its cold claim is already held (a cold body with
  the heap in hand still has something to think about) and refuses a general draw that
  lands on a held shape; **`transmit.ts`** uses it and compares the **copy's own**
  signature; a single `sayWord` helper now serves both transmission paths, so a lesson and
  an imitation cannot disagree about what speech is.
- **`collapseTechniques`** ([`body.ts`](./packages/world/src/body.ts), called from
  `normalizeBody`) — a snapshot written before this rule is read back as the mind it
  describes, one copy per shape, keeping the copy the body is working on (a live errand must
  not outlive its rule), then an adopted one, then the first: fixed, so the same snapshot
  reloads as the same world.
- **Two alternatives written, measured and rejected** (recorded at the call sites) — a guard
  refusing to raise inside an existing heap's lee is redundant with the geometry fix (the
  rule no longer fires there) and harmful (4 alive at day 180 against 12 at day 400); raising
  the heaps at the camp instead of where the body is cold left **one heap in 170 days and the
  whole band of 18 dead of hypothermia**, against 12 alive at day 400 with the heaps where
  the band was cold.

**What the measurement said.** A fresh 400-day band on the fixed tree, gateway off, seed
1234 (`scripts/measure-heaps.ts`, new this session, run in the gate container and sampled
every 5 days): the first heap stands at day 15, and by day 395 there are **50 standing for 12
living bodies — median height 1.51 m, zero under 0.30 m at every one of the 79 samples**,
every claim a single tile. **12 of the founding 18 are alive at day 395**; the six dead are
hypothermia, one by day 100 and five more by day 170, and no child was born in this run (the
band is 18 bodies for four hundred days at this step, as session 140's matrix also found at
1 000 days on some seeds). The pancake signature is gone and the band is not worse for the
change. On the deployed world the duplicates are gone from the mechanism and the existing ones
are collapsed at the next boot; the heaps are re-derived at the same moment.

**How it was verified.** CI is **billing-refused** (runs `48388448619` and `48388102127`:
failure in **4–5 s with 0 steps**), and the fallback build host `192.0.2.12` refused both
the stored host key and the SSH key this session — so the tier is the **third of README §7**:
a throwaway `node:22` container on the game host `192.0.2.10`, `--cpus=3`, over
`/storage/build/gate-143f`, never the running stack (its world kept stepping throughout, the
tick moving on every sample). On the exact tree this commit carries: `npm run typecheck`
**`EXIT=0` on the seven projects**; **9 files / 151 tests / 0 failed** —
`structure.test.ts` (31), `ontology.test.ts` (30, including the two new collapse cases),
`transmit.test.ts` (10), `lexicon.test.ts`, `purity.test.ts`, `body.test.ts`,
`invent.test.ts` (14, including the three new "one idea, one copy" cases),
`structureart.test.ts` (14), `follow.test.ts`. New tests, one per claimed behaviour: a
heap's volume is conserved through the cone and its height no longer depends on the claimed
span; a heap really warms the lee across claimed spans 1–3; a body that already holds an
idea does not work it out again (and keeps thinking); the invention door refuses a claim of
a held shape and says why; after four simulated days **no mind holds one idea twice**; a
snapshot holding one shape three times comes back as one copy, keeping the working one, and
the adopted copy when the body is working on none.

**Audits on this tree.** Sandbox: **0** word-bounded hits for
objective/quest/mission/victory/defeat/achievement/unlock/level-up/game-over/campaign/
chapter in `apps/web/src`, `apps/server/src`, `packages/*/src` except five legitimate prose
fragments ("a dead band is not a **game over**", "instead of **ending** on the rim", "instead
of **ending** flat", "**ending** at the small text model", "instead of **ending** in a wall");
`score` is the deterministic **spawn** suitability metric, the policy's batch **score**
(curriculum selection, not a player score) and prose saying "not a score". Cap: no
`MAX_`/`slice`/`limit` was added by this diff — the diff adds physical parameters
(`MATTER_*`, `SPAN_*` unchanged, the repose slope) and removes a derived footprint. 2D
isometric: the renderer stays PixiJS/WebGL2 sprite batching, the heap's **half-width in
metres comes from the state** and the sprite is projected from it, y-sorting on the record's
own tile, no 3D anywhere; the sprite no longer inherits a claim. Scale: no zoom, sprite scale
or camera code touched; the floors are asserted by the untouched `iso.test.ts`/`follow.test.ts`.
Determinism: every new decision is a pure function of the record (`heapBaseM` of mass and
density; `collapseTechniques` with a fixed rank), and `ruleSignature` is memoised and pure, so
the digest of a reloaded snapshot is the same world.

**Declared, not hidden.** No deploy this session (GHCR `:latest` cannot be rebuilt while CI is
billing-refused and the fallback host is unreachable), so the numbers are the live deployed
state measured read-only plus a fresh band in a throwaway container, not a restart. The
screenshots of the healed heaps at default and follow zoom remain owed by the next deploy.

### 2026-12-09, session 140 — a band is a sample of a population, and a body is born on its own law (unit 5)

**What was wrong.** The session was opened to run programme unit 5's 1 000-day clause, and
the instrument turned out to be measuring the wrong world. `makeBody` drew each property of
the n-th body with `hash4(seed ^ 0xb0d1e5, index, n, 7)` — a hash that folds the seed, the
ordinal and the channel into one accumulator by successive XORs. With all three small (a
band has eighteen bodies, the channels go to 1..22) one seed's inputs overlap almost
entirely with the next's: **seeds 2 and 3 gave the same eighteen draws up to a
permutation**, **20 of the 780 pairs among seeds 0..39 were exact multiset duplicates**, and
**43 of 80 small seeds put 12 of 18 bodies on one side of a coin**. A band was one of a
handful of templates, so the arms of an "eight-seed matrix" were not independent samples and
the verdicts of sessions 129–139 stood on bands that were not drawn from a population.

**What was built.**

- **`mix3`** ([`packages/world/src/noise.ts`](./packages/world/src/noise.ts)) — the ordinal
  and the channel fold in **two separate rounds**, each through a full murmur3 avalanche, so
  `(seed 2, body 7, channel 1)` and `(seed 3, body 7, channel 1)` are unrelated and a body's
  sex is unrelated to its age. `hash4` is kept: it is right for its other callers, and what
  was wrong was drawing a *population* through it.
- **`makeBody`** draws with `mix3`. Measured on 4 000 seeds: **0** duplicate multisets,
  p(female) **0.496**, sd of women per band **2.13** against the binomial's 2.12.
- **`makeChild`** now starts a newborn on `heightForAge(sex, 0, adult)` — **0.3 × the adult
  height** — instead of on the constants `HEIGHT_AT_BIRTH_M`/`MASS_AT_BIRTH_KG`, which are
  a centimetre or two below the law's first point; the mass comes out of `massForHeight` of
  that height, so height, mass, glycogen, fat and water capacity agree from the first
  minute instead of jumping when the first three-minute step put the child on its curve.

**What the measurement said.** Eight arms × 1 000 simulated days, gateway off
(`scripts/measure-demography.ts`, PRE = tree at `0c804f4`, POST = this tree):

- the mind **raises heaps on two seeds of three**: 57 and 15 standing on seeds 1234 and
  20260101, adoption 8 worth / 49 costly, against **0** standing in every quiet arm;
- the band is **not worse for it** (seed 1234: 21 living / 6 born / 1 dead against the
  quiet arm's 19 / 5 / 4; the other two seeds are level);
- **the population does not rise above its quiet control on any seed** — 21.33 against
  20.67 — and **on seed 7 the ask arm raises nothing at all** (`lee` 4 kcal: no
  cold-with-wind minute in 1 000 days).

**Unit 5 stays open.** Its clause is *a curve that rises because the world changed*, and no
curve rose. Two defects are declared with a date rather than hidden: the **raising condition
is seed-fragile** (next unit), and **three infants died of hypothermia on day 800 of
`quiet-1234`** (mean age 1.1) because the model gives a newborn no thermoregulation of its
own.

**Ten test files broke upstream of the fix, and all ten were preconditions, not mechanisms.**
Each now reads the world's own predicate: grown bodies by `ageYearsAt` (camp, movement),
a birth against `heightForAge`/`massForHeight` at the child's own age (reproduction),
conservation instead of a fixed figure for milk (perception), a per-person comparison in the
cold-hand test (climate — the means had hidden that 17 of 18 bodies were colder), a budgeted
builder loop (structure), a group with a dissenting member (lead), and a victim standing on a
live head tile with the heat read at the minute the step starts from (fire-life).

**How it was verified.** CI is billing-refused (`48280676212`, 5 s, no job started), so the
tier is the **fallback build host** (README §7): `npm run typecheck`
across the seven projects **EXIT=0**; the ten affected files on the exact tree this commit
carries — the twelve changed files were checksummed against the host's copy and `md5sum -c`
answered OK for all of them — **10 files, 147 tests, 0 failed, 207.89 s**; the full suite when
the fixes landed and again on the committed tree — **143 files, 1 519 tests, 0 failed,
264.22 s, EXIT=0**. The live world kept writing with
nobody logged in: tick **250 199.999 977 809 → 250 839.549 977 660**, chronicle
**26 429 → 26 541** events. Cap audit: **0**. Sandbox audit: 0 word-bounded hits but two
legitimate ones ("no rank that unlocks a conversation", "a dead band is not a game over"),
`score` ×21 all the spawn suitability metric or a "not a score" comment. 2D isometric and
scale audits: unchanged, the renderer was not touched. Tables in `MEASURE.md` §"Session 140";
the decisions are `project_vision.md` D57/D58.

### 2026-12-09, session 137 — the boot heals its own credential, and a dead stack stops being invisible (ops)

**What was wrong.** Two defects, stacked, and only the second one is what cost the time.

1. **The credential the unit pulls with had been rewritten without the registry.** `/storage/.docker/config.json`
   is 1.9 kB of mutable JSON (`mtime 01:56`); when the host rebooted at **05:36** it held the Docker Hub
   entries and **no `ghcr.io`**, and `ghcr.io/blastbeng/*` is private. The deploy of the night before had
   worked — the daemon still had the token in session — so nothing had warned that the *boot* could not
   pull. `docker-stacks.service` started the stack at 05:36:49 `--no-block`, the unit died in
   `ExecStartPre` on `Head "…/ai-society-game-server/manifests/latest": unauthorized`, and the world was
   unreachable on the LAN and through the proxy until **06:20** — **44 minutes**.
2. **The watch could not see it.** `docker-stacks-retry.timer` runs `dockerctl heal` every five minutes.
   `heal` read `docker ps -a`, and a unit that dies in `ExecStartPre` has **no container at all**, so for
   44 minutes it reported nothing and did nothing. It also could not have healed the cause: the pull line
   in the unit is prefixed with `-`, so the failure was not even noisy.

**What was built** (all host-side; the script is versioned in the tree, the wiring is written down in
[`docs/ops/game-host.md`](./docs/ops/game-host.md) because the unit template and the healer live outside
the repository):

- **`scripts/host/registry-guard.sh`** — runs as the unit's **first** `ExecStartPre` and keeps a root-only
  copy of the one credential the pull needs (`/storage/docker/configs/ai-society-game/registry-auth.json`,
  mode 600, `{"auths":{"ghcr.io":…}}`). Live entry present → the copy is refreshed (a rotated credential
  is captured too); live entry gone → it is put back from the copy, atomically, mode 600; both gone → one
  warning line, no change. The credential is never printed — only the file names and the registry host —
  and the script **always exits 0**, because a guard that can block a boot is worse than the fault.
  Guarded stacks come from `REGISTRY_GUARD_STACKS` (default `ai-society-game`), so the shared template
  stays a no-op for the other twenty-odd stacks.
- **The template** `/storage/.config/system.d/docker-compose@.service` (previous version kept as
  `docker-compose@.service.bak-20261209`): `ExecStartPre=/storage/docker/bin/registry-guard.sh %i`
  inserted **before** the pull.
- **`dockerctl` `heal()`** (backup `dockerctl.bak-20261209`): a third case, after the container loop —
  every stack whose unit is `failed` **and** has no containers gets `systemctl start` again. systemd
  stays the source of truth; `heal` only asks it.
- **`scripts/deploy.sh`**: `HOST_DOCKER_CONFIG` (default `/storage/.docker`) is named on **every** docker
  call it makes on the host — the one-time login, the two `manifest inspect`s, the two pulls, the image
  and container inspects, the log read — so a deploy cannot write a credential the boot will never see.
  Its header now teaches the directory rather than the bare command.

**How it was proved** (on the live file, nothing invented for the test; the fault was injected on
purpose and then removed):

| Step | Result |
| --- | --- |
| guard, good config | `copy refreshed at …/registry-auth.json`, 128 B, `-rw-------` |
| entry stripped from a **copy**, guard | `credential restored in /tmp/g.json from /tmp/gcopy.json` |
| nothing anywhere | `no credential in … and no copy in …`, exit 0, file untouched |
| `nextcloud` (not guarded) | silence, exit 0 |
| **entry stripped from the live file** | `docker manifest inspect` → **unauthorized** — the fault, reproduced |
| guard, unit environment | `manifest: OK`; `compose pull` → server + web **Pulled** |
| **entry stripped again, `systemctl restart`** | unit **active in 20 s**, `/api/health` ok, guard logged `restored` at **06:38:17**, **no restore line** in the server log, tick 247 615 → 247 678, events 26 085 → 26 096, next backup `58.0 MB` at tick 247 671 |
| healer, fault standing | `heal: unit docker-compose@ai-society-game failed senza container -> start` → `heal: start di ai-society-game fallito` (correct: the fault was still there) |
| healer, fault removed | `Result=success`, `ExecMainStatus=0`, unit **active** |

**What it does not claim.**

- **The writer is unknown.** No stack mounts `/storage/.docker`, no script on the host performs a
  `docker login`, no backup of the file predates the damage and journald has rotated past the boot, so
  what rewrote it **cannot be recovered** from this host. The guard is right whatever the writer is; the
  cause is declared, not explained (README §8).
- **Nobody is told when the world is down.** `apps/server/src/alerts.ts` delivers through the MCP
  gateway, which this deployment runs off by design (`MCP_ENABLED` unset: the game must be identical
  with the gateway off), and a server that is not running cannot report that it is not running. The 44
  minutes were noticed by a session, not by an alert. A host watcher with its own bot and a cooldown is
  the next declared unit.
- **No suite was run, because this session touched no TypeScript**: two shell scripts, `docs/ops/` and
  documentation. CI is still refused on every push (billing annotation, 1–4 s, no runner) and the
  fallback build host still answers `No route to host`; that is written in README §2 rather than
  papered over with a reading of the game host that would prove nothing about a `docker login`.

### 2026-12-09, session 136 — the journal's plaintext history is rewritten a window at a time (S9)

**What was wrong.** The durable world measured **433 MB, of which 382 MB was the decision journal**
(`decision_journal`: 15 099 rows, 24.6 kB average, 269 kB largest), and every one of those rows was
a **JSON string**. Session 134 compressed what the world writes from now on and said in so many
words why the history stayed as it was: rewriting it at boot is the memory and CPU spike session 118
had spent a session removing. But the history also does not shrink by itself — **SQLite never gives
a page back**, so a row rewritten smaller frees bytes inside a page and frees a *file* only when
`VACUUM INTO` writes one, which the backup already does every `BACKUP_SNAPSHOT_SECONDS`. The
forward-only boundary was therefore not a missing compression: it was a missing **maintenance loop**.

**What was built.**

- **A budgeted pass, not a migration** (`apps/server/src/db.ts`).
  `Store.reclaimJournal(worldId, { rows, ms })` walks at most `WORLD.JOURNAL_RECLAIM_ROWS` (512) rows
  of the record, encodes each text row with the same `encodeJournalCell` the append path uses, and
  rewrites only the ones a gzip makes smaller. A row a gzip cannot shrink (a short entry would pay
  the header) stays text and is passed over **once**, not every save.
- **A cursor that survives a boot** (`journal.reclaim.cursor.<world>`, a row of `settings`, written
  in the same transaction as the rewrites it accounts for). It is storage metadata: not in the
  snapshot, not in the digest — a replay of the same seed and journal folds to the same hash with it
  at any value. Without it, a boot would have to walk a 382 MB record to discover there was nothing
  left to do.
- **It lives inside the save that already exists.** `saveNow` (`apps/server/src/app.ts`) calls it
  right after `applySavedWorld`, and **swallows a failure** — a smaller file the world did not get is
  never a reason a save fails — and `/api/status → writes.journalReclaim` publishes the last pass
  (`from`/`to`/`examined`/`reclaimed`/`kept`/`bytesSaved`/`rows`/`done`), so the reclaim is
  observable from outside instead of believed.
- **Two documented parameters**: `JOURNAL_RECLAIM_ROWS` 512 and `JOURNAL_RECLAIM_MS` 120, both in
  `WORLD` with their meaning and their numbers beside them (README §4).
- **Seven tests** (`apps/server/test/journal-reclaim.test.ts`): losslessness and the digest not
  moving; the window as a ceiling; the clock landing on a chunk boundary; a kept row never
  revisited; the cursor surviving a `Store` reopen; an empty record as a no-op; an already-compressed
  row touched by no pass.

**The defect the measurement found.** The first design read a whole window (512 rows, ~12 MB of
24.6 kB entries) and only then asked the clock. On a **disk-backed** database that pass spent its
whole budget inside the read and reclaimed **~2 rows a minute** (read from another container: the
cursor sat at 1343 after ten minutes). The pass now reads **chunks of `RECLAIM_CHUNK_ROWS` (32)** and
asks the clock *between* chunks, so the overshoot is one chunk and every admitted pass finishes at
least one. Reading the code would have said the budget was respected; only the measurement said it
was not.

**Measured** (game host, throwaway `node:22-bookworm-slim` capped at 2 CPUs / 2 GB, the deployment's
own arrangement reproduced: live database on a tmpfs, `VACUUM INTO` copies on the SSD;
`npx tsx scripts/measure-journal-reclaim.ts --dir /db/run --snap-dir /m/run`, 15 099 rows of 24.6 kB):

| number | before | after |
| --- | --- | --- |
| `entry` column (`length(CAST(entry AS BLOB))`) | **371.4 MB** | **6.9 MB** (**−98.1 %**) |
| the file the backup uploads (`VACUUM INTO`) | **378.9 MB** | **7.8 MB** (**−97.9 %**) |
| rows still `text` | 15 099 | **0** |
| digest of the record | + | **unchanged** |
| `PRAGMA integrity_check` after the rewrite | — | **ok** |

Cost: **421 passes** (one save each), mean **294 ms**, worst **579 ms**, **124 s of CPU** in total
(122 rows/s). One pass past the clock is expected and is what "stop at a chunk boundary" costs.

**Verification.** CI is **billing-refused** (the runner says the account's payments failed), the
fallback build host is unreachable, so — as in sessions 133–135 — the gate ran in a throwaway
container on the game host: `npm run typecheck` (seven projects) **exit 0**; `apps/server`
**41/42 files, 308/315 tests, 0 failures** (one file dropped by a vitest worker RPC timeout on the
loaded host, re-run green with `journal-compression` + `journal-reclaim` + `persistence`:
**31 tests, 0 errors**); `journal-reclaim` **7/7 in 2 147 ms**; the server bundle builds from the
patched tree (`esbuild`, **3 005 129 B**, `reclaimJournal` present in the output). **Audits**:
cap audit — the two new numbers are storage budgets like `JOURNAL_TAIL_ENTRIES` and a page, they
bound a pass and never the record, and `countJournal` still reports the table's own length; sandbox
audit — no simulation, API-surface or UI text changed, and the grep of
`objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending`
still yields only the legitimate occurrences already annotated (a spawn `score`, comments asserting
the absence); 2D-isometric, scale and art audits — **not applicable this session**: no file under
`apps/web`, no renderer, no asset and no camera was touched. **Determinism** — the digest assertion
is the proof: the fold hashes the decoded text, so the record folds to the same string before and
after (and `digest.test.ts`/`persistence.test.ts` pass on the same change).

**Verdicts.** **Kept**: `encodeJournalCell`/`decodeJournalCell` and the two shapes of a cell
(session 134), the fold over the decoded text, `VACUUM INTO` as the only thing that turns a freed
page into a smaller file. **Rewritten**: the pass itself, once, after the measurement above (window
read → chunked read; clock inside the read → clock between chunks). **Added**: `reclaimJournal` + its
`JournalReclaim` record, the cursor, the chunk, the two parameters, the seven tests, the measurement
script, the status field. **Deleted**: nothing.

**What this session does not do (declared, not hidden).** It does **not** touch the deployed world:
CI is billing-refused, so nothing was deployed and the running stack was not restarted. The numbers
are the deployed journal's **shape** reproduced in a container, not the deployed file; the next
deploy carries the code and the first saves begin rewriting the real record (hours, not a boot, at
the world's save cadence). It does not reclaim `memory.db` or the dated snapshot history (other files
with their own cost) and it does not touch the WAL's 16 MB ceiling. Nothing in the simulation
changed.

**Next unit.** The programme's unit 5 still owes its clause — *a curve that rises because the world
changed* — with the instrument and both controls already built (sessions 129/130: `--old-cycle`,
`--old-milk`). The next session is that **1 000-day controlled demography across ≥2 seeds with the
ask arm**: measurement, not mechanism. The storage line is closed.

### 2026-12-08, session 129 — a nursing body's cycle returns from her own store, and the weaning is only its ceiling (unit 5)

**What was wrong.** Session 122 measured the brake on the band and called it
arithmetic: a birth took its mother out of the pool for **280 days of gestation +
730 days of lactational amenorrhoea**, and the 730 was a **constant in `params.ts`**
(`WEAN_DAYS` read as *the length* of the amenorrhoea). No heap, no herd and no
better-fed mother could shorten the interval, so unit 5's clause — a curve that rises
*because the world changed*, not because a constant moved — was not merely
unmeasured: it was **unreachable**. Session 128 had already written the sentence this
session acts on: *"changing the length of lactational amenorrhoea is a world decision
that needs its own unit and its own measurement."*

**What was built.**

- **The amenorrhoea is a state of the body** (`body.ts`). `amenorrhoeaOver(body, tick)`
  is true when the body is not nursing, or the weaning date has passed, or **both**
  `AMENORRHOEA_MIN_DAYS` (365) of nursing have gone by *and* `reserveFraction(body) ≥
  AMENORRHOEA_RESERVE` (0.55). `fertileNow` reads it instead of `tick < nursingUntil`.
  Both numbers are measured human figures (the median return of ovulation in a
  well-nourished nursing mother; suckling suppresses ovulation only while the mother is
  in energy balance), not dials — and **no fertility constant was moved** (D7), so the
  only thing that shortens the interval is food reaching a mother's own store, and a
  starving band is amenorrhoeic **longer** than the old law allowed.
- **The birth is derived, never stored twice** (D33). `nursedSince(body)` =
  `nursingUntil − WEAN_DAYS × MINUTES_PER_DAY`: the date the snapshot already keeps is
  the weaning, and the birth is that date minus the age it was written with. No new
  field, no snapshot migration, no second copy of a fact; the trade-off (changing
  `WEAN_DAYS` reinterprets the nursing dates of the living) is declared, not hidden.
- **Tandem nursing is allowed and there is no second store of milk** (D34).
  `LACTATION_KCAL_PER_DAY` is documented as what **one child** draws in a day, and every
  kcal of it leaves the same `energyKcal`/`fatKcal` any other transfer leaves.
  `nurse()` was **not** changed: a pooled daily budget was implemented, judged wrong (it
  would starve a younger child to keep an older one, and invent a supply the world does
  not have) and reverted.
- **A control arm so the claim is falsifiable by the same instrument**
  (`scripts/measure-demography.ts`, the `measure-demography` workflow). The harness
  splits the old `nursing` column into `amenorrhoea` (lactating, cycle not back) and
  `cycleBack` (lactating, her store has returned her to the pool) — a flat band with
  `cycleBack` at zero is a band whose ground never fed its mothers, the same band with
  `cycleBack` above zero and no conception is a mating or a window question — and takes
  `--old-cycle`, which sets `AMENORRHOEA_MIN_DAYS = WEAN_DAYS` before the run and so
  reproduces the old law exactly. It is a flag of the instrument, **never a mode of the
  game**. The workflow gained a `cycle` input (`body` / `fixed`) so both arms are one
  dispatch.

**The numbers** (fallback host, gateway off, `--quiet`, seed 1234, 1 000 simulated days,
step 4 min, the two arms side by side — full table in `MEASURE.md` §"Session 129").
Bit-identical in every column **to day 600** (before the first birth there is no nursing
body, so the two laws cannot differ — the control behaving as a control). Then:

| day | arm | alive | nursing | amenorrhoea | cycleBack | conceived | pregnant |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 700 | body | 22 | 5 | 2 | **3** | **3** | **3** |
| 700 | fixed | 22 | 5 | 5 | **0** | **0** | **0** |
| 800 | body | 21 | 5 | 0 | **5** | **2** | **5** |
| 800 | fixed | 22 | 5 | 5 | **0** | **0** | **0** |

Run totals, same 18 starting bodies and the same ground: **body 8 births / 24 living /
2 dead / 7 065 s** against **fixed 5 births / 22 living / 1 dead / 7 150 s**. A price is
declared rather than hidden: the body arm's extra life cost one — the second death is an
**infant of 1.15 y, water 0.844, energy 0** (hypothermia on an empty store: starvation
first), taken in the 700–800 window, the very window in which three of the five nursing
mothers conceived again. A child under `WEAN_DAYS` is still at the breast, so the same
store had to feed a pregnancy and a child — the mechanism the rule allows and does not
price. **The run does not attribute the death to a named mother** (the harness records
the dead, not their kin), so that remains a hypothesis with a date; what the run shows is
that the extra birth is not free, which is why the net gain is +2 and not +3.

**Verification.** Not in CI — GitHub Actions is billing-blocked for this repository
(README §6) — but on the **fallback build host**, on the exact tree of `7c3c3d7`:
`npm run typecheck` **green across all seven projects** (`TYPECHECK_EXIT:0`),
`packages/world/test/purity.test.ts` **8 tests passed**,
`packages/world/test/reproduction.test.ts` **run whole — 20 tests, 2 877 s, exit 0**
(`Test Files 2 passed (2) / Tests 28 passed (28)` for the pair): the three new tests, in
`describe("a nursing body's cycle returns from her own store, not from a date")`, pin:
a recovered body is fertile **before the weaning** at `AMENORRHOEA_MIN_DAYS + 1`; a body
above `CONCEPTION_MIN_RESERVE` but below `AMENORRHOEA_RESERVE` stays amenorrhoeic at day
600 and is free at `WEAN_DAYS`; the same body reads the same on every call and a body
that never nursed is free — and, in the same file, the three band simulations the new
rule had to leave standing (400-day renewal, the day-by-day conception loop, the two
identical 120-day runs). `reserve.test.ts` **6 tests passed**. The **whole suite was not
run**: at ~10–20× a CI runner's cost the 117 files did not fit in the session (12 files
in 40 min, `body.test.ts` alone 707 s, `reproduction.test.ts` alone 48 min), and that
limit is declared in the README. No image was built and nothing was deployed.

**Declared open.** Unit 5's clause is closer but **not closed**: one seed, one control,
and the ground scale (`heaps`, `lee`, `hunts`) is 0 in the quiet arm by construction — the
next measurement is the ask arm across seeds, which does not fit on a four-core host. The
sharpest question this run leaves is not fertility but **tandem nursing**: two mouths, one
store and no rule for who is fed is where the extra death came from.

### 2026-12-08, session 128 — a heap is judged on the warmth its lee returned against the fuel its hours cost (unit 5)

*Backfilled entry: the session closed without its `Session by session` entry, which the
"In brief" bullet above already carries in full.*

**What was wrong.** Session 127's declared debt: `noteRaising` was called with "the
ground accepted the heap", so a `create` rule could be adopted at a real cost in food
with **no warmth measured at all** — adoption judged that the heap stood, not that the
lee was worth the hours.

**What was built.** A finished heap **opens a trial on itself** (`RaisingTrial`,
`STRUCTURE.LEE_TRIAL_DAYS` 3 → `LEE_TRIAL_MINUTES` 4 320) whose two sides are both
energy in kcal: the metabolic fuel the errand's hours cost above resting
(`labourKcalOf` = `BMR × (ACTIVITY.work − idle)`) against the **dry heat loss the bodies
standing in its lee did not suffer** — booked by the physiology on the heap that *won*
the lee (`Structure.savedKcal`), as the counterfactual of the one formula that already
computes the loss (`windNoLee` is `wind` with the heap taken out of `shelter`), so a wood
or a hillside that broke more wind credits the heap with nothing and there is no second
formula to drift. The verdict is the ontology's: `savedKcal ≥ costKcal ×
LEE_WORTH_RATIO` (1) is *worth the hours*, less is a **loss**. `leeIn()` names the heap,
`local()`/`localSense` keep the ground's own shelter (`wild`) apart from the heaps'
(`built`), the chronicle prints both energies with the heap's place, and the demography
harness prints `leeKcalReturned` / `raiseWorth` / `raiseCostly` / `raiseAdoption`.

**Verification.** The first run of the code (CI `48029044909`, shard 1) was red on two
assertions of the new tests, both wrong tests and not the engine: a measurement hour cold
enough to freeze its subject (a dead body books no warmth) and a rule counted as
re-realised when the body retried a refused heap. Fixed in `d7ae398`; the fallback build
host then ran `1af5cb8` green — 140 files / 1 475 tests / 0 failed / 274.77 s — with the
`build` step unconfirmed (the host dropped off the network while it ran).

**Declared open.** No demography run this session, so `raiseWorth` / `raiseCostly` have
no first numbers; the meso cost is still linear in the *nearby* acts, and a heap is not
yet property.

### 2026-12-08, session 127 — the harness asks the world, and a band that builds stops dying for it (unit 5, opening)

**What was wrong.** Three things, and only the first is a missing feature.

1. **The instrument could not see the world.** `scripts/measure-demography.ts`
   stepped the ticker's `maybeConvene` and never the deliberation turn, so the band
   it measured had no mind: no hypothesis, no heap, no name, no convening. Unit 5
   ("growth becomes evidence") would have read a curve of a world that had been
   forbidden to invent, and every capacity column would have been zero because of
   how it was measured, not because of the world.
2. **A lee cost the world its own history.** `builtShelterAt` called
   `structureShelterAt`, which walked the whole structure list: every sense of every
   body, one read of every heap ever raised. With 1 000+ heaps the 1 000-day run on
   seed 1234 was still going after 57 minutes while the same seed with nothing
   raised finished in 10.
3. **The errand was above the needs.** Inside a step, a body with a `build`
   errand worked its committed minutes whatever happened to it — through thirst,
   an emptied store and a core under `COLD_SEEK_BELOW_C`. On seed 1234 the band
   that worked out the windbreak piled 333 heaps and lost 11 of the 21 people who
   ever lived, three with the glycogen store at zero; the same seed with nothing
   raised lost one.

**What was built.** `Deliberator.turn(rt, willTurn)` driven by the harness with
`--quiet` as the control (`MIND`), capacity columns (`heaps`, `lee`, `built`,
`hunts`, `gameKcal`) and run totals, a `mind` input on the workflow, a
`ShelterIndex` keyed by the list itself (as the ground's act index is), filed
incrementally on `addStructure` with `structureShelterAt` kept as the reference,
and `labourFails(body)` + a guard in the per-step build branch that re-decides
without discarding the errand's minutes.

**The numbers** (CI, gateway off, 1 000 simulated days): ask 1234 **18 → 23 alive,
0 dead, 164 heaps, 914 s** against **18 → 10 alive, 11 dead, 333 heaps, 5 448 s**;
ask 20260101 **18 → 19, 0 dead, 44 heaps** (20 before); ask 7 **18 → 22, 0 dead, 323
heaps** (350 before); quiet identical before and after the labour fix in every
column but CPU. Full four-arm table in `project_vision.md` §"Session 127".

**Verification.** `main` at `f024410` green end to end (run 47990797628: typecheck,
4 test shards, build, both images); three dispatch-only demography runs on the same
commit; the four mandated audits (cap 365 raw hits annotated by class; sandbox 41
word-boundary hits, all negations, spawn ranking or geometry prose; 2D isometric —
runtime deps `pixi.js` + react only, no runtime 3D; scale — ≥36 px at every shipped
zoom and no draw path that reads the population) recorded in `MEASURE.md`
§"Session 127". New tests: `structure.test.ts` §"the labour stops when the body
itself says stop" (thirst and cold, the minutes kept, the heap finished afterwards)
and `apps/server/test/invent.test.ts` (the ticker's own turn reaches the inventor
with the gateway off).

**Declared open.** Unit 5's own clause — a curve that rises because the world
changed — is not demonstrated; the brake is the pool of fertile women (session 122)
and a heap cuts the wind, not the hunger. Adoption still judges that the heap stood,
not that the lee was worth the hours: **the next unit**. The meso cost is still
linear in the *nearby* acts, and a heap is not yet property.

### 2026-12-08, session 126 — a cold body works out the heap it raises (unit 4, second half)

**What was wrong.** Session 125 closed the physics and the picture of a heap and
declared the other half of unit 4 open: nothing in the world *proposed* a
`create` rule. The deterministic proposer only ever wrote a modifier on
`forage.kcal`, the invention prompt named that outcome as the only one a model
could change, and `maybeInvent` asked the able bodies in cursor order — so a heap
could be raised only if some other mechanism had already given a body the rule.
The band, measured, raised none: the harness counted `createConceived: 0`.

**What was built.**

- **The producer reaches the construction** (`ontology.ts`). `proposeFromHistory`
  gained a cold branch: a failing need of `body.coreC` on the healthy side
  (`>= BODY.COLD_SEEK_BELOW_C`), open ground (`ground.shelter < BODY.SHELTER_MIN`)
  and moving air (`air.windSpeed > ONTOLOGY.SHELTER_RAISE_WIND_MPS`) propose
  `then: [{op:'create', record:'structure', matterKg: MATTER_MAX_KG, spanTiles:
  SPAN_MIN_TILES}]` with `cost: []`. The condition is on the healthy side on
  purpose: a body too cold to work does not begin a day of labour, it seeks a lee.
  The claim's `kind` and `label` are empty — the effect's shape is data, the name
  is the world's.
- **The prompt offers the same effect** (`will.ts`). `inventionSystem` used to say
  "the only outcome you may change is forage.kcal"; it now offers exactly one
  effect of two kinds (a modifier, or a heap with `matterKg`/`spanTiles`) and
  states that a create rule's cost is `[]` because the world charges it in the days
  of labour.
- **The asker asks whoever has a problem** (`deliberate.ts`). `maybeInvent` now
  routes the question round the bodies with a failing need, falling back to the
  whole band when nobody is failing; `TechniqueEvent` gained `effect:
  'create' | 'modifier'`, so the chronicle and the metrics can count constructions
  without naming one.
- **Two parameters, and six literals replaced** (`params.ts`, `body.ts`):
  `BODY.SHELTER_MIN` 0.28 (the lee a place must give: the reflex's stop and the
  hypothesis's bar are one number) and `ONTOLOGY.SHELTER_RAISE_WIND_MPS` 2 (the
  air a heap is worth a day of hands in).
- **The ground stopped reading the whole world** (`ground.ts`): `actIndexOf`
  files the acts in 4-tile buckets by the box each can touch and `groundAt`/
  `groundMovesAt` ask the bucket; `groundSignature` is filed against the list
  (guarded by its length). Both are memos of pure functions on a list the state
  replaces, never mutates — the rule `poolAt` already followed.

**The numbers.** `scripts/measure-ideas.ts --days 30 --seeds 1234 --invent 30`,
gateway off: **2 create rules conceived, 52 heaps standing, 17 holders**; at
`--days 120`: **2 conceived, 104 heaps, 14 holders**. Before the asker was
rewritten, the same run raised none (only 16 of 2 878 asks reached a cold body;
410 do when the failing band is asked). `scripts/measure-act-index.ts`: 20 000 tile
reads cost 49 ms with no act and **1 697 ms at 200 acts before**, **133–160 ms at
10…400 acts after**; the harness went **30 days 77 s → 33 s** and **120 days
>900 s (abandoned) → 138 s**.

**What CI found.** Nothing failing: run **47968021005** on `cd707ed` is green end
to end in **7 min 24 s** — `typecheck`, the four test shards, `build`, both
`linux/amd64` images.

**What this session does not do.** A `create` rule still proves only that the
ground accepted the heap, not that standing in its lee was worth the hours; the
rule reads the ground where the body stands, not the ground the band knows, so a
body can dig in the open beside a copse; a heap is never repaired, shared or
owned. Near a camp with a hundred heaps a tile still asks every heap of the camp
(~7 µs against ~2.4 µs on untouched ground).

### 2026-12-07, session 123 — the biosphere gets consumers, and the population is derived

**What was wrong.** The world had a food chain with one link. `groundFood` is
plant productivity, the tile carried trees, rocks and grass, the band foraged
them — and nothing else ate, nothing was eaten, and nothing was dangerous. The
audit of session 120 called that half a biosphere and made it unit 2 of the
programme; the "done" clauses were written down then, so this session could not
choose easier ones.

**What was built.** `packages/world/src/fauna.ts`, one model module, and the
wiring that makes it real:

- **The species are biology, not culture.** `FaunaTraits` is mass, stature, pace,
  a climate envelope on temperature and moisture, a productivity floor, a herd
  band, danger and whether empty hands can take one — 11 species (hare, gazelle,
  deer, reindeer, ibex, boar, bison, camel; wolf, lion, bear), 2 guilds, 7 body
  plans. `HABITAT` is a habitat table per biome, the same kind of fact as
  `BIOMES[biome].trees`, and `faunaAllowed`/`pickBeast` filter it by the cell's own
  climate exactly as `pickSpecies` filters the flora — a bison is refused on a hot
  desert cell even where the biome lists one.
- **A herd is derived, never stored.** `herdLand(seed, cx, cy)` founds a cell
  (species from the mix and the climate, count from the productivity and a per-cell
  draw, `null` on water, ice, ocean, shallow, glacier and snow); `herdAt(seed, cx,
  cy, minute)` puts it on a slow Lissajous circuit (`CIRCUIT_TILES` 7,
  `CIRCUIT_HOURS` 9) with its animals off the centre on their own bearings, their
  own sizes, their own walk phase and the heading of the circuit's derivative.
  Same seed and minute ⇒ the same herd in the same place, on the server and in
  every browser.
- **Grazing is present tense.** `grazeLoss` is what the grazers standing there now
  take from a tile (`GRAZE_SHARE` 0.42 up to `GRAZE_TILES` 1.7, `GRAZE_MAX` 0.6,
  read against `GRAZE_FULL` 8 animals), and it is read by three consumers: the
  body's `local()` multiplies the ground by `(1-picked)(1-grazed)`, the map draws
  the plants down, and fire finds less fuel. A wolf grazes nothing.
- **The only state is what the band took.** `FaunaMark { cx, cy, at, taken, kcal }`
  — the mirror of `PickMark` — regrown in a straight line over
  `HERD_REGROWTH_DAYS` 90, compounded when a herd is taken twice.
- **The body reads it.** `BodyWorld.setHerds` (reference comparison, cache dropped
  on change), `herdsHere` (block cache on the sensing grid, radius
  `g·0.7072 + THREAT_TILES`, refreshed every `REFRESH_MINUTES` 20), then
  `grazedHere`, `gameHere`, `threatHere`, `catchableHere`, `predatorHere`,
  `chargerHere` — and one `workable(here)` predicate (walkable **and** (plants
  **or** game)) read by the reflex forage, the will's forage intent, the group's
  spot and `atWorkHere`, so they cannot disagree. `LocalSense` carries `graze` and
  `game`, and the sense rank weighs the two foods in the **one currency they are
  both worth** — an animal counts by `WORTH_HUNT_KCAL` 1000, so a catchable one is
  what a long walk to a good plant is worth, not four times it — and
  `completeAction`'s forage branch takes a catchable herd on
  `hash4(...) < CATCH_CHANCE` 0.004 and is charged by a dangerous one;
  `stepBodies` adds fear from a predator's reach and a bite after
  `BITE_MINUTES` 240.
- **State, API, UI.** `SimState.herds` in `freshSimState`, in the normalize path (a
  snapshot written before it reads as `[]`) and in the digest; `/api/world/state`
  publishes it; `apps/web` carries it into the engine.
- **Drawn at true scale.** `apps/web/src/render/faunaart.ts` (one painter per body
  plan; `animalView` over the eight octants as profile/front/back, mirrored
  profiles; a four-frame walk) and the fauna layer in `render/world.ts`:
  `BODY_PX_PER_M` scale, `standingShadow` in the shadow pass, sprites sorted by
  footprint in the object layer, per-animal easing, at most `DRAWN_MAX` 6 poses of
  a herd, a 130 ms repaint budget. Nothing 3D, nothing smaller with population.

**The six defects the audit fixed.** (1) `herdsNear` enumerated the cells of the
point's own cell, so a herd just across a cell edge was invisible to the eyes and
to the hands — it now spans `r + CIRCUIT_TILES × 1.4`, and the test compares it
with a brute force. (2) `gameAt` summed the whole herd and divided by four — a
sense promising a larder where one animal is on offer; it is one animal now,
discounted by distance. (3) `takeOf` recorded `TAKE_MAX` (0.6) missing while
taking the last animal of a herd of one; the share is now `animals / count`
bounded by 1, so regrowth restores exactly what left. (4) the renderer called
`createFaunaSprite` with a number where an `AnimalView` belonged and without
`step`. (5) `paintAnimal` never cleared its canvas, so a repaint ghosted the
previous pose. (6) the danger path and the sense rank used raw lists and the
literals 2000 / 1.5, now `threatHere`/`predatorHere`; the chronicle also labelled
an animal wound `animal` raw and could not tell a bite from a charge, and now does
both in IT/EN. Deleted: `FAUNA.STEP_MINUTES`, `SENSE_TILES`, `VIEW_TILES` (never
read) and an unused constant in `fire.test.ts`.

**What CI found after the push, and reading had not.** Four defects, four fixes.
(1) All four shards red on `cf3ad57`: `herdLandCache` read on `undefined` —
`herdsHere` passed `this.landOf` **unbound**, so `this` was lost. (2) `534568b`:
`home.test.ts` "walks back to the range it has eaten" got `forage`, because the
test stripped the plants but not the small game that now makes the ground
workable — it takes the herds first. (3) `81dd7cc`, shard 4: `reproduction.test.ts`
`expected 158410 to be less than or equal to 86400`. The sense rank weighed meat
and grass in two units (1.5 against 2000/1) and let a huntable body outbid a larder
of plants; rewritten to the one currency of `WORTH_HUNT_KCAL` 1000 /
`SCAN_KCAL_PER_TILE` 1750 (`GAME_RANK_KCAL`/`GAME_RANK_MAX` deleted) — and it
changed nothing (158 340), which proved the rank was not the cause. (4) The cause, measured: the test drove the band in **10-minute
slices**, and `stepBodies` stepped each as a single step (one decision, one
movement per ten minutes), while `stepBand` cuts at `BODY.MAX_STEP_MINUTES` 2 — a
demography dispatch on the same seed through `stepRuntime` conceives at day 21–25,
the 10-minute caller at day 110. **Fixed in `stepBodies`**: it cuts any slice
longer than `MAX_STEP_MINUTES` into pieces and returns their events, so the
invariant belongs to the function and not to its callers; three cases in
`packages/world/test/body.test.ts` §"a slice is a length of simulated time, not a
knob of the caller" pin it (2-minute and 10-minute callers land on the same body
digest, and `world.now` is the minute handed in). Production was unaffected.

**What did not change.** No species is named by the world's inhabitants (the word
is a lexicon record, not code), no behaviour is scripted, no herd is stored, no
population cap exists (`DRAWN_MAX` bounds sprites), no fertility constant was
touched, and no objective, score or authored content was added.

**Audits.** Cap: the same annotated families as sessions 119–122 plus
`FAUNA.DRAWN_MAX` and the two render budgets, all declared as drawing limits;
`populationCap|MAX_ENTITIES` 0. Sandbox: the twelve words, all annotated (the spawn
score, the policy batch score, `question`/`request`, prose `ending`s, comments that
say "not a score"). 2D isometric: the fauna are sprites in the sorted object layer
with a per-object shadow from the ephemeris, no runtime 3D, no orbit/tilt; the art
gate is style-bible §20. Scale: an animal is drawn from `shoulderM × BODY_PX_PER_M`
(the same constant as a human), and `DRAWN_MAX` reduces detail, never size or
existence. Commands and counts in `MEASURE.md` §"Session 123".

**Build / CI.** Green in **47919779585** on `main` (`94819df`): `typecheck`, 138
files / 1 427 tests over four shards, `build`, both `linux/amd64` images, 11 min
23 s. Nothing was built or tested outside CI.

**Next.** Unit 3: the construction capability — `create`/`bind` get their consumer.

### 2026-12-07, session 122 — the demography is measured, and the brake is the pool

**What was wrong.** Two things, and neither was the simulation. First, the harness
could not answer the question the programme asks: it printed deaths by cause but
not by the age they died at, it had no water stress column, it counted the stock
of pregnancies instead of the conceptions a window produced, and it said nothing
about the pool a birth can come from at all. Second, `everBorn` was a lie — it
printed `sim.bodies.length`, and a dead body leaves that array at
`DECAY.GONE_AT`, so the first dispatch reported `everBorn 20` for a band of 18
that had five births and three deaths. A metric that lies is a bug
(§"Refactoring, rework and assuming nothing"), and a measurement built on it is
worse than none.

**What was built.** `scripts/measure-demography.ts`, **extended and never
duplicated**: a window now reports the dead by cause *and band* (infant before
weaning, child, adult, with the mean age), the stores as **stress** beside the
means (`thirsty`, `emergencyWater`, `hungry`, `thin` against their documented
floors), the exact **`conceived`** count (a pregnancy that was not there at the
previous sample; the starting band's is not counted), and **`adultWomen` /
`fertileWomen`** — the pool a birth can come from, which is the number that turns
the verdict from an opinion into a reading. The run's own totals (`startAlive`,
`bornInRun`, `diedInRun`) are kept apart from the array (`bodiesHeld`,
`everLived`). A dispatch-only workflow,
`.github/workflows/measure-demography.yml`, runs it **on CI, one runner per seed,
never on a project host**: this is thousands of simulated days and it is not a
gate, so it never runs on a push.

**The numbers** (`gh workflow run measure-demography.yml -f days=1000 -f sample=100
-f step=4`, seeds 1234 / 7 / 20260101, Node 22, **gateway off**, CI run
47867095927): no seed went extinct; **10 conceptions, 10 births**; **3 deaths, all
hypothermia** (a 29.66-year-old with energy 0.406, a 15.27-year-old with 0.497 and
a 27.73-year-old with 0.425 — exposure, not hunger); `emergencyWater` 0 at every
sample; the thirst count never above 3 of ~20; the hunger count peaking at 9 in
the window after seed 1234 **opened its second camp at day 400**; the held ground
0.21–0.51 picked; the band 18 → **20 / 22 / 19** by day 900, the last sample of a 1 000-day run.

**The verdict: equilibrium, not a bug.** The mating and conception machinery is
sound and uncapped: every conception that landed became a birth, and the one
sample where the pool was open (t=0 of seed 1234, `withMan` 1) was followed by
**4 conceptions in the first 100 days**. What keeps the band small is arithmetic,
and the harness now names it: **2–5 adult women at t=0**, and a woman leaves the
pool for **280 days of gestation + 730 days of lactational amenorrhoea ≈ 2.8
years** per child, so the pool is **0 at every later sample on all three seeds**.
`withMan ≈ 0` is what a 1.5-day ovulation window sampled once per 100 days looks
like over an empty pool. **No fertility constant was touched and none may be** —
the next unit is fauna (a second calorie source and a consumer for the flora), and
the composition finding is recorded for the owner, not acted on.

**What did not change.** No engine line, no state field, no renderer, no asset, no
UI, no fertility parameter, no content. The world the owner watches is identical
this session.

**Audits.** Cap: 636 raw hits, the same annotated families as sessions 119–121,
`populationCap|MAX_ENTITIES` 0 in the source trees. Sandbox: 473 raw hits for the
twelve words, all annotated (351 `quest` are `question`/`request`, 69 `ending` are
prose, 30 `mission` are `transmission`, 20 `score` are the spawn-site score and
comments saying "not a score", the rest explicit negations); the idle run is the
suite's own `sim.test.ts` case (365 days, >30 events) plus this session's three
bands living 3 000 days with no player and no LLM. Fauna: 14 raw hits, the 8
known ones and 6 `weatherD…` false positives. Isometric, scale and art: not
applicable, declared. Full commands in `MEASURE.md` §"Session 122".

**Build / CI.** Run **47867093996** is green (8 min 9 s: typecheck, four test
shards, bundles, both `linux/amd64` images, boot check), and the measurement run
**47867095927** is green in 11 min. Nothing was built or tested outside CI; this
is a tooling-and-documentation change, so no deploy is requested.

**Next.** Unit 2 of the programme: the fauna.

### 2026-12-07, session 121 — the real-world programme is one plan, and it says what each unit owes

**What was wrong.** The documents held the owner's observations and two roadmaps,
but no single plan. Session 119 wrote a list of four steps (demography, then
construction, then visibility/invention, then growth); session 120 inserted the
fauna and re-numbered the cycle, noting in a blockquote that "the construction
step is the *third* step of the cycle, not the second". A reader — or a future
session — had to reconstruct the order from two texts that disagree on their
numbering, and no document said *where in the repo* each step lives or *what
falsifies* it. That is the difference between a wish list and a programme.

**What was built.** Nothing in code. `project_vision.md` gains
§"The real-world programme (canonical, 2026-12-07)": the owner's four sentences
kept verbatim, the constitution's four clauses they map onto (a biosphere with
producers and consumers, people who change because they lived, objects invented
before built, growth as carrying capacity), the diagnosis in one paragraph, and a
table of the five units with — for each — the capability, the files it lives in
(`packages/world/src/fauna.ts`, `BodyWorld.setHerds`/`LocalSense.game`,
`SimState.herds`, the render module; the interpreter and a new `structure.ts`; the
demography harness), the observable proof it owes and the milestone it belongs to.
It also states the measurement that opens the cycle (≥3 seeds × ≥1 000 days,
`withMan`/`pregnant`/`nursing`/births/deaths by cause and age) with the two
legitimate verdicts — **equilibrium** or **bug** — and the explicit prohibition on
tuning a fertility constant to force a curve. The anti-patterns are written before
the code: fauna as decoration, construction as content with named kinds,
invention as a cutscene, growth as a dial, and — for all five — any objective,
quest, score, unlock or win/lose condition.

**What did not change.** No code, no state, no renderer, no asset, no run and no
measurement. The demography verdict of unit 1 remains owed; the fauna's "done"
clauses stay as §"Session 120" wrote them.

**Audits (re-run, static).** Cap: 636 raw hits for `cap|MAX_|slice(|limit` in the
three source trees, all of the annotated families, and the only
`populationCap|MAX_ENTITIES` occurrences are the two purity-test lines that forbid
them. Sandbox: 473 raw hits for the twelve words, all words of `question`,
`transmission`, prose, the spawn-site `score` (a physical ranking, not a player
score) or explicit negations ("is not a game over", "no rank that unlocks a
conversation"). Fauna: 8 hits, all comments, a prompt example and a memory-test
fixture. Full commands and annotations in `MEASURE.md` §"Session 121".

**Documentation-only.** No rebuild and no restart are requested.

### 2026-12-07, session 120 — the three gaps are audited, and a real world has an order

**What was wrong.** Session 119 left three observations of the owner in the
documents as three separate notes: the band does not grow, nothing is built, there
are no animals. Each was true and none was *audited*, ordered or given a "done"
clause. A future session could therefore have opened the construction unit before
the demography number existed (and tuned a constant to make a curve), or written a
fauna that was a sprite layer with no consequence, and no document would have said
no. The epistemology of this project is "the repository wins over memory" — and the
repository said less than the owner did.

**What was built.** Nothing in code. An audit and a dated, binding roadmap:

- **The audit** (`MEASURE.md`, "Session 120"): `grep -rn "fauna"` over `packages`,
  `apps`, `scripts` → **0** identifiers; the only wolf in the repository is a line
  of a memory fixture (`packages/memory/test/memory.test.ts:56`). The tile carries
  plants and stones only, `groundFood` is plant productivity, `localSense` reads no
  animal, `INTENT_ACTIONS` has no verb that touches one, and the renderer paints
  none. Construction: no `Structure` record, no `work`/`make` verb, and
  `create`/`bind` are refused by the interpreter *until they have a consumer* —
  the consumer was never written. Reproduction: the mechanism is present, uncapped
  and conservative (fertile window 13–45 years, 1.5 viable days of a 29.53-day
  cycle, `CONCEPTION_HAZARD_PER_H` 0.006, `MATING_DISTANCE_TILES` 2.2, reserve and
  health gates, 280-day gestation, 730-day lactational amenorrhoea), so the flat
  band is a question for a measurement, not for a constant.
- **The order** (binding, `project_vision.md` §"Session 120", D1): **measure →
  biosphere → construction → invention → growth as evidence.** Each step supplies
  the number the next is judged on: the demography verdict, a second calorie source
  and a consumer for the flora, the first consumer of `create`/`bind`, a thing for
  the verb to make, and only then a population curve that proves something.
- **The decisions** (D2–D6): fauna is **biology, not culture** (a species is a
  physical classification with a climate envelope, like `TreeSpecies`; the *word*
  is the world's, through the lexicon, and no behaviour is scripted); fauna is
  **simulated, never decoration** (it grazes the flora a body forages, it is matter
  a body can take with conservation, it is a danger the physiology feels, it is
  perceived); the animal population is **derived from the seed and the minute** and
  only the world's *change* is state (a herd taken, a ground grazed), so the
  infinite world stays infinite and a replay draws the same animals; it is drawn in
  the **true 2D isometric world at true scale**, 8 directions, a walk cycle, a
  per-object shadow from the same ephemeris, LOD on detail only, no runtime 3D; and
  the S0 gate's *minimal flora/fauna* clause is **declared debt**, not silently
  absorbed.
- **The design sketch** (for the next session, not built): `fauna.ts` with a
  species envelope and a biome mix, a territory grid, `herdAt`/`herdsNear` as the
  one query the senses and the renderer share, a grazing share read by the food
  formula, `FaunaMark` as the state, `BodyWorld.setHerds` with the same
  reference-comparison contract as `setPicks`, `LocalSense.game`, one take in the
  forage branch, `SimState.herds` in the snapshot and the digest, a camera-local
  `render/fauna.ts` + `faunaart.ts`. The "done" clauses and the tests are written
  down before the code, as the constitution asks.

**What is still owed.** The demography verdict (three or more seeds, 1 000+ days,
`withMan`/`pregnant`/`nursing`/births/deaths by cause and age, food and water
stress), and every fauna clause above. No claim of a working world is made by this
session: it claims only that the gaps are now written where a session cannot lose
them.

### 2026-12-07, session 119 — a place can split, so the world can hold more than one

**What was wrong.** The place was singular in the code even where it was plural in
the world. `activeCamp` returned *the* held place (the last record nobody had
left), `stepCamp` regarded that one record, `foundCamp` closed "the current one",
`rehome` moved everybody onto the new ground, and a boot rehomed the whole band
onto the last open camp. So a ground that failed could only move the *whole*
place: a band too large for its ground had nowhere to send the mouths it was
failing, only to walk all of itself to a fresher patch. A world could therefore
never hold two places at once, and the S6 primitive could not grow into
settlements that coexist.

**What was built** (`packages/world/src/camp.ts`, `apps/server/src/sim.ts`,
`CAMP.SPLIT_MIN_HOLDERS`). The place is now plural, derived from the bodies:

- `openCamps(camps)` — every place somebody still holds; `campOf(camps, id)` — the
  place a body's own `campId` names; `currentCamp(camps, bodies)` — the held one
  with the most living holders, for the single number a screen reports (camera,
  World drawer); `holdersOf(camp, bodies)` — the living holders of one place.
- `comersTo(world, from, mover, bodies, tick)` — **who takes a new ground**, decided
  by two facts and nothing else. A **spent** ground (`SPENT_PICKED`) is spent for
  everybody, so the place moves whole. A **hunger** is per body: the adults under
  `HUNGRY_RESERVE` are the mouths the ground is failing, so those go, with the
  body that walked the errand and with any child whose mother goes (a fixpoint over
  `motherId` — a child does not walk off alone). The fed keep a ground still
  feeding them. A goers' set smaller than `SPLIT_MIN_HOLDERS` (4) is not a place:
  the whole camp moves, exactly as before. A floor on a *founding*, never on the
  state.
- `stepCamp` regards **every** open place on its own clock (`regardCamp` per
  record): each has its own ground, strain and patience, and one place failing
  says nothing about another.
- `takePlace` uses `comersTo`: a split opens the new ground beside the old one
  (`foundedCamp`) and leaves the old open for the stayers; a whole move closes it
  (`foundCamp`). Only the comers are rehomed. The `camp` `taken` event now carries
  `moved`, `stayed`, `split`, `because` (`whole`/`hunger`/`spent`/`small`) and
  `fromId`. A ground another place already holds is not founded twice: the walker
  joins it.
- A boot no longer rehomes everybody onto one camp: each body keeps the ground its
  own `campId` names (`campOf`), so a plural world reloads plural.

**What measuring found and fixed.** Removing `activeCamp` broke three real
consumers that still asked for "the" place — `apps/server/test/camp.test.ts`
(seven call sites), `scripts/measure-demography.ts` and `scripts/measure-ground.ts`
— and the typecheck went red until each was moved to `currentCamp`/`openCamps`.
The demography harness now also prints `open` (how many places are held at once),
which is the number this unit makes possible. The temporary probe that asked
whether a split *could* fire was replaced by a committed harness,
`scripts/measure-split.ts`, which reads the `camp` events the world emits.

**Measured** (`packages/world/test/camp.test.ts` + `apps/server/test/camp.test.ts`,
gateway off, the real runtime through `stepRuntime`). Deterministic hunger strain
over an 18-holder place: **10 moved, 8 stayed, `because: 'hunger'`, 2 places
open**, the old ground `until === null`, movers and stayers each anchored to their
own place, and after `prepareSave` → `createRuntime` **both places come back and
every body keeps its own `campId` and anchor** (the split survives the reload).
Spent ground still moves the whole place (control). **Honest limit:** a natural
run at the spawn band (17–18 people) does **not** strain its ground within 200–300
simulated days (band 17 → 17, 1 ground, 0 moves; `scripts/measure-split.ts`), so
the split is dormant in a trivial run — it fires when a ground actually fails only
part of its band, which takes a band that has outgrown or degraded its ground.
Natural moves that far outlive this session's window; the mechanism is proven by
the strain-driven runtime test and fires under strain, not asserted.

### 2026-12-07, session 118 — the world can tell its keeper that something is wrong

**What was wrong.** Two things, one declared and one structural. The declared
debt: the durable copy failed *visibly* (`/api/status`, the log) and never
*announced*, so a cloud that had been refusing uploads for an hour was invisible
to anybody not reading a panel. The structural one: the constitution's §"MCP
gateway" — a first-class optional client in `packages/mcp`, used outside the tick,
with `MCP_GATEWAY_URL`, `MCP_ENABLED`, timeout, allowlist, retry, circuit breaker
and cache — had no code at all: `apps/server/package.json` did not depend on it
because the package did not exist.

**What was built.** `packages/mcp` (`@ais/mcp`): `config.ts` reads the environment
(off by default, an empty allowlist allows nothing, `safeUrl` strips credentials
and query from anything shown) and `client.ts` speaks the streamable-HTTP
transport — one `POST` per JSON-RPC message, `Accept: application/json,
text/event-stream`, an `initialize` handshake that is shared by concurrent first
callers and retried as a read, `notifications/initialized`, a session id carried on
every later request, and answers parsed from either a JSON body or the `data:`
lines of an event stream. Failures are **values** (`disabled`, `not-allowed`,
`breaker-open`, `timeout`, `network`, `http`, `protocol`, `tool-error`); the
allowlist is checked before a byte leaves the process; `tools/call` is sent once
and never cached, `tools/list` is cached (`MCP_CACHE_MS`) and retried
(`MCP_RETRY`); the breaker opens after `MCP_BREAKER_FAILS` transport failures,
doubles its sentence with jitter up to `MCP_BREAKER_MAX_MS`, and needs two answers
in half-open to close. A refusal **by the tool** (`isError`) is answered by the
gateway, so it scores a success and never benches a healthy gateway. On the server
side `apps/server/src/alerts.ts` is the queue: `push()` is synchronous and dead
cheap (called by the save clock), a `setInterval(...).unref()` drains it, a line
whose text was sent within `MCP_ALERT_COOLDOWN_MS` is suppressed, the queue is
bounded (a budget of *messages*, never of state), a refused line is dropped rather
than re-sent, and `redact` removes URL credentials, bearer tokens, `token=`-style
pairs and unlabelled long blobs. `Backup` announces a *crossing* once per episode
(failure and recovery, no line per retry), the server wires it only when
`MCP_ENABLED=1`, `/api/status` gained the `mcp` and `alerts` blocks, `close()` stops
the alert clock and bounds the final flush at 10 s, and Admin → Diagnostics has a
gateway panel (state, requests, answers, refusals, cache hits, alerts
sent/failed/waiting) with its keys in both languages.

**What the same session found, six hours late, and fixed.** While writing the
above, the deploy host was in a restart loop: the unit had failed at 05:39 CET,
the server container had restarted **1 419** times and the world had been down
for six hours with `502` at the edge and nothing said on any channel. The cause
was not a bad copy — a hand-run restore of the same object came back byte for
byte — but the **memory peak of a cold boot**: `unpack()` called
`gunzipSync(readFileSync(gz))`, so the archive (47 MB), its contents (432 MB) and
the database SQLite then opened lived at the same time, and on this host the live
database is a tmpfs whose pages are charged to the same `mem_limit` (1 280 m).
The kill landed mid-unpack, the restart repeated it, forever. Verdict:
**rewritten**. `gunzipFile(gz, out)` streams the expansion
(`createReadStream | createGunzip | createWriteStream`), so the restore costs a
16 KB pipe whatever the world weighs; the `finally` that deletes the download is
now reached only after the stream ends (`return await this.unpack(gz)`), which the
old synchronous body never had to think about. `apps/server/test/restore-memory.test.ts`
proves it instead of asserting it: a child process (`VmHWM` is a high-water mark
and a shared test process is already above the line) unpacks a **384 MB** world
through the real module and reports the mark, which must rise by **less than
64 MB**. On the host: stack stopped, `/data` emptied, unit started — the world
came back from the cloud at tick **218 394** with the session-117 digest, which
is also the first cold boot this deployment has survived since the world grew
past ~300 MB.

That cold boot also found the second half of the same bug, by watching it:
`docker stats` every five seconds from the first byte, `43.6 MiB → 1.075 GiB` of
a 1.25 GiB ceiling, settling at 726 MiB. The stream removed the archive from the
heap, but `VACUUM INTO` still needed a **full second copy of the database**, and
the first save after a restore froze the world into `/data` while the restore was
still warm. `scratchDir()` now writes that image where `BACKUP_FALLBACK_DIR`
points — the SSD the deployment already mounts for the last-resort copy — and
keeps the tmpfs for the 47 MB gzip, so the peak no longer carries the world
twice. With no fallback configured the image goes beside the world exactly as
before, and a disk that cannot be written is not a reason to stop backing up
(the world's own directory is the fallback for the fallback). Moving the image
does not move the one already written: the deploy that carried this change found
a 422 MB `.snapshot.db` from the previous version still sitting in the tmpfs, so
`Backup.reapScratch()` now clears `.snapshot.db` and any unfinished
`.restore-<pid>.db` from the world's directory at boot — scratch is not state,
and `world.db` and its `-wal`/`-shm` are never touched.

**What was deliberately not done.** No other capability was switched on: nothing
outside the tick calls `tools/call` yet except the backup's warning, because the
constitution also says a feed must be *validated and have provenance*, and that is
its own unit. The default deployment stays `MCP_ENABLED=0` — the documented
"gateway off = identical game". And the journal's 382 MB is **not** compressed
here: it is measured, written into §8 as the next unit, and left lossless until
that unit exists, because a replay must not change shape in the same commit that
changes how a boot reads memory.

**Verified in CI** (the only place anything is built or tested): typecheck of the
new package (it is in `npm run typecheck`), `packages/mcp/test/client.test.ts`
(18 cases against a stub gateway on `node:http`: config defaults, allowlist refusal
before any request, one handshake and a reused session, an SSE answer, a tool's own
refusal, the configured notification tool, read-only retry, an act sent once under
a 500, timeouts that open the breaker with **zero requests** while it is open,
half-open closing after two probes, fact-cache hits and bypass),
`apps/server/test/alerts.test.ts` (queue without waiting, one line per cooldown,
bounded backlog, a refused line neither retried nor silenced, the own-clock drain,
redaction of four secret shapes, empty lines dropped), the two new cases in
`apps/server/test/backup.test.ts` (one announcement per episode and one on
recovery, silence when nothing failed) and `apps/server/test/mcp-wiring.test.ts`
(a dead gateway at `127.0.0.1:1`: same world, same tick, same digest; the alert
counted as failed; a non-allowlisted tool refused with `refused: 1`);
`apps/server/test/api.test.ts` now pins the off-path (`mcp.enabled === false`,
`alerts === null`).

### 2026-12-07, session 117 — a meal can be picked for the person a mind named

**What was wrong.** The will could name the person to feed (session 115), but the
gift was one thing only: matter leaving the store the giver happens to carry. An
order given to a body whose store was at its own floor died at
`hasSomethingToGive`, and a gift always cost the giver its reserve. Measured on
the shipped engine before writing anything, the gap was the whole unit: with the
old store path, the pick did not exist at all, and the harness's `--pick` mode had
nothing to ask for.

**What was built.** `Intention.pick` (`zod`, `nullish`, kept only for a `share`
that names a person; `pick` with a place and no person is refused as
`no-person`). When the order is taken and the hands are free, the body is sent to
gather (`pursueIntent`, `'share'` case): it scans for a walkable patch with food,
puts the person's id on `Body.handFor` and on `shareOf`, and orders `forage`. At
the end of the gather, `keepFor` keeps the named person's part of the handful
**before** any creditor's, out of what the reflex left at the patch — a debt is
kept once and never twice, a name is the claim the order created. The carrier
walks to the person (`decide` section 6b, `HAND_SEEK_TILES` 24, room and
failing checks), and on arrival the meal leaves the hands through `payFromHand`
(`exchange`, at most `SHARE_MAX_KCAL` a step, the event marked `keptFor`), never
from the store. A name that no longer means a living body going under is dropped
in every place it is read (`eatFromHand`, the post-step pass, `keepFor`,
`decide`), and both death paths clear it. Conserved to the calorie, and the
`keptFor` marker is what the chronicle and the harness read to tell a picked meal
from a debt settled.

**The defect the measurement found.** The first run of the new path delivered
**0 meals out of 3 errands, all `expired`**. Tracing the errand step by step
(`at`, `goal`, `engaged`, `hand`, `hand`-for) showed the name dropped on the very
first step: the post-step hand pass treats "no meal in the hands" as "no name on
them", and while a body is gathering the hands are legitimately empty until the
patch is picked. `gatheringFor()` is the witness (name on the hands, same name on
the errand, the work in hand), and the pass now keeps the name while the meal is
being gathered. A second defect surfaced on seed 7: a reflex dividing the handful
at the patch (`handOver`) set `handed != null`, and the old `kept = handed ? 0 :
keepForDebt(...)` left **nothing** for the person the mind had named — the order
was defeated by a reflex. `keepFor(body, available, bodies, sharedAtPatch)` now
keeps the named claim out of what the reflex left, and applies the
"never twice out of one handful" rule to a **debt** only.

**The numbers.** `npx tsx scripts/measure-share-named.ts --days 60 --seeds
1234,42,7,99 --pick`, gateway off, Node 24 (the workstation; the suite and the
build remain CI-only, and numbers are not compared across Node majors), and the
same four seeds in the session-115 store mode as the control:

| seed | mode | offers | picked | picked kcal | to the named | wrong mouth | outcomes | alive | mean / min energy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1234 | **pick** | 35 | **2** | **173** | **2** | **0** | fed-gathered 2, target-recovered 4, expired 3, still-walking 1 | 17 | 0.414 / 0.169 |
| 1234 | store | 32 | — | — | 7 gifts (2 413 kcal) | 0 | fed 7, target-recovered 6, expired 1, replaced 1 | 18 | 0.515 / 0.265 |
| 42 | pick | 4 | 0 | 0 | 0 | 0 | — | 18 | 0.981 / 0.958 |
| 42 | store | 4 | — | — | 0 | 0 | — | 18 | 0.981 / 0.958 |
| 7 | pick | 4 | 0 | 0 | 0 | 0 | target-recovered 2 | 18 | 0.984 / 0.963 |
| 7 | store | 3 | — | — | 1 (367 kcal) | 0 | fed 1 | 18 | 0.964 / 0.874 |
| 99 | pick | 4 | 0 | 0 | 0 | 0 | target-recovered 1 | 18 | 0.979 / 0.884 |
| 99 | store | 7 | — | — | 1 (93 kcal) | 0 | fed 1, target-recovered 2 | 18 | 0.980 / 0.961 |

Reading: on the one seed where the band is hungry enough for the mechanism to
fire, **both harvested meals reached the person the mind named and neither went to
a wrong mouth**, and the store was never opened for them. The pick is slower by
nature — a `FORAGE_MINUTES` gather plus the walk — so the person often eats on
their own first (`target-recovered` is the largest closing column), and three of
four seeds offer almost nothing (4 failing-in-sight hours in 60 days). The one
store gift on the pick run fed a mouth other than the named one: the older path
still pays the emptiest mouth in reach at the handover, which is why the unit is
about the hands, not about replacing the store gift.

**Honest limit, recorded.** **No survival gain is claimed.** The picked run on
seed 1234 ends with **17 living and one hypothermia death** against 18 and none
for the store run, with a lower mean energy (0.414 against 0.515): gathering for
somebody keeps a body on the patch and on the road instead of on its own needs.
What the unit buys is that a gift no longer has to cost the giver its reserve, and
that the choice of whom stays the mind's.

**Tests.** `packages/world/test/share-kept.test.ts` (15 cases): `pick` refused
without a person and for an id the observation never carried; a picked order sends
the body to gather with the name on its hands and leaves the store untouched; a
superset order still leaves from the store; a body going under gathers for nobody;
the handful keeps the named person's part and nothing reaches their mouth yet; the
carrier walks to the named person and not beyond `HAND_SEEK_TILES`; the meal goes
to the named person only, the two stores agreeing to the kcal; a recovered person
is not a claim on the carrier's food; one person's meal never feeds another
failing mouth; **the name survives an empty hand while the meal is being
gathered** (the defect, pinned); **the handful is kept from the order to the end**;
and a second order waits while the hands carry the first person's meal.

### 2026-12-07, session 116 — a carried meal is taken to the one it is owed

**What was wrong.** Session 113 put a debt's worth of food in a body's hands
(`Body.handKcal`) and paid it wherever the two met, but **nothing made the carrier
go to the creditor**: the walk never turned toward the person owed. Measured on
the shipped engine before writing anything, the gap is real — a meal was handed
over only when a forage or a band's own drift happened to bring the two together,
and the debt sat in the hands. The gap was written in README §8 as "nothing makes
a body *seek* its creditor (the carried meal waits for a meeting, it does not
change the walk)".

**What it is now.**

- **A reflex, not a new store.** `'repay'` joins the body verbs beside `'mourn'`:
  a body that owes, is not itself failing (`SHARE_RECEIVER_BELOW`), still carries
  at least `SHARE_MIN_KCAL` and has nothing more urgent on it sets the creditor's
  own position as its goal. It is *below every need and every social moment and
  above the idle hour*, which is exactly where a quiet purpose belongs — a body
  that is hungry, thirsty, cold, hurt, nursing or mourning does not walk anywhere
  for a debt.
- **The step re-reads the creditor.** `stepBodies` asks `creditorOf` again every
  step, so a creditor who walks is followed rather than a stale coordinate
  chased; within `REACH_TILES` the body stops (`engaged`) and the post-step hand
  pass pays up to a share a step through `exchange`. A creditor dead, absent,
  no longer owed, a carrier whose hands emptied, or one that has fallen under the
  floor all end the errand and hand the body back to `decide`.
- **The radius is a parameter, the absence of one is honest.** `HAND_SEEK_TILES`
  (24) bounds the walk: a creditor further away is not chased and the meal waits
  in the hands exactly as in session 113. 0 disables the seeking, which is how
  the mechanism is measured against itself. It is a radius of behaviour, not a
  cap on carriers, debts or the simulated state.
- **A full creditor is not walked to.** Found while auditing the unit against its
  own step: the hand-over pass refuses a payment the creditor's store has no room
  for, so a carrier that arrives at a full body would stand beside it, re-decide
  the same errand every `DECISION_MINUTES` and pay nothing for as long as the
  store stayed full. The seek now requires room for a mouthful at the decision and
  at every step of the walk; when the room is gone the errand ends and the body
  lives its own hour. Pinned by a case in `repay.test.ts` (8 tests).
- **On screen** the walk is announced: a badge (a morsel and an arrow turned
  back), a sheet label, an inhabitants-drawer verb and a chronicle verb, EN and
  IT. The metabolism that already treats a travelling action as walking treats
  `'repay'` the same way, and the water cost of exertion too, so the walk is paid
  for like any other.

**Measured.** 30 days, gateway off, Node 24, the same seeds and the same harness
with the seeking **off** (`scripts/measure-hand.ts --noseek` sets
`HAND_SEEK_TILES` to 0 before the world is seeded):

| seed | seeking | seekers | meals from hands | kcal | peak hands | debt standing | debtors | alive | mean / min energy | deaths |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1234 | **on** | **17** | 143 | 13 704 | **373** | **353** | 12 | 17 | 0.959 / 0.836 | 1 hypothermia |
| 1234 | off | 0 | 162 | 15 669 | 415 | 636 | 12 | 18 | 0.946 / 0.850 | 0 |
| 7 | **on** | **2** | 6 | 480 | 229 | 22 | 1 | 18 | 0.962 / 0.875 | 0 |
| 7 | off | 0 | 4 | 338 | 124 | 0 | 0 | 18 | 0.965 / 0.812 | 0 |

Reading: on a well-fed seed **17 bodies walk a carried meal to a creditor**, the
hands never bulge as far (peak **373** against 415) and the debt still standing at
the end of the run is **353 instead of 636 kcal** — the payments happen earlier, on
the walk, instead of piling up in the hands until a chance meeting. Seed 7 is the
quiet control and moves the other way on six meals against four (22 against 0 kcal):
there the band is fed, the debts are crumbs and three meals are not a signal.
**No survival gain is claimed**: on seed 1234 the walking run ends with **17 living
and one hypothermia death** against 18 and none, and the carrier's own minimum
energy is a little lower (0.836 against 0.850), because a body that goes to its
creditor is not foraging. The counts are of **chronicled** handovers
(`SHARE_EVENT_GAP_MINUTES` allows one line per pair per four hours), so they are a
floor of the matter that moved, not a total.

**What it costs.** One verb in `BodyAction`, one reflex block in `decide`, one
branch in `stepBodies`, two `metabolicW`/`metabolize` list entries, one parameter,
one `creditorOf` call (the helper of session 113, unchanged), four labels in both
languages, one `--noseek` flag and a `seekers` counter in the harness, one test
file (8 tests). No new store, no change to `exchange`, to the ledger, to the
snapshot shape or to the digest.

**What is deliberately not there yet.** A mind cannot ask a body to keep a portion
for a named person, and nobody chooses companions by what they owe: obligation,
property and reciprocity by debt remain unwritten, one mechanism each.

### 2026-12-07, session 115 — a mind names the person to feed, not the place they stand

**What was wrong.** Session 114 gave the will a `share` verb and made it name a
**place**: a mind pointed at where a hungry person stood and the body layer fed the
emptiest store there. It was safe, and it was not the capability the constitution
asks for — the observation reported distance, posture, kin and a cry, never the
condition of a person, so a mind could not tell hunger from closeness and the
choice of *whom* to feed belonged to a reflex. The gap was written in README §8 as
"a reading of another body's condition in the will's observation".

**What it is now.**

- **The observation reads the body it is told about.** `Observation['others']`
  carries `condition: { energy, water, warmth, health, injury, failing } | null`,
  read from the same `Body` the world steps (`observe(world, body, tick, band)`);
  `failing` is the body layer's own floor (`SHARE_RECEIVER_BELOW`), so a mind and
  the gift that follows it read one threshold. A person only **heard** has `null`:
  the observation must not tell a mind more than the body perceived. The system
  prompt documents the field and the id to name.
- **A `share` can name the person.** `Intention.of` is validated (`of?: string`),
  refused as `unknown-person` when the observation never carried that id, and still
  refused as `no-place` with neither a person nor a place. `of` is kept only on
  `share`; on any other verb it is a sentence the body layer would ignore.
- **The body obeys the aim.** `Body.shareOf` (state, snapshot, digest) is the
  object of the errand: the step re-reads that person's position each step, so a
  walking target is followed, and `giveFromStore(giver, tick, band, targetId)`
  considers only that body. A named person already fed receives nothing (no reflex
  substitutes for the mind's aim); one who is gone ends the errand rather than
  becoming a gift at the old place; the three limits and the spent order are
  unchanged.
- **An agreement never overwrites a member's own live order.** The measurement
  found it on seed 1234: `applyCollective` wrote the group's intention over a
  member's intention issued the same turn, so a body walking to feed a person it
  had named handed nothing. The group now keeps any member whose own order is in
  force and not carried (`tick <= intent.until && !sharedBy`), the rule `carry.ts`
  already had; the place is still noted as the group's practice.
- **On screen** the sheet and the inhabitants drawer say who a carried meal is for,
  by the same door a mourned person is named by, in both languages.

**Measured.** 20 days, gateway off, Node 24, a harness asking one body per
simulated hour, each seed against the same seed untouched (`--off`):
**12 offers, 5 meals handed to the person the mind named (2 000 kcal), 0 wrong
mouths.** Seed 1234 → 7 offers, 2 let pass (the body was asleep or sheltering), 4
fed to the named person (1 600 kcal), 1 expired mid-walk; seed 42 → 0 offers
(nothing failing in sight, the negative control); seed 7 → 2 offers, both let pass
by reflexes; seed 99 → 3 offers, 1 fed (400 kcal), 1 named person recovered before
the giver arrived. **No survival gain is claimed**: seed 1234's minimum energy is
slightly lower with the mechanism (0.518 vs 0.546) and seed 99's is 0.071 higher
(0.501 vs 0.430). What is proven is that the choice of whom is the mind's and it is
obeyed.

**What it costs.** One optional field in the intention and its schema, one
`Body.shareOf` (with a default in `makeBody`/`makeChild` and in `normalizeBody`),
one condition reader inside `observe`, one branch each in `pursueIntent` and the
step, one `targetId` argument in `giveFromStore`, one guard in `applyCollective`,
one prompt paragraph, two labels and one `BodyView` field. No new parameter and no
migration: every threshold is exchange's.

**What is deliberately not there yet.** A mind cannot ask a body to keep a portion
for a named person (a carried meal is still a debt reflex), cannot weigh another's
hunger against its own errand, and does not pick companions by what they owe.
Obligation, property and companion choice by debt remain unwritten: one mechanism
each.

### 2026-12-06, session 114 — the will can order a meal given, and a group is never asked for one

**What was wrong.** Every social act of matter was a reflex: a share at the patch
it was picked from, a debt paid out of the hands where two bodies met, a mother
answering a cry. The body could give and **no mind could ask it to**, which was the
last place at S4 where "if a behaviour can be decided by the AI, it must be" was
unmet.

**What it is now.** `share` is in the will's closed vocabulary. It names the place
of the person to be fed (a share with nowhere to go is refused as `no-place`), the
body walks there and hands over part of its own store — at most `SHARE_MAX_KCAL`
per order, only what it holds above its own `SHARE_RECEIVER_BELOW` floor, only to a
body that is failing, through `exchange` so the account moves as the matter does.
The order is spent at the handover (`intent = null`): one sentence is one meal.
A group is never asked for it (`COLLECTIVE_ACTIONS` is the same list minus
`share`, refused as `not-a-group-act`), and the collective prompt now **reads that
array** instead of a hand-kept sentence, so the list a model is told and the list
the validator enforces cannot drift. On screen: a badge, a sheet label and a
chronicle verb, in both languages.

**Measured.** 20 days, gateway off, Node 24, a harness asking one body per hour to
carry a meal to the emptiest body it could see, each seed against the same seed
untouched: seed 1234 → **17 of 480 hours with somebody failing in sight, 5 meals
(1 475 kcal), debt 107 → 46 kcal, mean energy 0.775 → 0.811**; seed 42 → 0 gifts
(nobody failing in sight, the negative control); seed 7 → 1 meal (259 kcal), debt
5 → 2, mean energy 0.971 → 0.931 (the giver eats less). **No survival gain is
claimed**: nobody on these seeds was going under.

**What it costs.** One verb in two lists, one branch in `parseIntention`, one in
`pursueIntent`, one in the step, two functions (`hasSomethingToGive`,
`giveFromStore`) and one prompt line; eight tests. No new parameter, no new state
field, no migration.

**What is deliberately not there yet.** The will named a *place*: it could not read
another body's condition, so the choice of whom was the body layer's. That was the
next unit and session 115 closed it.

### 2026-12-06, session 113 — a debt can be paid away from the patch it grew on

**What was wrong.** Exchange (sessions 100 and 102) settled an account only in the
instant both bodies stood at the same patch: `exchange` was called from the pick
that divided a handful, so a body that owed a meal could pay it back **only if its
creditor happened to be within `SHARE_REACH_TILES` at the moment it picked food**.
A debt was real — it moved trust and it moved the order of who gets fed — but it was
a claim that could only be honoured on the one spot where food was gathered. The
band walks away from every patch; the ledger therefore could not follow it. Session
102 left the gap written in the README: "nothing carries food from one patch to
another, so a debt can only be paid at a picking".

**What it is now.** A picked meal can leave the patch in a pair of hands:

- **`Body.handKcal` is a store beside the stomach.** It is state (snapshot, digest,
  `BodyView`), conserved to the millicalorie: what leaves the handful enters the
  hands, what enters a mouth leaves the hands, and the body layer's own metabolism
  never reads it. It is not a second stomach and not a reserve — `energyKcal` is
  the only store appetite and fatigue see.
- **What is kept is bounded by the debt, not by greed.** `keepForDebt` keeps only
  when the picker is not itself failing and has a living creditor, and takes
  `min(handful × HAND_KEEP_FRACTION, room under HAND_KCAL_MAX, debt still standing)`.
  A body that owes nobody keeps nothing, so carrying cannot become a hoard; the
  cap is 800 kcal and half a handful.
- **The hands are eaten before the body goes under.** `eatFromHand` runs every step
  after the environment is read: a carrier under `SHARE_RECEIVER_BELOW`, or one who
  owes no living body any more, eats what it carries (glycogen first, then fat at
  `FAT_FROM_SURPLUS`). A carried meal is food, never a weight that starves its
  carrier; a debt is a place in the queue, not a claim on a failing body.
- **Payment where the two meet.** A pass after spacing walks the band: a body with
  hands over `SHARE_MIN_KCAL`, a living creditor, and the creditor within
  `SHARE_REACH_TILES` gives `min(hand, creditor's room, debt, SHARE_MAX_KCAL)`,
  the creditor's store grows by exactly that, and the transfer goes through
  `exchange` so the debt is cancelled by the same call that has always cancelled it.
  The chronicle records the share with `fromHand` and, when it settles the account,
  `repaid`.
- **One handful is divided once.** When a share already left the patch at the
  instant of the pick, nothing is kept for the hands (`handed ? 0`): otherwise the
  same handful paid a debt twice — once at the patch, once when the two met — and a
  test caught the extra 10.7 kcal. The meal is either divided where it was picked
  or carried, never both.
- **A hands payment is the debtor's own food, not a patch share.** The payment pass
  does not consult the creditor's hunger: the debtor is handing over matter it
  already holds, so it is not in competition with a hungrier body around a plant.
  Only the debt, the creditor's room and `SHARE_MAX_KCAL` limit it. (A hunger gate
  was tried first and reversed: it left a creditor at half a store unpaid and
  contradicted three hand tests.)
- **A crumb is eaten, not carried.** The bond's own decay (τ = `BOND_TAU_DAYS`) can
  make the debt fall a fraction below the hands after a payment; a residue under
  `SHARE_MIN_KCAL` is swallowed into the store and the hands are emptied, and a
  debt under `SHARE_MIN_KCAL` is not a claim at all. Without this a carrier would
  walk for days holding 0.3 kcal it could never hand over.
- **The dead carry nothing.** Both death paths empty the hands; `normalizeBody`
  gives an old snapshot `handKcal: 0` rather than inventing a carried meal.

**Measured, and what it says.** 30 simulated days, gateway off, Node 24 (the
workstation), the band stepped as the server steps it (`scripts/measure-hand.ts`),
the same seed read with `HAND_KEEP_FRACTION` on and set to 0:

| seed | meals from hands | kcal from hands | carriers | peak hands | debt standing on / off | debtors | mean energy on / off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1234 | 162 | 15 669 | 17 | 415 | **636 / 5 574** | 12 / 16 | 0.946 / 0.950 |
| 7 | 4 | 338 | 3 | 124 | **0 / 47** | 0 / 1 | 0.965 / 0.978 |

18 living, no deaths, on either seed. The account is not emptied — the band keeps
trading meals in both directions — but carrying removes most of the standing debt
on a well-fed seed and all of it on a quiet one, and the demography does not move:
this unit buys a way to settle an account, not survival. A 2-day smoke run on seed
1234 produced 7 meals from hands (729 kcal), so the mechanism is not a 30-day
artefact. The counts are of **chronicled** handovers (`SHARE_EVENT_GAP_MINUTES`
allows one line per pair per four hours), so they are a floor of the matter that
actually moved.

**Tests.** `packages/world/test/hand.test.ts` (14) pins: a body keeps a share when
its creditor is away and keeps none when the creditor is not owed or the body is
failing; what is kept is never more than the debt, never more than
`HAND_KCAL_MAX`, and never more than `HAND_KEEP_FRACTION`; a payment conserves to
the millicalorie (hand lost = creditor received), is never more than the debt, the
creditor's room or `SHARE_MAX_KCAL`; hands are eaten when there is no living
creditor and when the carrier is failing; a corpse is paid nothing and a death
empties the hands; two identical worlds produce the identical digest; and
`normalizeBody` maps an old snapshot to 0, keeps a real value and rejects a
negative one. The determinism test reads the new field through `hotState`, so the
carried meal is in the state hash by construction.

### 2026-12-06, session 112 — standing is how many people followed, not how many times

**What was wrong.** Session 111 gave a body *standing* when its lead was taken,
but the record it kept was a **counter of events** (`follows`) and it was credited
the moment `carry.ts` handed the order out, before anybody had walked. Two defects
followed. A single devoted follower could cross the threshold by following the same
body repeatedly, and being handed an order counted as following it even when the
body never adopted the place. At day 20, 13–17 of 18 adults held some standing and
"a leader everybody has" was nobody. The session wrote the caveat down and promised
a unit that counts **distinct followers** without changing the interface.

**What it is now.** A follower is a **person who actually went**:

- **`Standing` is a set of people.** `{ followers: { id, at }[] }`, one entry per
  distinct body with the minute it last fell in, sorted by id so that the same band
  in the same state hashes to the same record on every machine and every replay.
  `noteFollow` renews the entry of a person already present instead of adding
  another, so ten steps behind the same lead are one person. `standingOf` counts the
  distinct people still inside `LEADER.FORGET_MINUTES`, each on its own clock. This
  is the anti-degeneration property the tally lacked: it takes three different
  people, not three occurrences.
- **Credited on adoption, not on hearing.** `carry.ts` hands an order to every body
  that sees it and holds no plan of its own, but the body layer only *adopts* the
  shared place when its own reflex was about to take that action and the ground can
  be walked to (`sharedSpot`). The credit now happens in a pass **after the whole
  band has acted**, and only for a body whose own step took the order's action and
  rounded place. The intent carries a `credited` flag, so a person walking behind
  the same order for an hour is still one follower and only a new order counts that
  person again. The module's own words — "the people who actually walked where this
  body was going" — are now true.
- **The dead do not follow.** The per-tick fade is handed the set of living bodies,
  so a follower that dies is dropped at the next pass instead of counting for a
  month. Standing is a headcount of the living.
- **The past is not invented.** A snapshot carrying the old `{ follows, lastAt }`
  shape starts empty under the new record (`normalizeBody`): the world is not given
  a headcount it never took. A current record is kept, malformed entries dropped,
  ids sorted. No schema change.

**Measured, and what it says.** 20 simulated days, gateway off, Node 24 (the
workstation), the band stepped as the server steps it (`scripts/measure-collective.ts`):

- seed 1234 → 77 groups, 8 divided decisions, **4 led** (`ledOfDivided` 0.5), **2
  distinct leaders**, mean 4.5 distinct followers; day-20 distribution `[11, 8, 6,
  5, 5, 5, 5, 5, 5, 4, 4, 2, 2, 2, 1, 1, 0, 0]`, **11 of 18** crossing
  `MIN_FOLLOWS` (the top body was followed by 11 distinct people in 20 days).
- seed 42 → 66 groups, no divided decision (cohesive); **4 of 18** cross.
- seed 7 → 79 groups, 1 decision where the leader agreed with the majority (no
  override); **6 of 18** cross.

Against 13–17 of 18, the threshold now excludes a large minority and only two
bodies were actually followed by a group on seed 1234. The honest limit is written
in project_vision and MEASURE: a small, tightly connected band still gives most
adults *some* standing (16 of 18 on seed 1234 had at least one follower), so the
mechanism turns on the relative order within a group and falls back to the majority
when nobody has three actual followers.

**Tests.** `packages/world/test/lead.test.ts` (17) pins the pure mechanism: one
person counted once however often they follow, sorted ids, a stale follower not
carried over, each follower fading on its own clock, a dead follower dropped, and
the threshold read as people. `apps/server/test/lead.test.ts` (4) adds the
end-to-end invariant over four simulated days: no body is its own follower, every
recorded follower is a real body, ids are distinct, and the band credited something.
The change is deterministic: the follower list is sorted and the credit pass reads
the band's own order.

### 2026-12-06, session 110 — the journal is a record, and the will reads it in pages

**What was wrong.** Session 108 gave the runtime a window on the journal and left
the reader behind. `decision_journal` is the append-only record of every
deliberation the world has used (12 967 entries on the deployed world), but
`/api/admin/will` answered `rt.sim.journal.slice(-limit).reverse()` — the tail of
128 the process holds — so the first decisions of the world were unreachable from
the interface, and the panel could not distinguish *the world has 12 967
decisions* from *the process holds 128*. Session 109 had just closed the same
shape on the chronicle; this session closes it on the journal, which session 108
had named as the honest next S9 unit.

**What it is now.** The record answers, and the route answers one page of it:

- **A cursor on the record's own order.** `Store.pageJournal(worldId, {before,
  limit})` walks `seq DESC` from `before` (exclusive) through the
  `decision_journal` primary key, so a page is an index range and not a sort of
  the history, and the next page is the oldest `seq` this one carries.
  `countJournalOlder` is the exact answer to "is there a further page": a page the
  size asked is not proof that nothing older exists.
- **The live head is part of the page.** Entries the world produced since its
  last save are not rows yet (`applySavedWorld` writes
  `journal.slice(journalLoaded)`), so a reader that only read the table would be
  stale for up to a save interval. `liveJournal(rt)` gives those entries the `seq`
  the record will give them, and the route merges them **ahead** of the table page
  — they are newer than any row. `page.inMemory` states the window side by side
  with `page.total`, so the interface can show that a page is a view and the table
  is the record.
- **`WILL_PAGE_ROWS` (25, asked for at most 100)** bounds a payload, exactly as
  `CHRONICLE_PAGE_ROWS` does; the store clamps at 200. Nothing is deleted,
  nothing is shortened, and the digest continues to fold the whole table in
  pages of 64.
- **The screen holds pages.** `apps/web/src/ui/willpages.ts`: the head a refresh
  brings (newest first, live entries included), the older pages the administrator
  asked for, appended below, each entry exactly once by its `seq` — never by body
  or tick, which can repeat. A refresh replaces the head and keeps every page
  below it, trimmed only of the rows the new head now shows. "Load older" is the
  control, disabled while a request is in flight.

**Tests** (written before the code, green in CI run
[47650365238](https://github.com/blastbeng/ai-society-game/actions/runs/47650365238)):

- `apps/server/test/journal.test.ts` (2, new) — 300 entries pushed through the
  real save path, the in-memory window cut to ≤ 128, then a cursor walk of 30
  pages that reaches `seq` 0, repeats nothing and skips nothing while
  `page.total` is 300 and `page.hasMore` is exact; and a live head of 3 unsaved
  entries shown at `seq` 300–302 before the save, identical after it, with
  `page.inMemory` still the window and `page.total` the record.
- `apps/web/test/willpages.test.ts` (5, new) — newest-first across pages, a
  refresh that keeps the reader's scroll, an entry never shown twice, a page from
  another cursor refused, and the empty state.
- The whole repository: typecheck, four test shards, both images `linux/amd64`,
  build and push — CI run 47650365238, **success**.

**What it cost.** One store method and one count (the route already had a
`seq`-ordered table), two constants documented in README §4, one pure module and
one test per side. No schema change, no migration, no change to the digest.

### 2026-12-05, session 109 — the chronicle is read backwards, and a filter is a question for the record

**What was wrong.** The drawer was a tail. `/api/chronicle` was one query —
`SELECT * FROM events WHERE world_id = ? ORDER BY id DESC LIMIT ?` — with the
limit clamped to 500, and the UI asked it for 100 rows on a world whose `events`
table already held fifteen thousand. There was no way to the rest of it: no cursor,
no count, no answer to "what happened before this". The kind filter made it worse
instead of better — it ran over whatever had been loaded, so choosing "a decision"
showed the decisions inside the last hundred rows, which is not a filter of the
chronicle but a filter of a page. §"No limit" is explicit about the shape of this
bug: the *payload* may be bounded, the simulated record may not, and where a payload
is cut it must be cut by explicit pagination. Here the payload was cut and the
record was silently treated as if it were.

**What it is now.** The store answers the record and the route answers one page of
it, which is what the constitution's "explicit pagination where the payload is cut"
asks for:

- **A cursor on the record's own order.** `Store.pageEvents(worldId, {kind, before,
  limit})` walks `id DESC` from `before` (exclusive), so a page is the same slice of
  history at every zoom of the reader's attention, and the next page is the oldest
  row this one carries. The row a world wrote first stays the last one a reader
  reaches. `CHRONICLE_PAGE_ROWS` (100) bounds a page; the store's own ceiling (500)
  bounds it from above, so one request cannot ask for the whole world at once.
  Two indexes, `events(world_id, id)` and `events(world_id, kind, id)`, are what
  make a page an index range rather than a sort of fifteen thousand rows.
- **`total` and `hasMore` are the store's answers, not the page's.** A page exactly
  the size asked is not proof that nothing is older, so `countEvents(worldId, kind)`
  gives the record's own length under the filter asked, and `countEventsOlder` gives
  the exact answer to "is there a further page". The count beside the list shows
  `{shown} of {total}` — the rows on screen out of the record's length — because a
  reader of a chronicle should know how much of the world's history they are looking
  at.
- **A filter belongs to the page, so it is asked of the record.** Choosing a kind
  restarts the list of pages — the pages below answered another question — and the
  server does the filtering (`?kind=`). The choices in the select are the kinds the
  pages so far have carried, which is honest: a kind that lives deeper joins the
  list when a page reaches it.
- **The screen holds pages, not a list.** `apps/web/src/ui/chroniclepages.ts` is the
  shape: the live head, refreshed on the same eight-second cadence the drawer already
  used, and the older pages the reader asked for, appended below, newest first across
  all of them, each row exactly once. A poll replaces the head and keeps everything
  the reader has scrolled to; a page that repeats or outranks a row on screen is
  refused. "Load older" is the control, and it is a 44 px touch target on a phone.

**Tests** (written before the code, both green here and in CI):

- `apps/server/test/chronicle.test.ts` (5, new) — a bounded page with the whole
  count and an exact `hasMore`; a cursor walk that repeats nothing and skips nothing;
  a filter answered by the whole record (the ten `rain` rows are the record's ten,
  and two small pages of the same filter are the same ten rows in the same order);
  nothing deleted on the way; a cursor that cannot be read is the first page, and the
  row shape (`id, tick, kind, severity, data`) is unchanged, so every existing reader
  of `/api/chronicle` still works.
- `apps/web/test/chroniclepages.test.ts` (5, new) — the merge rules, pinned as pure
  functions: newest first across pages, the head's refresh keeps what the reader
  scrolled to, a row shown once whatever the head returns, a page appended only when
  genuinely older, no cursor and no count before the first page.
- `apps/web/test/terms.test.ts` covers the three new strings in both languages
  (`allLabel`, `showing`, `loadOlder`).

**The check that walks it.** `scripts/chronicle-check.mjs` boots its own world (its
own database, its own dev web, run from the current source), signs in as its bootstrap
admin, walks the forced onboarding, then leaves the world alone until it has written
past one page on its own — login, onboarding and the observation clock only, nothing
injected. On that world: 134 rows in 1.8 simulated days with **zero** player actions,
the head page 100 of 134 with `hasMore` true, the cursor walk reaching every row the
record holds, the "Load older" control delivering a genuinely older page (cursor 35,
34 rows appended, 136 on screen, all unique, newest first), and the filter answering
the record (`collective`: 39 rows on screen, 39 the record's own count of that kind).
Comparisons against a count carry a documented drift tolerance of 12 rows — the band
does not stop for a measurement; row identity and order are checked exactly. Screenshots:
`docs/verification/s109-chronicle-1600.png` (1600×1000, the drawer open on a filtered
record, the count reading `40 of 40`) and `docs/verification/s109-chronicle-mobile-390.png`
(390×844, sheet layout, bottom rail, nothing broken). Both taken by this harness, in
headless Chromium with SwiftShader — no GPU host is reachable — and squeezed with
`pngquant`.

**What the session decided** (written in `project_vision.md`): a page is a view, the
record is the table, and the filter is asked of the record. Rows now carry `data-id`
so a check can identify them without reading a sentence that is translated.

### 2026-12-05, session 108 — a boot is a window on the journal, not the journal

**What was wrong.** The world went down and stayed down: `192.0.2.10:18090`
answered 502, the unit `docker-compose@ai-society-game` was `failed`, and
`game-server` was in an OOM restart loop — `RestartCount` 259, `.State.OOMKilled`
true, exit 137, logs in which the server listened and died forty-five seconds
later. The cause was not the simulation: it was the **boot**. `createRuntime`
called `store.readJournal(worldId)` and materialised the entire append-only
journal as JS objects, then `openRuntime` hashed all of it as one string. Measured
on the deployed database that day: `COUNT(*)` **12 967**, `SUM(LENGTH(entry))`
**275 985 434 B** (276 MB), the largest entry **231 661 B**, next to a hot state
of 9 960 243 B and 15 185 chronicle events — against a cgroup `memory.max` of
1 342 177 280 B, with `memory.peak` **1 317 662 720 B** and `anon` 931 966 976 B.
The journal had grown past the ceiling, so every restart died the same way: the
world could no longer be opened at all. The defect is a **cap in the wrong
place** — memory that scaled with how long the world had lived, exactly what
§"No limit" forbids. The session's law: a boot's memory is a function of a
documented window, never of the age of the world.

**What it is now.** Four mechanisms, one of them a bug fixed on the way:

- **A tail, not the history.** `WORLD.JOURNAL_TAIL_ENTRIES` (128, `packages/
  world/src/params.ts`) is what a runtime keeps: `Store.readJournalTail` reads the
  last rows through a `seq DESC … LIMIT` subquery re-sorted ascending, so it reads
  the end of the index backwards and never sorts the table. The full journal stays
  in `decision_journal` — append-only, never truncated, still the record a replay
  reads.
- **A fold in pages.** The digest must cover the whole record, not the window, or
  two runtimes of one world would hash two different worlds. `Store.foldJournal`
  folds the rows in pages of 64 through the same `sha256(prev | entry | '\n')`
  the in-memory fold uses, advancing by the last `seq` read (not by a count of
  rows: a number of rows is only a position when there is no hole). The largest
  entry measured is 231 KB, so a page is ~15 MB in the worst case and ~1 MB
  ordinarily — the 276 MB is never one string in memory. `journalDigestOf` is the
  string-entry form of `journalDigest`, so a save that appends continues the exact
  fold the boot performed (`journalDigest(rt.journalHash, fresh)`).
- **Two cursors, correctly separated.** `journalLoaded` (how many array entries
  are already rows) and `journalSaved` (how many rows the table holds) were the
  same number when the array *was* the journal; they are not now. A save appends
  `journal.slice(journalLoaded)` at `seq = journalSaved` — so a tail of 128 on a
  table of 12 967 is not appended twice and is not renumbered from 128 — and once
  the array passes twice the tail it is cut back to the tail (`journalLoaded` =
  the kept count). Memory is bounded by `JOURNAL_TAIL_ENTRIES`; the table keeps
  every entry. A snapshot written before the split still carries its journal
  inline: the table is empty, so the inline array **is** the record and is kept
  whole with `journalLoaded = 0`, which is what makes the first save the
  migration.
- **A reset restarts the journal** (pre-existing bug, found while auditing). The
  reset endpoint emptied `decision_journal` and installed a fresh `SimState`, but
  left `journalSaved` and `journalHash` pointing at the dead world: the running
  runtime numbered the new journal from the old count and hashed the new world
  together with the old record, so its digest **changed when the process
  reopened** — a determinism bug of exactly the kind the digest exists to catch.
  `resetJournal(rt)` clears all three with the table, and the regression test
  compares the running digest with the digest its own reboot computes.

**Where the truth is now.** `journalTotal(rt)` = rows + entries produced since the
boot is what `/api/status` (`writes.journalEntries`), the will panel
(`status.journal`) and the admin view read, so the header never says 128 for a
world of 12 967. `/api/world/snapshot` carries `journal: { entries, inFile, hash }`
— the record's length, the window's length and the hash of all of it — so a file
is not mistaken for the record. `/api/admin/will` paginates inside the tail (≤ 50,
newest first), declared in README §8 with the honest price: a complete journal
export is read from the database, and a paginated reader over the table is the
next S9 unit.

**Tests** (`apps/server/test/persistence.test.ts`, `digest.test.ts`; no new
file — the behaviour is the existing contract, rewritten where it was about the
array):

- 2 000 entries of 900 B of padding are saved: the row is the hot state, the
  table holds `before + 2 000`, the runtime holds **≤ 2 × 128** and > 0;
- the table's order is the world's (`readJournal` == `countJournal`), the last
  `JOURNAL_TAIL_ENTRIES` rows are the runtime's window, a second save appends
  nothing and rewrites nothing;
- three entries pushed after a save are exactly three rows, `journalSaved` moves
  by 3 and `journalLoaded` by 3 — the tail is not appended again;
- a boot reads **exactly 128** of 2 003, `journalSaved` = the table, and
  `journalHash` equals `journalDigest('', allEntries)` — **the hash folded in
  pages from the table is byte-identical to the hash of the journal in memory**;
- a legacy row with an inline journal migrates whole on the first save, and a
  repeated save is not a second copy of the past;
- a reset empties the table, restarts the cursors and produces the digest its own
  reboot computes.

**Verification.** CI (the only builder): the run of this commit on `main` — see
README §6 for the run id, the four shards and the two `linux/amd64` images. Then
`scripts/deploy-remote.sh` and, on the host: the unit `active`, `/api/health`
`{"ok":true,"db":"ok","worlds":1}`, the container's `RestartCount` not moving,
`/api/status` reporting `writes.journalEntries` in the **12 97x** range (the whole
record, not the window) and the world ticking, plus an idle run with nobody
acting and the browser closed.

### 2026-12-03, session 107 — a biome border is a band of ground, not a ruled line

**What was wrong.** `classifyBiome` is a cascade of thresholds on temperature,
moisture, height and slope, evaluated per tile: nothing in it makes two
neighbouring tiles agree, and nothing in the drawing made their *ground* agree
either. A tile was painted from `BIOMES[biome].ground[…]` alone, so a boundary —
a place where a climate field crossed a threshold between one lattice site and
the next — was drawn with the whole difference of two baked palettes on the one
diamond edge between them: up to 60 luma, **43.4** between the meadow and the
rainforest on the seed a new world is given (`hashSeed('society')`,
`INITIAL_WORLD_ID`). Session 105's audit named it as the real next art unit.

**What it is now — a field of the drawing, derived from the labels.**
`packages/world/src/ecotone.ts`: `Ecotone { biome, weight }`, `ECOTONE.RADIUS_TILES`
(1) and `ecotoneOf(own, ring)` — the most numerous foreign ground in the ring
around a tile and its share of that ring, ties broken by the smaller id so the
answer is total and order-independent. `generateChunk` fills `Tile.ecotone` in a
third block pass, over the same one-tile halo the relief and the shore pass use,
so the window a tile is mixed over is the world's nine positions and never the
chunk's: the band does not restart at a seam. The grounds of the water are
excluded on both sides (`ocean`, `shallow`, `beach`): a coast is a real line,
and the colour of the sea is a depth, not a biome. No label changes — what grows,
what a body forages and what a fire crosses are exactly the tiles the simulation
had before.

**The drawing.** `apps/web/src/render/world.ts` draws the neighbour's ground
sprite over the tile's own at `weight`, `zIndex = depth + 1` (two sprites at one
depth is an order the eye has to guess), tinted by the lighting pass exactly like
the tile under it (`GroundItem.blend`). `apps/web/src/render/farmap.ts` mixes the
same two palette colours by the same weight in `shadeTile`, through the one
`overviewHex()` rule both calls share.

**The numbers** (`packages/world/test/ecotone.test.ts`, 7 tests; every value
re-measured with a standalone run before being pinned). On chunk `(-120,-23)` of
`hashSeed('society')`, the ground three chunks from the spawn the generator
finds: **47 boundary pairs, worst drawn step 0.25 of the palette difference**
(43.4 → 10.8 luma), **12 banded tiles**, and the pinned row across the line
`-3833,-721 {rainforest, 0.5}`, `-3832,-721 {meadow, 0.25}`, `-3834,-721
{rainforest, 0.125}`, `-3835,-721 null`. Interior tiles are untouched
(`interior === (CHUNK−2)²`, 900/900 over a five-chunk union); the band is
continuous across a chunk edge (60 tile pairs checked, 8 mixed on both sides);
no bed or shore is ever mixed (`mixed > 10` over four chunks). The overview band
was measured as a diff against the same chunk with `ecotone` nulled:
**29 128 texels changed, 10.2 % of the chunk's opaque ground, max 77 summed
RGB** (`apps/web/test/farmap.test.ts`).

**The gate.** Screenshots at the boundary the row pins, seed, camera and clock
identical, local 13:26 (sun 49.3°): `s107-ecotone-before-1x-1600.png` (hard
diagonal line) → `s107-ecotone-after-1x-1600.png` (band), 2× (`…-after-2x-1200`),
night 23:00 (`…-night-1x-1600`), phone 390×844 (`…-mobile-390`), all in
`docs/verification/`. Pixels between before and after: mean |Δluma| 1.583,
9.29 % of the ground differing by more than 5, max 92.2.

**Declared debt.** The band is three tiles wide and its weights are per tile, so
at 2× the alpha steps read as tile-shaped diamonds along the transition. The fix
is a feathered variant of the ground atlas (the neighbour's ground baked with an
alpha ramp toward the neighbour side, four directions), which is a change to the
texture bake and the atlas budget — the next art unit, recorded in README §8 and
in `project_vision.md`.

### 2026-12-03, session 106 — Home goes where the people are, and a split band can be cycled

**What was wrong.** `WorldEngine.reset()` — the Home button and the Home key —
called `focus(this.spawn.x, this.spawn.y)`. The spawn is chosen once by the
generator (`findSpawn`): dry, temperate, reachable ground. The population is not
nailed to it. On this session's world the band had long walked away from the
spawn, so a player who pressed Home was shown a meadow with nobody in it — and
the minimap's gold diamond still marked that empty place.

**What it is now.** `peopleAnchors()` in `apps/web/src/render/people.ts` groups
the living bodies the tick already carries: a grid of `PEOPLE_CLUSTER_TILES`
(24) cells, occupied cells united 8-way, each group anchored on the body nearest
its centroid (so the camera lands on a person, not in the middle of an empty
ring of huts), sorted by population with a total tie-break (count, then x, then
y). It is pure and total: no state, no clock, no I/O; a corpse and a body
without a position are not places. The engine recomputes the anchors in
`setBodies` and `reset()` goes to the first; when there is more than one,
`cyclePeople()` moves to the next and keeps the zoom, and the camera bar draws
the secondary control only then ("Next group of people (2/3)"). The `Home` key
is the Home button now, `F` with nobody selected goes home without touching the
zoom, and the minimap marks every group — the crowd with the gold diamond the
spawn used to wear, the others with soft dots.

**Why not move the spawn.** The spawn is a generation parameter: `findSpawn`
searched the planet, and every chunk, the band's home range and the world's
first records derive from it. Rewriting it when people migrate would rewrite the
world to suit the camera — the one thing the constitution forbids — and it
would not even be right: a band can split into two groups, and one "main spawn"
cannot be two places. The anchor list is a *view* of positions the tick already
carries: recomputed, never stored, and never a "main camp" the world would have
to keep.

**Measured (browser harness).** The dev screen's `window.__ais` engine was given
two groups — 7 bodies at (500, 500), 4 at (100, 100) — then: `reset()` put the
camera at tile **(502, 500)**; `cyclePeople()` at **(101, 100)**; with no bodies
at all, `reset()` put it back at the **spawn (4032, 1152)**. At 390×844 the
camera bar shows the cycle control with two groups and only the four original
buttons with one (`docs/verification/s106-camera-bar-two-groups.png`, a crop of
the bar at 75 % zoom; no world body is faked in the image).

**Files.** `apps/web/src/render/people.ts` (new), `apps/web/src/render/world.ts`
(anchors, `reset`, `cyclePeople`, `Home`/`F`, `FrameInfo.people`), `App.tsx`
(the secondary control), `Minimap.tsx` (group marks), `i18n.ts`, `styles.css`
(44 px touch targets), `apps/web/test/people.test.ts` (7 tests), README §4/§6,
MEASURE.md.

**Verification.** CI (the only builder and tester): run **47108997021** on
`main` (`bda266b`), green end to end in **6 min 53 s** — typecheck, four shards
**122 test files, 0 failed** (31 / 31 / 31 / 29), `build`, both `linux/amd64`
images. `./scripts/deploy.sh` inspected `:latest` as `bda266b` on both images,
restarted the stack and read back `running revision bda266b7960e`; `/api/health`
`{"ok":true,"db":"ok","worlds":1}`, `/api/status` **11 416 events**, digest
`ab627ac9735bc1f6`, `backup.lastError: null`. The deployed bundle carries the
logic (`count-h.count||h.x-f.x||h.y-f.y`, the anchor sort; `peopleAnchors` over
`[...this.bodies.values()]`). An idle run on that world moved tick
**171 071.55 → 171 087.95** (+16.4 simulated minutes in 82 s wall) and grew the
chronicle **11 440 → 11 443 events**.

### 2026-12-03, session 105 — a phone opens at the zoom the table promises, and the ground debt was a phantom

**What was wrong.** The scale table is binding and says `DEFAULT_ZOOM` is **1× on
the desk and 0.75× on a 390×844 phone** (README §4, §"Scale, legibility and
following an NPC"). The engine had one number for every surface: `WorldEngine`'s
field was `DEFAULT_ZOOM` and `reset()` restored `DEFAULT_ZOOM` again, so a phone's
first frame was 1× and its zoom readout printed **100 %**. At 390 px that is six
tiles across — a keyhole over a world whose whole point is that one can see it —
while 0.75× shows eight and a half and still draws an adult **48 px** tall, well
above the 28 px floor.

**What it is now.** One pure, total function in `iso.ts`:
`defaultZoomFor(screenWidth)` returns `MOBILE_DEFAULT_ZOOM` (0.75) at or below
`MOBILE_BREAKPOINT_PX` (620) and `DEFAULT_ZOOM` (1) above it; a width that is not
a number is a desk, never a crash. The engine's constructor uses it for the first
frame and `reset()` (Home) uses it again, so the home view belongs to *this*
screen rather than to the last one. The breakpoint is one constant now: `App.tsx`
and `NpcChat` had `620` twice in `matchMedia` strings and read the constant
instead, so the camera's default and the compact layout cannot drift apart.

**The "one constant" claim had a hole, and it was closed before the session
ended.** Two more places still compared a literal: the floating world menu
(`WorldMenu.tsx`, where the menu places itself) and the ground editor's help
default (`GroundEditor.tsx`). The README said *one constant, read by everything
that asks*; three copies is three chances to drift, and a number that is only
documented is not a single source of truth. Both now import
`MOBILE_BREAKPOINT_PX` (commit `0eec4a3`; 620 === 620, so nothing observable
changes), and `grep -rn '\b620\b' apps/web/src` answers the constant's own
definition and nothing else (one comment in `precip.ts` mentions a range
unrelated to the layout). The deployed bundle proves it: the constant is defined
once and read by the menu, and the whole bundle holds exactly **two** `620`.

**Measured.** The preview page at the spawn, seed `2062088885`, camera
`4130,1242`, frozen to the same solar minute, 390×844, before and after
(`docs/verification/s105-mobile-before-390.png` → `s105-mobile-after-390.png`):
the zoom readout goes **100 % → 75 %**, the visible width from **6 to 8.5
tiles**, and no body or prop shrinks (the camera only widens). The same commit on
1600×1000 still opens at **100 %** (`s105-desktop-after-1600.png`). The test
`iso.test.ts` holds the pair, the breakpoint, the two non-finite widths and
`bodyScreenPx(0.75) === 48`.

**The ground debt was a phantom, and the correction is the second unit.** Session
104 left a declared bug — *"the per-tile ground canvas is still visible on a dry
prairie"* — with two controls. Both controls removed **one of two** remaining
sources, so both left the stripes and the verdict blamed the bake. This session
ran the full decomposition (the three fields one at a time and then together,
same seed, camera and clock): the stripes survive a flattened bake, survive a
single forced tint, survive the lighting pass at 0 — and **vanish only when all
three are off**, at which point the prairie is one colour and the 2× frame shows
no diamond edge. So the 2.8 luma at p90 is the ordinary relief light + `Tile.tone`
+ the bake's detail, all wanted; the ten variants of a biome span only 1.2–3.1
luma of mean brightness, so the variant field does not paint a tone. No texture
rewrite was made. The audit did locate the real remaining defect: a **29-luma
palette step at a prairie/steppe boundary** — an ecotone with no blend — written
down in README §8 as the next art unit.

**Files.** `apps/web/src/render/iso.ts` (`MOBILE_BREAKPOINT_PX`,
`MOBILE_DEFAULT_ZOOM`, `defaultZoomFor`), `apps/web/src/render/world.ts`
(constructor and `reset()`), `apps/web/src/App.tsx`,
`apps/web/src/ui/NpcChat.tsx`, `apps/web/src/ui/WorldMenu.tsx` and
`apps/web/src/ui/GroundEditor.tsx` (the one breakpoint),
`apps/web/test/iso.test.ts` (one new test, 13 assertions), `README.md` §4/§8,
`MEASURE.md`, `docs/verification/s105-*`.

**Verification.** CI (the only builder and tester): `b42bfd6` is run
**47084150573** (green, 6 min 22 s) and `0eec4a3` is run **47086501574**
(green, 7 min 9 s) — typecheck, the four suite shards (**121 test files, 0
failed**), both bundles and both `linux/amd64` images. `./scripts/deploy.sh`
carried `0eec4a3`: `:latest` inspected as that commit on both images, the stack
restarted, `/api/health` ok on the running revision. The screenshots are the
repository's harness (`scripts/capture.mjs`) against a dev web pointed at the live
world's *public hint* (`/api/public/world`), Chromium 156 with SwiftShader — no
GPU host was needed for a camera default. The state digest is untouched by
construction (nothing under `packages/world` changed); the idle probes read the
deployed world's chronicle growing **11 084 → 11 095 events** in 67.65 simulated
minutes (5 min 41 s of wall clock) with nobody playing and the browser closed.

### 2026-12-02, session 104 — a meadow is a slope, not a staircase

**What was wrong.** The debt was the oldest open art question in the tree: *"the
meadow still reads as a hedge maze at 1× and 0.75×"* (session 4, re-measured in
§8), with three remedies sketched and none chosen — raise `LEVEL_STEPS` (which
moves the elevation field everywhere, i.e. the whole world of a live save), a
2×1 dither (which needs the front tile's ground to reach the riser or it leaves a
hole), or a slope shading strong enough to read the staircase as a slope. The
session did what the note asked for and looked at the screen first.

**Measured before designed.** Two probes on the preview at the spawn, same seed
and clock. (1) The ground's lighting pass was **disabled** and the shot
re-captured: the banding nearly vanished (`m8` vs `m7`, mean |Δ| 8.3 luma over the
frame), which named the cause — not the riser art, not the palette, not the
terrace spacing. (2) The bank and the tile shading were then poked
(magenta ramp, `shade = 1`, a marker in `buildChunk`) to prove which pixels were
which: the ribbons were the **lighting**, thrown per tile.

**What it is now.** Five changes, all of them in the *drawing* and none in the
world. Four of the five were the same mistake in four places — reading the
**step of a terrace** as the **slope of a hill**:

- **`Tile.reliefX/reliefY`** (`chunk.ts`): the tile's gradient averaged over a
  3×3 block, computed over the chunk's existing one-tile halo, so the same world
  tile seen from two chunks is averaged over the same nine positions and no seam
  can open (`relief.test.ts`: the block mean to 9 decimals, the shared column
  identical on both sides, neighbour-to-neighbour variation **below half** the
  fine gradient's, and `gradX/Y` untouched — the walk and the fire still read the
  tile's own slope).
- **`hillshade.ts`**: the light as a pure function of the relief and of the one
  ephemeris (`lightRun` = cot(altitude) · the raking direction, the same `run`
  the shadows use), with a soft `tanh` instead of a clamp. `HILLSHADE_RANGE`
  0.09 (a slope turned away keeps 0.91 of its tone, a slope turned to the sun 1),
  `HILLSHADE_SOFTNESS` 1.4 m/tile, `HILLSHADE_MOON_SHARE` 0.35 and the whole
  range scaled by the same `ambient` the veil reads. A NaN relief (a tile the
  hydrology could not differentiate) is exactly 1, never black.
- **the light pointed away from the sun** (`lightRun`, `mapLight`). The vector
  carried the half-turn that belongs to the *shadow*: `azimuth + 180°`. It was
  caught by the new test that compares the ground's light with
  `shadowGeometry` — the shade of a thing falls away from the source and the lit
  slope turns to it, one vector, two signs — and fixed in both the play band and
  the strategic map, because a hill that is bright from above must not be dark
  when the camera pulls back.
- **the base tone read `Tile.slope`** (`slopeShade`, same module). Before any sun
  was applied, the ground lost up to 10 % of its tone with
  `min(0.1, slope · 0.012)`, and a tile's `slope` is its step against its
  neighbours: zero on the flat of a terrace, large on the row where it lands. That
  alone drew a band along every contour — it survived with the whole lighting
  pass switched off, which is what proved it a second defect and not the same one.
  It reads the same low-passed relief the light does now, soft-saturated at the
  old 8.33 m/tile (`GROUND_SLOPE_SHADE` 0.1, `GROUND_SLOPE_SOFTNESS` 8.33), so
  the gradient that used to be a wall is a slope.
- **the bake carried a ten-step tone and a hard straw edge** (`textures.ts`,
  `Tile.dry`). The ground texture shifted its whole palette by
  `(variant − 4.5) · 0.012` and mixed 14 % straw into variants 8 and 9; the
  variant is a low-frequency field **quantised to ten values**, so that was a
  contour map of the field painted as a 10-step tone and a hard straw boundary — a
  quilt of diamonds, and the same defect as the other three in one more place.
  The variant now carries *pattern only*, and sun-dried ground is a **continuous**
  warm multiplier (`Tile.dry`, 0..1, same noise, not quantised) applied to the
  tint: `groundTint(value, wet, kept, dry)` gains 6 % of red where it loses 12 % of
  blue, by a fraction, so two neighbours can differ by a hundredth.

**Numbers.** Same seed, camera and clock, 1600 × 1000 at the spawn; the ground's
own brightness over the meadow, read on flat 8 × 8 blocks (the statistic that
bites: the step between one block and the next, not the slow drift of a field):
**p90 step 4.05 → 2.30 luma** (−43 %), **p99 12.81 → 7.97**, median 1.00 → 0.81,
and the tone spread between the 5th and 95th percentile of the ground
**52.9 → 34.1 luma** — the meadow is one sunlit field with a drift across it, not
a patchwork. Shots at 0.75× and 2×, on a prairie hillside, at 23:01 under the moon
and at 390 × 844 keep the read. The simulation is untouched: no tile field the
walk, the fire or the water reads has changed, and the digest of a seed does not
move.

**What was *not* done, and why.** `LEVEL_STEPS` was not raised: it moves the
elevation field of every existing world, and the defect was never the terraces —
it was the drawing that read their steps as walls. The 2×1 dither was not needed
once the light stopped banding. **What still shows on a dry prairie is the bake
itself**: two controls bracket it — with the lighting pass switched off the
stripes stay, and with every tile's tint forced to one value they stay as well —
so it is the per-tile canvas cut by the organic diamond mask, i.e. a
texture-blending question and not a shading one. Measured the same way, it is
**2.8 luma at p90** on that hillside, and it is declared in README §8 with the two
controls that locate it.

### 2026-12-02, session 103 — the cloud keeps three copies, and its housekeeping is final

**What was wrong.** The quota of the Google Drive that holds the world's durable
copy was exhausted, and the owner said why: the folder was accumulating snapshots
(`world-<stamp>-<tick>-<seq>.db.gz`). The live `/api/status` agreed —
`lastError: googleapi: Error 403: The user's Drive storage quota has been
exceeded`, `uploaded: 0`, `lastError` on every attempt — and `rclone about`
explained the shape of it: **`Used 5.751 GiB`, `Trashed 5.290 GiB` of a 15 GiB
account**, and `history/` held 20 objects (10 world/memory pairs). The trash was
the discovery: `world.db.gz` is the alias a cold boot reads first, Drive has no
unique names, so `alias()` deletes it and copies it again on **every** snapshot —
and Drive's delete is a *move to the trash*, which still counts against the
quota. One whole database was binned every fifteen minutes: 914 objects,
5.679 GB, all of it under `ai-society-game/`, most of them `world.db.gz` and
`memory.db.gz` of earlier snapshots.

**What it is now.** Two ends, fixed together.

*Code.* `Backup.del` is the single way this class deletes an object, and it asks
rclone `--drive-use-trash=false` — a **hard** delete. The flag is sent only when
the remote is `gdrive:` or `drive:`: `--drive-use-trash` is a flag of that
backend, and sending it to an S3 or a disk remote would be an unknown flag that
failed every prune and every alias rewrite, which is the same leak on a backend
where a delete is already final. `BACKUP_KEEP_HISTORY` defaults to **3** (was
24) and is **clamped in the constructor to `WORLD.SNAPSHOT_HISTORY_MAX` (3)**, a
parameter of the code and not of the environment: the owner's instruction is "max
3 backups", so a deployment still carrying `BACKUP_KEEP_HISTORY=24` is refused
rather than obeyed. Pruning also stopped being silent — a folder that is not
pruned is a folder that fills the account, so a failed `lsf` is a log line now
instead of an empty `catch`.

*Cloud, by hand, the same day.* `history/` was cut from 10 world/memory pairs to
the **3 newest** (7 pairs permanently deleted, their memory companions with
them); 4 `.mem.db.gz` left behind by worlds that no longer existed were deleted;
then **914 trashed objects under `ai-society-game/` were emptied for good**
(`rclone delete --drive-trashed-only --drive-use-trash=false --include
'ai-society-game/**'`). Measured: `Used` **5.751 GiB → 299.6 MiB**, `Trashed`
**5.290 GiB → 0 B**, `Free` **9.076 GiB → 14.535 GiB**; the folder now holds
`app.secret`, the two aliases and **3 pairs**; the live status answers
`lastError: null`, `history: 3`, `uploaded: 2`.

**Tests.** Three new cases in `apps/server/test/backup.test.ts`: the constructor
clamps a configured 24 to 3 and keeps a lower 2; every `deletefile` a Drive remote
receives carries `--drive-use-trash=false`; an `s3:` remote receives it **never**
(so a backend without a bin keeps working); and six snapshots leave **exactly
three world/memory pairs, each memory beside its own world, and no orphan**. The
fake remote now maps any `<scheme>:` prefix, so the second backend is exercised
through the same mechanism.

**The first push was red, and why.** Run of `d7d224b` failed shard 3 on three
rotation tests: the fake remote read `deletefile --drive-use-trash=false <path>`
by taking the word after the command as the path — i.e. it deleted *the flag*,
reported success and removed nothing, so history never rotated in the harness.
The fake was taught what rclone actually parses (command = first non-flag word,
paths = the non-flag words after it) in `3465b94`; that run is green — **1 243
tests on four shards, 0 failed**, both images built and pushed — and the deployed
world then rotated twice in front of the measurement: three pairs kept, the fourth
pruned for good, trash 0 B.

**The honest cost.** A poisoned `latest` now has two generations behind it
instead of twenty-three; anything deeper is a deliberate export. The trash purge
was scoped to our folder and was a single act — other folders of the same account
share that trash and are not ours to destroy — and nothing in the code purges
legacy trash automatically, which is declared in README (§8) rather than hidden.

### 2026-12-02, session 102 — a debt has two sides, and a meal can pay one

**What was wrong.** The exchange of session 100 wrote one end of itself: the body
that ate carried a debt in kcal, and the body that gave carried nothing. A number
that can only grow is a tally, not an account — nobody could pay a meal back, a
body that fed others could never be fed *because* it had fed, and the milestone's
"reciprocity" was a word in a document. The sheet even called the quantity *"kcal
received"*, which was true only because it never fell.

**What it is now.** `exchange(giver, receiver, kcal, tick)` in
`packages/world/src/relation.ts` is the only place matter moves between two
adults. The kcal given cancels what the giver owes (`min(kcal, debt)`), and only
the remainder becomes the eater's debt, so `paid + owed === kcal`: nothing
created, nothing lost, no debt negative. A payment is an outcome on **both**
bonds — the eater's trust on the whole meal (eating is eating), the giver's
account by exactly what it paid. In `handOver` a body this one owes is eligible at
`SHARE_CREDITOR_BELOW` (0.45) instead of `SHARE_RECEIVER_BELOW` (0.3), the
emptiest eligible store still wins, and above the failing threshold the creditor
is handed at most what it is owed. Nothing is carried, nothing is stored, no
verb, no institution: an account, a threshold and a distance.

**Measured first, and the first design was dropped.** A preference among the
failing bodies in reach fires **5 times in 34 shares** (20 days, seed 1234, 168
checks) — a parameter around a dead mechanism. Co-presence is what the world
produces: 7.1 % of a debtor's foraging minutes have a creditor within
`SHARE_REACH_TILES` (4 164 / 58 539 samples), 1.3 % have it hungry. The unit was
designed around that number, not around the intuition.

**The number that proves it.** 30 days, seed 1234, gateway off, `tsx` on the
aarch64 workstation (Node 24): **192 shares, 76 meals that paid a debt (7 009
kcal), 5 487 kcal of debt standing** with the claim, against **168 shares, 29
payments (2 785 kcal), 11 935 kcal standing** with the claim removed
(`--nopay`); the energy floor rises 0.813 → 0.845 and the spread falls 0.056 →
0.048. Seed 7: 3 shares either way — an honest reminder that the mechanism cannot
manufacture an exchange the ground does not produce.

**The cost, measured and not hidden.** On seed 1234 the same 30 days end with
**15 alive instead of 17**, and both extra dead are hypothermia at 48 years old
with food in them (energy 0.31–0.39, water 0.76–0.89): they froze, they did not
starve. Feeding moves trust, trust moves whom a body huddles with, and an old
body whose neighbour's shoulder went elsewhere dies of exposure — an interaction
of mechanisms, not a leak. 400 days: no extinction on either seed; seed 1234 ends
with 15 alive at day 200 and 1 birth (17 and 2 without the claim), seed 7 with 18
alive, no deaths and 3 pregnant. A first conception probe on seed 20260101 puts
the band at day **21.7** with the account against 22.9 without it — the unit does
not buy survival or fertility, it buys an account that closes.

**Fixed on the way.** `normalizeBond` now clamps a negative debt (a record can only
owe, the credit lives on the other bond), and the sheet's label is *"kcal owed"* +
*"kcal owed to it"* in both languages, read from the other body's bond.

### 2026-12-02, session 101 — the build leaves the house

**What was wrong.** The verification of a commit was a property of whichever
machine happened to be awake. The path ran through an x86 build host that
typechecked, ran the suite and built the images, plus a *third* machine that
carried them over `ssh`; session 100 could not deploy at all because that host
was offline, and three of the last ten sessions opened by recording it
unreachable. The same work also ran twice — locally on an aarch64 laptop that is
slow on purpose, and on a game host that is busy serving a world — and the local
suite could be waved away as "the other machine's Node" when it went red.

**What it is now.** `.github/workflows/ci.yml` is the build. Typecheck, the whole
suite on four shards, the two bundles, the two `linux/amd64` images, and a boot
check of both images (the server bundle prints its node version and is proved at
`/app/server.cjs`; the web image gets a `game-server` stub on a user network,
serves the SPA and proxies `/api/health`). A green run on `main` pushes them to
`ghcr.io/blastbeng/ai-society-game-{server,web}` as `sha-<commit>` and then — only
once **both** exist — moves `:latest` onto that commit. Branches and pull requests
build the same images and load them locally; they publish nothing and need no
secret.

`docker-compose.yml` now names the registry image with `pull_policy: always`,
`build:` is gone (the host has no toolchain and no source), and
`scripts/deploy.sh` is the only deploy path: it refuses a dirty tree, waits for
`sha-<commit>` to answer on the host's own view of the registry, pulls `:latest`,
checks `org.opencontainers.image.revision` against `HEAD` **before** the restart
(so a newer push that moved the alias aborts instead of downgrading) and reads it
again out of the **running** container afterwards, then waits for `/api/health`
and prints `/api/status`. `scripts/build.sh`, `scripts/deploy-remote.sh` and
`scripts/test-unit.sh` are **deleted**; the third machine disappeared with them.

**A defect the new pipeline found at once.** The first run of the rewritten
workflow failed the same two suites that had been red since session 100:
`apps/server/test/camp.test.ts` and `apps/server/test/policy.test.ts`, both
`state digest of a state == state digest of its own snapshot`. Session 100
declared them a cross-Node-major artefact after reproducing them at the base
commit under Node 24. They were not: on the container's own Node 22 they failed
the same way. The cause is one record: a bond is born with its fields in one
order, the runtime appends `gaveAt` at the end when a meal is handed over, and
`normalizeBond` rebuilt the record with the clock in the **middle**. The digest
is the SHA-256 of the JSON a save writes, so the same world hashed two ways. The
normaliser now spreads the file first, sanitises in place, and appends only the
fields the record is missing — the order of the file is the order it comes back
in. Two tests hold it: `packages/world/test/relation.test.ts` ("keeps the order
of the keys, and a clock set later stays where the runtime put it") and
`apps/server/test/digest.test.ts` ("comes back to the same bytes, so the digest
of a world and of its own save agree"), which force the exact case with `fedBy`.

**Verdicts (audit of this unit).** `.github/workflows/ci.yml` — *rewritten*: the
arm64/QEMU job of session 79 was building for a host that no longer runs the game,
and a pipeline that proves an image without publishing it cannot be a deploy
path. `docker-compose.yml` — *edited*: registry images, `pull_policy: always`,
`build:` deleted. `scripts/deploy.sh` — *rewritten*; `build.sh`,
`deploy-remote.sh`, `test-unit.sh` — *deleted*: each was a path that no longer
exists, and the `data/` guarantee the last one carried is now a CI step
(`git status --porcelain` after every shard). `packages/world/src/relation.ts` —
*fixed* (the digest defect above). Documentation — *edited*: every mention of the
retired build host removed from `README.md`, `MEASURE.md`, `CHANGELOG.md` and
`project_vision.md`, and the current-arrangement passages of the vision marked
superseded rather than silently rewritten.

**Environment.** The workstation that ran the session is aarch64; per the owner's
instruction it ran **no** suite and built **no** image this session. The only
commands executed locally were `npx vitest run <file>` on the four files this
unit touches (relation, share, digest, camp+policy) while the fix was being
written, and they are recorded in `MEASURE.md` as such.

### 2026-12-02, session 100 — a meal is divided where it was picked

**The world had no exchange between two adults.** Milk was the only matter that
ever moved between bodies, and a child is not a peer: two grown people could
stand side by side for a lifetime and never pass each other anything. S4's list
had *exchange* open, and the obvious design was the surplus — a gatherer eats
what it needs and hands on the rest. That design was measured before it was
built, and it was wrong: a forage yields a mean of **342 kcal**, a body eats to
the brim of its glycogen, and over **6 simulated days on seed 1234 there were 0
meals with a surplus worth sharing** (`/tmp` probe, reproduced in this session's
reasoning below). The mechanism would never have fired.

**What the world does produce** is a body under `HUNGER_BELOW` standing next to
one that is picking a meal: **342 / 643 such pairings in 10 days** on seeds
1234 and 7. So the share happens in the only moment food is matter and not yet a
store — the handful is divided at the patch it grew on, before anybody swallows
it. Nothing is carried, nothing is stored, and no inventory appears in the
world.

**What was built.**

- `packages/world/src/body.ts` (`handOver`, called by `completeAction`): the
  emptiest store within `SHARE_REACH_TILES` under `SHARE_RECEIVER_BELOW`, with
  room in its own glycogen, eats at most `SHARE_FRACTION` of the handful up to
  `SHARE_MAX_KCAL`; the picker eats what is left, so the meal is conserved to the
  calorie. `noteOutcome(..., 'forage.kcal', mine)` now reports what the body
  actually ate, not what the ground gave: sharing is never free in the outcome
  the policy and the rule trials learn from.
- `packages/world/src/relation.ts` (`fedBy`): the eater's bond records the kcal
  it received and the trust being fed is; the giver's bond does not move —
  nothing about giving pays the giver back. A `gaveAt` clock throttles the
  chronicle to one line per pair per `SHARE_EVENT_GAP_MINUTES`.
- `packages/world/src/relation.ts` (`normalizeBond`): **a defect found while
  touching the record.** Session 99's `keptAt`/`letDownAt` were being dropped by
  the normaliser, so a reload put the bond back with no clock: a let-down was
  felt again after every restart, and a meal would have been chronicled twice.
- `packages/world/src/params.ts`: `SHARE_*` and `BOND_SHARE_*`, each documented
  with the measurement that chose it (README.md §4).
- `apps/web/src/ui/chronicle.ts`: the act in IT/EN — *Aru handed a meal to
  Nemi · 274 kcal · at 12.5, −7* — told as what happened, never as generosity.

**Measured** (`scripts/measure-share.ts`, gateway off, Node 24 on the machine
that ran this session — the reference host was offline, see below):

| seed | sharing | shares | kcal | givers / fed | pairs | debtors | people | deaths | mean energy | min | spread |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1234 | on | 166 | 18 327 | 18 / 17 | 107 | 16 | 17 | 1 hypothermia | 0.945 | 0.813 | 0.056 |
| 1234 | off (`SHARE_FRACTION=0`) | 0 | 0 | – | – | 0 | 18 | none | 0.948 | 0.831 | 0.048 |
| 7 | on | 3 | 365 | 3 / 3 | 3 | 3 | 18 | none | 0.977 | – | – |
| 7 | off | 0 | 0 | – | – | 0 | 18 | none | 0.935 | – | – |

What the numbers say, honestly: the mechanism fires (**166 meals in 30 days** on
seed 1234), it moves **35.9 kcal per body per day — 1.7 % of a person's intake**,
and it leaves **16 of 17 living bodies owing somebody a meal** — the exchange the
world did not have, in the only place it can be read: the bond. It does **not**
improve survival on these seeds (one hypothermia death with sharing, none
without, and the band is chaotic): the coefficient is not a life, and the unit's
value is the debt and the record, not a demographic gain. The run is
deterministic — repeated twice at 30 days it produced the same 166 shares and
the same 18 327 kcal.

**Verdict on the area audited.** `body.ts` — **extended** with one function, one
call in `completeAction` and one honest outcome; the reflex layer's decision
order was not touched. `relation.ts` — **extended** (`fedBy`, `Bond.gaveAt`) and
**fixed** (`normalizeBond` was silently dropping three clocks; the fix was
proved by a test that fails against the old code). `chronicle.ts` — **extended**
with one kind, in both languages. No code was deleted. `BodyView` was left
unchanged: a share is visible as the debt the sheet already shows and as the
line in the chronicle.

**Tests.** `packages/world/test/share.test.ts` — 9 tests: the meal conserved to
the calorie (measured by subtraction against the same scene with nobody
gathering), no reach past the reach, a full store and a corpse passed over, the
emptiest store chosen, determinism, the chronicle's cadence, the reload clocks,
and a 12-day band in which meals change hands and debts are not milk.
`apps/web/test/chronicle.test.ts` — the sentence in both languages, no engine key
on screen.

**Left open, declared.** A share is a *reflex floor*, not a deliberated act:
nothing lets the will (S2) order one body to feed another, and nothing lets the
body that gave later expect the debt back — reciprocity, property and obligation
remain the open units of S4. The giver gives from a handful it has just picked
and never from a store it is carrying, because carrying food does not exist yet
in this world.

**Environment.** The x86 build host answered ICMP but **closed
ssh for the whole session** (verified repeatedly, port 22 timed out from 16:26
to 17:00+), so typecheck, tests and the bundles ran on the machine that ran the
session (aarch64, Node 24) and the deploy is **pending** — see README.md §7. On
that runtime two snapshot-digest tests (`camp`, `policy`) fail, and they fail at
the base commit `4120bc5` too: they are the declared "not reproducible across
Node majors" debt, not this session's work.

### 2026-11-28, session 98 — a practice outlives the decision that made it

**An agreement died with its thirty minutes.** Sessions 27 and 97 gave the band
a decision that binds a group (`applyCollective`) and an order that reaches the
bodies standing nearby (`carriedDecisions`), and both have the same expiry:
`COLLECTIVE.INTENT_MINUTES` after it is taken, everybody is alone again. A band
that went down to the same bank three days running still had to convene to go
there a fourth time, and nothing it had agreed could outlive the hour in which
it agreed it. That is the difference between a decision and a norm.

**What was built** (`packages/world/src/norm.ts`): a body that has taken part in
the same agreement — same failing need, same verb, same place — `NORM.REPEATS`
times **holds a practice**. When that need fails again it walks to that place
without waiting for anyone to convene, and it is still the body layer that
decides *what* it is doing: a practice moves the place of an action the reflex
already chose, and never the action (`sharedSpot`, unchanged rule from session
27). Three physical limits, all in `params.ts` and all in README.md §4:

- **`NORM.REPEATS` (3)** — a place visited once is a coincidence; the same place
  chosen by people failing the same way three times is where the band goes.
- **`NORM.REACH_TILES` (12)** — a practice is a place the person still lives
  near. A band that has moved on is not sent back across the map to the bank of
  a river it left a season ago.
- **`NORM.FORGET_DAYS` (30)** — a practice nobody has taken part in for a month
  is gone, by the same clock that forgets a bond and a rule.

**How a practice spreads.** Through the channel session 97 built: every member
of a convened decision notes the place (`applyCollective` → `PracticeBorn`), and
a body that falls in with an order it *saw* happening notes the same place when
the body layer hands it over (`stepBodies` → `carriedDecisions`). Nothing is
announced; a practice travels the way the order travelled, one hand at a time,
and it is born for the body on the third hand it lent.

**What the world says about it.** `Body.practices` is state (snapshot, digest,
`normalizeBody`), `BodyView.practices` carries it to the screen, the chronicle
has a `norm` record (`kept` at the crossing, `forgotten` when the clock takes it
back, with how long it was kept), and the inhabitant sheet has a *"What it does
with its people"* section with the verb, the need, the count and a control that
centres the map on the place. The sheet lists only the places the body **holds**
(`holdsPractice`): the first version showed every note as well, so a panel called
*"What it does with its people"* listed a place taken part in **once** — 6, 5, 4,
2, *1 times* under a threshold of three — and a screenshot of the deployed sheet
is what caught it, not a test. The words are composed where they are read: the
sheet and the chronicle now translate the verbs themselves (`drink` →
*bere* / *drink*, `forage` → *cercare cibo* / *look for food*), which also fixed
the `collective` record, where an Italian reader was being shown `forage`.

**Measured** (`scripts/measure-norm.ts --days 30`, gateway off, the band stepped
as the server steps it):

| Seed | Practices noted | Born in the group | Born by falling in | Living holders | Practices held | Minutes walked to a practice | Mean distance |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1234 | 51 | 8 | 43 | 17 of 17 | 57 | 21 600 | 4.2 tiles |
| 7 | 28 | 2 | 26 | 18 of 18 | 33 | 13 692 | 5.1 tiles |

What the band keeps, by need: seed 1234 — energy 31, water 15, warmth (`body.coreC`)
5; seed 7 — water 15, energy 13. A practice about warmth is the place a body
goes to get out of the wind, which is the first practice that is not about food
or water. Four out of five practices in both runs were born from a **carried
order** rather than from a convened decision: the channel, not the convening, is
what makes a band keep a place. Nothing above `NORM.REPEATS` was ever forgotten
inside thirty days, which is the honest reading — `FORGET_DAYS` is 30 and the run
is 30 days long.

**The numbers of this measurement were not reproducible until this session, and
now are.** The harness stepped the world as fast as the CPU allowed and then
asked the `Deliberator` for a convention, which is gated by `WILL.MIN_REAL_MS` —
a promise about *real* time made to the gateway. On a harness that promise
becomes an input of the simulation: three runs of seed 1234 for 200 days on the
same host gave the same headcount and three different mean energies (0.881 /
0.897 / 0.909), and a faster machine would have produced a different world than a
slower one. The four `measure-*` scripts now pass `minRealMs: 0` and are spaced by
the world's own cadence in its own minutes; the two demography runs repeated for
this document came out **identical to the field**. The figures above replace the
ones first written in this entry (9 / 16 practices, 10 212 / 13 060 minutes),
which were produced by the clock-gated harness and are not comparable. The
server is untouched: there the clock is real because the gateway is, and the
journal is what makes a replay deterministic.

**Survival, before and after — the same harness, the same seed, the same day**
(`scripts/measure-demography.ts --days 201 --seeds 1234,7`, day 200, the
mechanism checked out at `beda405` for the "without" column):

| Seed | Without a practice | With a practice |
| --- | --- | --- |
| 1234 | 18 of 18 alive, mean energy 0.869, no death | 17 of 18 alive, mean energy 0.917, one death: hypothermia, 48.4 y |
| 7 | 18 of 18 alive, mean energy 0.972, 3 pregnant | 18 of 18 alive, mean energy 0.965, 4 pregnant |

Read plainly: the mechanism costs one life on one seed and nothing on the other,
and leaves the band slightly heavier on seed 1234. A practice can carry a body
**farther** than the nearest bank — mean 4.2 and 5.1 tiles, up to
`NORM.REACH_TILES` — and a longer walk in a cold hour is a real cost. That is a
consequence of the mechanism, not a defect in it: a habit that is always the
best choice would not be a habit. Whether the walk should be weighed against
cold is the next question, and it is not answered by guessing.

**Not claimed.** There is still no **sanction**, no **obligation** and no
punishment: a body that ignores a practice is not punished, not criticised and
not marked. What exists is the memory of a place, and the next unit of S4 is the
one that makes a practice something the band can *expect* — with the same
discipline: a mechanism, a parameter, a measure, and no content.

### 2026-11-28, session 97 — a decision that reaches the people who were not there

**A group could not grow.** `collectiveCandidate` finds the bodies that share a
failing need within `COLLECTIVE.REACH_TILES`, `applyCollective` binds them for
`INTENT_MINUTES`, and then the agreement was exactly as wide as the cluster it
was taken in: nine bodies decided, nine bodies acted, and a tenth standing two
tiles away with the same thirst never learned that anybody had decided anything.
Every later unit of S4 — a norm, a sanction, an obligation, a leader — presumes
that a decision can reach somebody who was not in the room, and nothing in the
world could do that.

**What was built** (`packages/world/src/carry.ts`, `carriedDecisions`): a body
acting on a shared decision tells the bodies that stand within
`COLLECTIVE.CARRY_REACH_TILES` of it **and hold no plan of their own**. The
joiner inherits the decision's action, its place, its need and its expiry — the
same minute the group agreed on, not a fresh thirty — and records the hand it
came from (`carriedBy`), how many hands it has passed through (`hops`) and how
many minds took it (`sharedBy`). Two rules make it a mechanism and not a
broadcast:

- **one hand per step.** The carriers are read before anything is handed out, so
  a body told in this step cannot tell anybody in the same step: two hops take
  two steps (`carry.test.ts`, "does not pass an order down a chain in one call").
- **it changes the place, never the act.** A shared intention may only move the
  *place* of an action the reflex was already taking (unchanged from session 27);
  carrying adds no new action and no new permission, and a body that already has
  a plan keeps it — an order is not an interruption.

`COLLECTIVE.CARRY_HOPS` is where the world stops: an order that has passed
through two hands is somebody's story, not the group's order, and the chain ends
there instead of crossing the whole band along a line of neighbours.

**What the world says about it.** `BodyView.intent` now carries `need`, `hops`
and `carriedBy`; the inhabitant sheet adds *"decided together with N"* and
*"seen and joined"*; the chronicle has a `collective` record with
`state: 'carried'` that names the carrier, the joiners, the need in the reader's
own words ("because they lacked Water"), the place and whether the order had
already changed hands. Told as a decision, that record used to read *"0 people
decided together"*; it is now told as what it is.

**Measured** (`scripts/measure-collective.ts --days 20 --seeds 1234,7`, gateway
off, the band stepped as the server steps it):

| Seed | Groups | Carried orders | Bodies told | Carriers | Deepest hand |
| --- | --- | --- | --- | --- | --- |
| 1234 | 20 | 36 | 130 | 10 | 2 |
| 7 | 20 | 80 | 259 | 10 | 2 |

Every carried order was about the same need the group had agreed on
(`body.water` in both runs). In these twenty days every group was unanimous, so
no convened decision was news enough for the chronicle — the carried record is
the first `collective` event these two runs produced, which is also the first
time the chronicle says who carried a decision and who joined it.

**Survival is not made worse** (`scripts/measure-demography.ts --days 400 --seeds
1234`): at day 200, 15 of 18 alive, mean fat reserve 1.00 (all fifteen gaining),
mean energy 0.90, five pregnancies, three deaths — all `hypothermia`, the oldest
known cause. The mechanism can only move where a body walks for an act it had
already chosen, so it cannot change what it eats or drinks except through that
place.

**Not claimed.** There is still no norm, no punishment, no obligation and no
leadership: the joiner is free to drop the order on the next step, and nothing
here makes a body refuse one. What exists is the channel a norm will have to
travel on.

### 2026-11-27, session 96 — a rain you can see, and the ground is wet under it

**The header said "Rain" and the map said nothing.** Sessions 93–95 were
deployment work, so this one went back to the screen with the art gate and looked.
At the spawn on the scratch world, a **6.3 mm/h** shower (minute 760 of day 1,
wind 6.8 m/s) was drawn by 420 sprites of a **1 px × 18 px** gradient streak at
`alpha = min(1, precip / 2.6) × 0.7` — an effective ~0.17 on a line one pixel wide
on a 1600 × 1000 screen: sub-pixel blue specks the eye discards while the header
insists it is raining. The same layer placed itself with `Math.random`, leaned
every drop by a fixed `0.12` rad whatever the wind was doing, and drew no contact
mark where a drop lands. §"Weather is a simulated system" asks for *rain with
splashes and wet ground* and §"It is legible and coherent" forbids a header and a
map that disagree; both were being broken by the drawing, not by the simulation.

**What the screen does now** (`apps/web/src/render/precip.ts`, new, pure and
tested):

- **amounts** — `precipLook(kind, mm/h)` is the one answer for the three layers
  and the ground: the form (`rain` / `snow` / `hail`, and `none` when the rate is
  zero whatever the kind says) and an intensity that is **never below a visible
  floor** for a precipitation the header names (`RAIN_VISIBLE_FLOOR` 0.36,
  snow 0.42, hail 0.45) and reaches 1 at a documented rate (2.6 / 4 / 6 mm/h).
  Intensity scales **both** the count and the opacity, so a drizzle is thin and
  pale and a downpour is a sheet — two pictures of one alpha would differ only in
  brightness;
- **the lean** — `rainLean` takes the unit air vector *on screen* (the same
  `groundRunToScreen` of the wind the deck and the fog drift on) and returns the
  sprite's rotation and the horizontal px/s, so a streak travels along the line it
  is drawn as, capped at `RAIN_SLANT_MAX` (0.5 rad). In still air it falls
  straight down;
- **the wet ground** — `groundSheen(wetness)` is a multiplier on the light each
  ground tile receives, read from **`Weather.wetness`**, the number the bodies,
  the fire and the soil already use: the map cannot be soaked under a dry sky.
  It eases at 6 s, and the visible ground is re-lit when it has moved
  `WET_RELIGHT_STEP` (0.04), so a shower soaks the meadow over seconds rather than
  stepping at the twelve-second shadow pass;
- **the contact mark** — a new 10 × 7 splash (a ring with a crown of three
  droplets and the impact heart) opens and fades over `SPLASH_LIFE_MS` where drops
  land, density `splashesFor`, and only for rain: snow lands, it does not bounce;
- **the seed** — `scatter(seed, …)` and a per-particle LCG replace every
  `Math.random`, so two runs of one seed draw the same first frame and the same
  respawns. §"Determinism" says the drawn world is rebuilt identically; the
  weather layer was the one place that was not true.

The streak itself is now **4 × 22 px** with a bright head, a fade towards the
ground and a one-texel halo either side (`textures.ts`), which is what survives
the mobile band's half-pixel width.

**Verified on the x86 host** (bare mirror fast-forwarded to this commit,
`npm install`, `npm run typecheck` → 0, `npx vitest run` → **112 files / 1 175
tests green** (16 of them new), `npm run build` → 0) and photographed with the
shipped harness (`CHROMIUM_PATH=/usr/bin/google-chrome node scripts/capture.mjs
--fresh --time 760 --wait 15000 --zooms 1,2`), `errors: []` in both bands:

| Shot | What it shows |
| --- | --- |
| `docs/verification/s96-rain-dry-1600.png` (`--time 600`, 10:00, clear) | the dry baseline: a pale meadow, short noon shadows, no particles |
| `docs/verification/s96-rain-1x-1600.png` (`--time 760 --zooms 1`; 12:40, rain 6.3 mm/h, wind 6.8) | streaks across the whole frame, leaning with the wind, the meadow a deeper green under them, splash rings on the ground |
| `docs/verification/s96-rain-follow-2x-1600.png` (`--time 760 --zooms 2`) | the same at follow zoom: one streak crosses a body's own silhouette (rain is the air between the camera and the ground), the rings read as water, nobody floats or clips |

**Scale audit unchanged** — `bodyPx` from the harness sidecar: **39–70 px at 1×**
(floor 36) and **75–141 px at 2×** (floor ~120 for adults, children smaller): the
people did not shrink to make room for the weather.

**Audits.** *Sandbox*: `grep` of `objective|quest|mission|victory|defeat|score|
achievement|unlock|game over|campaign|chapter|ending` over `apps/web/src`,
`apps/server/src`, `packages/sim` → every hit is `requestAnimationFrame`,
`setSending`, `transmission` (a technique's), or `SpawnPoint.score` (the
generator's own choice of a spawn); no UI element asks for a goal, no state
machine ends the world. *Cap*: `grep` of `cap|MAX_|slice(|limit` → 262 hits, all
budgets of drawing, streaming, payload or computation (`MAX_INFLIGHT`,
`MAX_ARRIVED`, `MIN_CHUNK_CACHE`, `MAX_SPEED`, `MAX_STEP_MINUTES`); the three
`*_MAX` of the new module are sprite budgets, and nothing truncates the simulated
state. *2D isometric*: the new particles are PixiJS sprites on `app.stage`
(2D pipeline), the ground is still tinted per tile from the same ephemeris, the
elevation levels are untouched, `north` unchanged, no runtime 3D.
*Determinism*: the drawn weather is now a function of the seed.

**Not declared done, and why.** The splash is drawn in **screen space** (it is a
7 px contact mark, not an object of the world that must be occluded); a splash on
a slope does not follow the slope, and one over water is drawn like one over
meadow. Both are declared here rather than discovered later.

### 2026-11-27, session 95 — the world leaves the card, and a copy of it lives outside the house

**The deployment moved off the microSD.** Sessions 93 and 94 made the save cheap
enough to survive a card (a budget of `WRITE_BUDGET_MB_PER_DAY`, the journal split
into an append-only table); this session took the last step the owner asked for
and put the live database where writes cost nothing: **the world now runs in RAM
on `192.0.2.10` and its durable copy is a snapshot in Google Drive.**

**The shape of it.** `/data` is a 1.5 GB `tmpfs` (`storage-docker-ram-ai\x2dsociety\x2dgame.mount`,
`Before=docker-stacks.service`, so the stack cannot start on an unmounted RAM
directory). Every `BACKUP_SNAPSHOT_SECONDS` (900 s) the server freezes the open
database with `VACUUM INTO` — one read transaction, no downtime, **325–424 ms**
for a 64 MB world — gzips it (**65 433 600 → 7 921 908 bytes, 8.26:1**), and
uploads it with `rclone` to `gdrive:ai-society-game`: a new name in `history/`
first, then a server-side copy onto the alias `world.db.gz`. The bodies' memory
(`memory.db`, 433 KB gzipped) and `app.secret` travel in the same round, because
a world without its minds' past or its cookie key is not the same world. 96
snapshots a day are ~790 MB, inside Drive's 750 GB/day and a rounding error of
the 15 GB quota.

**A cold boot refuses to invent a world.** `apps/server/src/index.ts` calls
`Backup.restore()` before the store is opened: RAM if it holds a database that
passes `PRAGMA integrity_check`, else the cloud's `latest`, else the newest
`history` entry, else the last-resort SSD copy (`/fallback`), else **it throws and
the container does not start**. Losing the RAM must cost the minutes since the
last snapshot, never the civilisation. Verified on the live host: tmpfs wiped,
container restarted, `[backup] restored world.db.gz (latest)` → the world came
back at tick 71 666.75 with 3 778 events and 4 974 journal entries.

**Two hosts, one stream.** The x86 build host has no world and
the game host (`192.0.2.10`, LibreELEC) has no toolchain, so
`scripts/deploy-remote.sh` builds `linux/amd64` there and carries the images over
one pipe (`docker save | gzip -1 | ssh | gunzip | docker load`) plus the compose
file, then restarts the unit. `pull_policy: never` keeps the unit's own
`ExecStartPre` pull from replacing a locally loaded image with a `latest` that
Docker Hub does not have (the repository is private and unpublished). The two
external networks left the compose file: this host shares no network with the
Pi's LiteLLM container, so the gateway is reached at its published port.

**What commissioning taught, in the order it taught it.** (1) A `node:*-slim`
ships no system CA bundle, so `rclone` failed `x509: certificate signed by unknown
authority` while Node's `fetch` kept working — the image installs
`ca-certificates`. (2) The SSD fallback was a *host* path the container could not
see; compose mounts it at `/fallback` (`BACKUP_FALLBACK_HOST_DIR` vs
`BACKUP_FALLBACK_DIR`) and the directory is uid 1000. (3) rclone prints its
`NOTICE` banner first and the diagnosis last, so the reported error was
`CRITICAL: Failed to create f` — `short()` now keeps the **tail**. (4) The first
save after the move met Google Drive's `403 rateLimitExceeded` (every rclone in
the world shares one client id) and the world then sat unconfirmed until the next
snapshot fifteen minutes later; a refused snapshot is now offered again by the
save clock — the same frozen image, at `SNAPSHOT_RETRY_SECONDS` doubling to
`SNAPSHOT_RETRY_MAX_SECONDS`, reset on success — while the freeze keeps its own
cadence. (5) The folder held **two objects called `world.db.gz`**, eight
megabytes apart: Drive has no unique names and a copy onto an existing alias is
not guaranteed to update *that* object, while `restore` reads that name first.
The alias is now deleted until a delete reports nothing is left and then written
once, the prune collapses duplicates, and a test holds the cloud to one object per
name. (6) The shared rclone client id is **being retired during 2026**, which is
the same finding from the other side; the deployment now carries the owner's own
OAuth client, and its token was minted by hand once, exchanged server-side
(`apps` proof: `exchange=ok`), and shown to refresh itself — the expiry was set to
2020, `rclone` refreshed it and rewrote the config with a 2026 expiry.

**Verification on the shipped host, with the clock running.** `/api/health` →
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`; `/api/status` →
`backup.uploaded: 1`, `lastBytes: 7 921 908`, `lastMemoryBytes: 433 152`,
`lastSnapshotMs: 346`, `lastError: null`; the cloud holds exactly one
`world.db.gz`, one `memory.db.gz`, `app.secret` and a `history/` of paired
entries; the alias was fetched back, gunzipped and opened read-only — `integrity:
ok`, tick **72 061.15**, 5 006 journal entries, i.e. the tick the server was
serving; and with nobody playing the chronicle grew 3 776 → 3 806 events in the
time it took to commission it. **Then the periodic path ran on its own, with the
new OAuth client**: fifteen minutes later `uploaded` went 1 → 2,
`lastBytes` 7 938 694 at tick 72 241, `lastMemoryBytes` 436 013, `lastError: null`,
and the cloud's alias grew to exactly that size with a new paired `history/` entry
— the first upload that the owner's own client, not rclone's shared one, ever
signed. `https://game.example.com` answers
through swag, whose upstream for that host was changed from `192.0.2.11` to
`192.0.2.10` in the same session (`nginx -t` clean, reloaded, the public
`/api/health` returns 200).

**The instruction the next session reads was wrong too.** The recurring task
(`79cb9ab0`, the daily continuous-development run) still told tomorrow's agent to
deploy on `192.0.2.11` and to *build locally arm64 on the deploy machine* — an
instruction that is now both impossible and dangerous. Its stored prompt was
updated in place: the hosting section describes the two hosts, the tmpfs world and
the restore gate; the deploy step names `./scripts/deploy-remote.sh`; and the
gateway host survives only as what it still is (the LiteLLM exit point). Stored
task prompts are application data, not repository files (`.aider-desk/` is
ignored), so nothing about this appears in the diff — it is recorded here because
a future session must know that the prompt it is running was edited on this date.

**The suite and the build**: `111 files / 1 159 tests` green on the x86 host
(260 s), `npm run typecheck` clean, both images built there and relayed. The
backup file carries 14 tests of its own, including the two that this session
learned the hard way.

**What this unit leaves behind it, concluded or decided.** (1) The **cold boot was
exercised for real** later the same day, on the owner's word — `reboot` right after
a confirmed upload, ssh back in 32 s, tmpfs empty, restore from the cloud, the world
at tick 72 430.95 from a snapshot frozen at 72 421, public health 200; the numbers
are in MEASURE.md and the bound it proves is `BACKUP_SNAPSHOT_SECONDS`, not a surprise.
(2) The **model gateway stays where it is**: the owner decided on 2026-11-27 that
LiteLLM remains on `192.0.2.11`, reached by its published port (standing decision
in `project_vision.md`); no relocation is planned, and a gateway that is off costs
the *will* layer its answers, never the tick. (3) The remaining shape debt is the
hot state as one row of JSON, counted in README.md §8 and still the next unit of simulation
work.

**The last path to the card, closed the same evening (18:00 UTC).** The owner asked
whether the DB still writes anything to disk. The answer was yes in one place: the
image ships SQLite's default `TEMP_STORE=1` and no `TMPDIR`, so a query that spilled
a b-tree would have written it to the container's `/tmp` — which is the overlay on
the card (`df /tmp` → `overlay 439G`, not the tmpfs). `TMPDIR: /data` now points that
at the world's own tmpfs (inside its 1.5 GB budget, rather than
`temp_store=MEMORY`, which would let one runaway sort grow the heap with no
ceiling). Then the measurement that matters: **`node:sqlite` already keeps its temp
database in memory** — a 500 000-row `CREATE TEMP TABLE … ORDER BY` reports `temp`
with an **empty file** in `PRAGMA database_list` and opens **no `etilqs*` file**,
while a test database written under the container's `/tmp` in the same container did
land on the block device (**7 245 824 bytes** of `io.stat` writes, measured on the
container's cgroup). So the card sees nothing of SQLite today, and the variable keeps
it that way if a future driver changes its mind. Deployed as a compose-only change
(`docker compose config -q`, then `systemctl restart docker-compose@ai-society-game`):
container healthy in 47 s, `TMPDIR=/data` verified inside it, the world continuous
across the restart (tick 72 857.8, 3 837 events, 5 057 journal entries,
`uploaded: 1`, `lastError: null`, `history: 13`), public health **200**. No image was
rebuilt — nothing under `apps/` or `packages/` changed.

### 2026-11-27, session 94 — the journal is a table, and a save is a budget

**The journal is a table, and a save no longer grows with the age of the world.**
The 46.6 MB were **42.3 MB of decision journal** — 4 774 prompt+answer entries of
replay material, and the one part of the state that never changes once written.
Rewritten whole every save, that is write amplification by design: the world got
older, so it got slower and the card got hotter. The journal now lives in
`decision_journal` (`world_id, seq, tick, kind, entry, created_at`, `PRIMARY KEY
(world_id, seq)`), append-only: `applySavedWorld` rewrites the **hot state** (bodies,
weather, camps, the policy, the ground) and appends only the entries the world has
produced since the last write (`INSERT OR IGNORE` on `seq`, so a repeated save is a
no-op and a rollback does not duplicate the past). A world opened on a table of
100 entries appends only the 101st; a snapshot written before the split still
carries its journal inline, and its first save is the migration.

**The digest is computed in pieces, because the state is no longer one string.**
`digestOf(row, hotJson, journalHash, events)` is the same 16 hex characters as
before, built from the hot JSON and the journal's hash. The journal's hash is a
**fold** — `h := sha256(h | entry | '\n')` — not a hash of the concatenation: a
fold can be continued from the value already on disk, a concatenation cannot, and
the hash of a journal must not depend on how many saves it took to write it
(`digest.test.ts` holds that on the awkward corners too). One small hash per entry,
~1 µs, is the price of that property. At boot the server folds the entries once and
from then on only the new ones.

**The cadence is a budget, not a constant.** `WORLD.SAVE_SECONDS` (10 s) is the
floor, `WORLD.SAVE_SECONDS_MAX` (600 s) the ceiling and
`WRITE_BUDGET_MB_PER_DAY` (1 024 MB) the money. The server keeps a trailing ledger
(30 minutes) of the bytes the process has actually handed to the block device
(`/proc/self/io` → `write_bytes`: snapshot, journal, chronicle, memory, WAL — the card
does not care which table a byte belongs to) and lets the interval follow the measured
rate, at most one doubling or halving per save (`nextSaveIntervalMs`, pure and tested).
A world that grows is written **less often**, never written more; nothing is dropped;
an act of a hand still saves at once. The first save after a boot measures whatever it
happened to do — the migration of a pre-split snapshot cost **12.1 MB** and the ledger
briefly read 706 GB/day — and the one-step rule is what stops such a sample from
pinning the cadence, which is why the estimate is a rate over a window and not an
average of the per-save cost (the first version averaged, and one 134 MB migration
pinned the ceiling for the rest of the process's life while reporting 19 GB/day).
`/api/status` reports the arithmetic it is living by:
`writes: { budgetMbPerDay, cadenceSeconds, measuredMbPerDay, lastSaveMb,
journalEntries }`.

**The WAL has a size, and a save no longer rebuilds the state per event.** The deployed
store held a **98.5 MB** `world.db-wal` beside its 100 MB database: the autocheckpoint
resets the frames but never shrinks the file, so it kept the high-water mark of the old
46 MB saves. `PRAGMA journal_size_limit=16777216` gives it one. And `record()` — the one
door an event takes, from the tick or from a mind answering between two ticks — inserts
its row and asks the save clock; it does not stringify the world.

**Tests.** `apps/server/test/persistence.test.ts` (8 cases): 2 MB of journal →
kilobyte-scale snapshot on disk with `journal: []` in the row; the entries land in
the table in the world's own order; a second save appends nothing; only what was
produced since the last save is appended; a boot reads the journal back in order; a
pre-split snapshot is migrated to the table and a repeated first save is not a
second copy of the past; the cadence never beats the floor nor passes the ceiling;
a heavier world is written less often and, below the ceiling, the interval spends
the budget exactly; `/api/status` reports those numbers.

whose unit is the digest.

### 2026-11-27, session 93 — the digest of a deep world is not rebuilt to answer a poll

The deploy of session 92 did not fail on the shore: it failed on a **smoke test**.
`GET /api/status` on the running world was enough to take the container past its
768 MB limit — `FatalProcessOutOfMemory` inside `String::SlowFlatten`, the stack
going `node::crypto::Decode<Hash>` → `String::WriteUtf8` → `NewRawTwoByteString`,
container exit **133**, and `docker compose up --abort-on-container-exit` took the
web container down with it (systemd restarted the unit at 11:16:46). Nothing was
wrong with the endpoint's answer; everything was wrong with how it was computed.

**What it cost, measured on the deployed store** (`data/world.db`, tick 69 183,
`sim_state` **46.6 MB** of JSON — 4 774 journal entries, 18 bodies, 1 380 foraged
marks, 3 688 events; the container sat at **460.6 MiB of 768 MiB**):

| what | how long (RPi5, one thread) |
|---|---|
| `sha256` over 48 MB of bytes | **54 ms** (889 MB/s — the hash was never the problem) |
| `JSON.stringify(sim)` | **962 ms** |
| the digest as it was, `${seed}|${tick}|${speed}|${paused}|${json}|${events}` | **1 626 ms** |
| the digest now, from the saved JSON | **427–567 ms** |

The 1 626 ms was not the hash: a template with three parts and a 46 MB string
builds a **93 MB cons-string**, and `hash.update` has to flatten it before OpenSSL
sees a byte. `/api/world/state` — the endpoint the interface polls on its own
clock — computed exactly that on **every request**, on top of `JSON.stringify`:
2.6 s of a single thread and ~200 MB of transient allocation per poll, at deep
time, and `/api/status` (unauthenticated, the smoke test's own target) did the
same. What nobody had noticed is that **the field is not read by anything**: the
window (`apps/web/src/types.ts`) declares `digest`, the i18n has a label for it,
no component renders it.

**The digest is now written where the state is written.** Every save builds the
JSON anyway; `applySavedWorld` — the one door a save goes through in the server —
hashes that string in pieces (no concatenation, no flatten) and keeps the result
on the runtime (`WorldRuntime.digest`). `/api/world/state` and `/api/status` read
it; at boot the runtime is opened from the row it was loaded from and gets the
digest of that row (one pass over the string, 80 ms). Nothing on a request path
touches the state to answer any more, and the digest a screen reads is, by
definition, **the digest of the state the world last wrote** — exactly what a
comparison against a replay wants. The snapshot export keeps the **live** digest:
it is the one place the whole state leaves the world on purpose.

**Two implementations of the same bytes.** `stateDigest` accepts the state or the
JSON that was just written. From the JSON it hashes the string; from the object it
walks the value writing JSON's own bytes (`writeJson`), member by member, into
64 KB pieces — a first version wrote one hash call per token and cost **7 s** on
the real state, because every call is a crossing into OpenSSL. The equality with
the formula the world has been identified by since S0 is not a claim: `digest.test.ts`
holds it on a real world and on the awkward corners (a hole in an object, an
`undefined` in an array, `NaN`, `±Infinity`, `-0`, `1e21`, `1e-7`, quotes, newlines,
``), and it was measured on the deployed 46.6 MB state —
`c6a74d4974641ec8` from both paths, and from the old formula.

**Two dead things went.** `worldDigestFor` (`apps/server/src/app.ts`) was a second
digest formula — `sha256(seed|tick|JSON.stringify(sim))` — exported and **never
called**; a second definition of the world's identity is a trap, and it is gone.
The `sha256` and `prepareSave` imports it kept alive went with it.

**Tests.** `apps/server/test/digest.test.ts` (5 cases): the digest equals the
formula on a real runtime and on the awkward values; it moves with the chronicle,
the clock and the seed, and is 16 hex; a poll **never stringifies the state** (a
probe property on `rt.sim` is watched through a patched `JSON.stringify`); a poll
answers with the digest of the last write and moves **when the world is written**,
not when it is merely changed in memory. The two poll cases fail on the old code
(verified by reverting both the route and the digest for a run: `expected [ {…} ]
to have a length of +0 but got 1`, and the write-contract case).

**Declared debt, with numbers.** The snapshot is still 46.6 MB and
`WORLD.SAVE_SECONDS` is 10: every ten seconds the server stringifies 46 MB (~1 s on
the Pi) and writes it to SQLite (~4.6 MB/s of WAL — the WAL file was 49 MB when
this session looked). The bulk is `journal` (4 774 prompt+answer entries of replay
material). That is the next unit: **the journal belongs in an append-only table,
not inside `sim_state`**, so the snapshot stays small — and the digest of a world
is then the digest of its parts, not of one 46 MB blob. It is declared here and in
README.md §8 rather than fixed in a session whose unit is the digest.

### 2026-11-27, session 92 — a lake's edge is its basin's contour, and the front walks its own line

The first water a player sees is the pond beside the spawn, and it was drawn as a
**rectangle**: eight tiles of straight edge per cell. The hydrology decides the
water's *level* on a `HYDRO_CELL_TILES` (8) cell, and `waterAt` read that same
level back per cell, so the water ended where the cell ended. The level is now
read at the tile and the shore is the ground's own contour — the tile is water
when its ground stands below the level its own basin holds.

**A surface is flat, so the level is a property of the basin.** `lakeLevelAt`
(`packages/world/src/hydrology.ts`) reads the cell the tile is in: a lake cell
answers with its own level; a cell the flood calls dry answers only if a lake
within one cell stands at *exactly* that cell's own flood table
(`LAKE_BASIN_EPS_M`), which is the same basin — the priority flood gives every
cell of a basin one table, so this is equality, not a threshold. A cell whose
table stands higher (the cliff wall behind the lake) or lower (a hollow that
drains elsewhere) is land whatever the tile under it does, and the rim a dry cell
may take is capped at `LAKE_SHORE_REFINE_M` (2.5 m) — a shore, not the foot of a
cliff. Measured on the preview seed: the spawn pond went from **87 tiles in rows
of 3→9 with one straight side per cell** to **197–201 tiles in rows of
5,5,7,6,6,7,7,8,8,9,9,9,10,8,7** — an organic rim; 62 % of its water now sits in
cells the coarse flood calls dry, which is exactly the band this unit opened.

The first two attempts at this failed and their failures are the reason the rule
is written as a basin test. Interpolating the level bilinearly between cell
centres tilted the surface (water climbing a ramp, which the hydrology section
forbids) and invented a **16.4 m lake** at `BEYOND_NINETY_SIX` (seed 7, −1416,
1056): a ramp across a gorge, caught by `waterreach.test.ts`. Excluding only
"cells whose table is far below the cap" still left single-tile puddles in the
hollow behind a cliff (seed `society`, −3783, −829: one tile, 1.39 m deep, its own
cell's table 54 m above the lake's 46.9). A basin's table is either the lake's or
it is not.

**Two defects the wider water exposed, both fixed in the mechanism.**

1. *A band that woke in the lake.* `spawnBand` scatters eighteen people over
   `BODY.BAND_SCATTER_TILES` (7) around the spawn, while the spawn search only
   required the 5×5 block underfoot to be mostly dry. With the shore running to
   the terrain's contour, six of eighteen people woke standing in a lake
   (seed 20260101, spawn 4128,−1248: the camp was under 1.02 m of water, and
   `ignitionRefusal` answered `WET_GROUND` for all 5 760 sampled minutes — the
   whole band's ground was water). The search now requires **every tile within
   `SPAWN_DRY_RADIUS_TILES` (9) to be land**, and `spawnBand` will not place a
   body on a water tile: a scatter point the shore has taken is answered with the
   ground the band was born on. Cost: the search samples a disc of 254 tiles per
   candidate (~2.5–6 s per uncached seed, once per world).
2. *A front that stepped over a one-tile water finger.* `advanceFire` walked its
   step by reading the ground at `GROUND_PROBES` (24) evenly spaced points of the
   *radius*, then rounding them to tiles: a step longer than 24 tiles (a 16-minute
   call at 8 tiles a minute is 131) took a 5.5-tile stride and read one tile in
   six, and even a one-tile stride skipped a tile wherever the ray passed a
   corner. A fire ran 179 tiles across a lake at (−1752, −1353) with sector 23
   spent *on the far bank*. The step is now **one read per tile of the path**
   (a raster walk of the segment, plus the two tiles a diagonal step passes
   between), with `FIRE.MAX_STEP_TILES` (256) as the most ground one call may
   walk — a call asking for more is a call for more than a tick, and the head
   finishes the rest next time. `GROUND_PROBES` is gone: a probe count is not a
   walk.

**Tests.** New `packages/world/test/shoreline.test.ts` (2 cases) holds the two
halves: the rim *is* refined into the cell next door and is never deeper than
`LAKE_SHORE_REFINE_M`, and water stands only in its own basin (each wet tile's
cell table equals its surface or is a lake), with the largest body of each level
holding > 60 % of it — beaches and islands split a rim, a leak does not. Both fail
on the old code (`refined = 0`) and pass now. Four existing tests had to be fixed
because they had written down a world that moved: `body.test.ts` looked for a
tile 0.1 more productive than the poorest in sight (the new spawn is a uniform
meadow: 0.5038–0.5160, a 0.012 spread — it now stands on the *richest* tile and
names the poorest, which the 1 400 kcal/unit rate still separates by 17 kcal) and
looked for a cold windy hour on day 3 only (it now searches ten days);
`groundedit.test.ts` dug a lake tile three tiles from the spawn where the file had
already worked the ground (the cooldown answered `TOO_SOON`), and its act's place
is *where the stroke begins*, so the stroke now begins on the water.

**The art gate, on the very first frame.** `scripts/capture.mjs --fresh --time 720
--zooms 1,0.5` on the x86 host, at 1600×1000, from seed `society`: the pond now
reads as a coast — a browner beach at its rim, a darker wet band at the waterline,
a rim that curves with the ground instead of turning on a cell boundary — with the
eighteen bodies of the band on green meadow, trees, rocks and flowers around them,
each sprite on its own shadow, and the HUD line *"…Indica l'acquA, senza parole."*
No rectangle, no body in the water, no seam between the shore and the grass.
Screenshots: `docs/verification/pond-92-z1.png` (default zoom, 1×) and
`docs/verification/pond-92-z0.5.png` (minimum zoom, 0.5×; a body still ≥ 28 px).

### 2026-11-26, session 91 — the batch is asked of the chain, and a reload is the same mind

The constitution puts the pipeline that curates a training batch — credit
assignment, case priority, curriculum — **on our LLM chain**, and forbids it from
ever blocking a step. The mechanism commit of 2026-11-23 (the first half of this
unit) shipped the world's own label and left the sentence in README.md §8: *the batch is
curated by "newest", not by the LLM chain*. This session finished the wiring,
proved it at the boundary, and paid for two defects the wiring exposed.

**The question, asked outside the tick.** `curationObservation`
(`packages/world/src/will.ts`) describes the newest `CURATE_CANDIDATES` (96)
lives of the pool — each one a body, a minute, an act, the gain its own body
measured, how many steps have already read it, and the body's situation in the
same 28 numbers the network reads — beside the world's own labeling of the same
pool, so the answer is judged against a yardstick it can see. `maybeCurate` asks
it on `CURATE_EVERY_MINUTES` (720) cadence through the same gateway, never
awaited, and only when the pool can answer something (`pool ≥ MIN_SAMPLES`).

**The answer.** Zod (`CurationSchema`), then the world's semantics: an id that is
not in the pool names a life nobody lived and is dropped, a duplicate is dropped,
an emphasis outside `[CREDIT_MIN, CREDIT_MAX]` is clamped, more picks than a step
reads are cut (not queued). What survives becomes a `BatchCuration`
`{ tick, by, picks[{id, credit, why}], because, readAt: null }` **in the policy
record**, where the next step finds it, reads exactly it, marks it read (`readAt`),
and keeps only the picks it could read. The chronicle hears about it as a
`curate` event with `by`, `picked`, `pool`, `because`; the World drawer's *Shared
mind* panel shows who chose the batch the mind last learned from.

**With the chain off, late, or refusing** the batch is the world's own label —
`labelBatch` (`packages/policy/src/net.ts`): score
`√(advantage⁄maxAdvantage) × (1 − NW + NW·novelty) × 1⁄(1 + used) × e^(−age⁄recency)`,
credits from `CREDIT_MIN` to `CREDIT_MAX` by rank, and the step divides by the
total credit so an emphasized batch is never a bigger step. That is a curriculum
of measured outcomes, not a queue: what the band lived, what it gave, what nobody
has read yet.

**Two defects the wiring exposed.**

1. *A digest that depended on a window that had moved.* A curation names lives by
   id; when the 256-experience window rotated, the picks of the lives that fell
   out stayed on the live record while `normalizeCuration` dropped them on load —
   so a reloaded world and the live one disagreed on the state hash. Two fixes:
   `pruneCuration` runs on every rotation, and `trainPolicy` stores only the picks
   its step actually read. Regression test: *"keeps only the lives its step could
   read, so a reload is the same mind"* (`packages/world/test/policy.test.ts`).
2. *A metric that could lie.* `curated++` incremented when an answer parsed, even
   when every life it named had left the window before delivery — the panel and
   `/api/admin/will` would have said the chain chose the batch while the batch was
   the world's label. The counter now moves only on delivery, and a wholly stale
   answer is journalled `accepted: false, reason: 'stale'` and counted as neither a
   curation nor a refusal.

**Proof at the boundary** (`apps/server/test/policy.test.ts`, four new tests
driving a fake gateway through the real `Deliberator`): the question is asked once
per cadence and not twice in the same minute; every id it names is a life the pool
holds; the next step reads exactly those and marks the choice read once; a
refusal is journalled with its reason and leaves the mind on its own label; a
chain that is off asks nobody and the band keeps learning; a life the window let
go while the model was thinking is delivered as nothing and journalled `stale`.

**Measured** (`npx tsx scripts/measure-policy.ts --days 30 --seeds 1234,42,7`, the
server's own `createRuntime`/`stepRuntime`, no model involved — this is the
deterministic fallback path, which is what the numbers can speak about):

| seed | steps | pool | coverage | weights moved | spread of the last batch | demonstrated (of 18) | CPU / simulated day |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1234 | 719 | 256 | 54 % | yes | 0.2624 | 3 | 0.19 s |
| 42 | 719 | 256 | — | yes | 0.4217 | 4 | 0.17 s |
| 7 | 719 | 256 | — | yes | 0.3676 | 2 | 0.19 s |

Honest reading: the *mechanism* is the one measured at session 49 (the shared
network, the hourly step, the per-body proof), and the digest fix does not touch
the gradient — the same three seeds take the same 719 steps with the weights
moving. What the emphasis changed is *which* individuals cross the proof
threshold: 9 of 54 body-runs demonstrated across the three seeds (session 49
measured 3 and 6 on seeds 1234 and 7 with the old queue, i.e. 9 of 36 on two
seeds). Seed 7 fell from 6 to 2 while seed 42 gives 4 — a **redistribution, not a
demonstrated improvement**, and it is declared here as an open question rather
than smoothed: does emphasis on rare high-gain experiences help an individual's
own window prove learning, or starve the common case?

**Screenshots** (`docs/verification/mind-1600.png`, `mind-390.png`; produced by
`scripts/capture.mjs --fresh --warp 3 --drawer world` on the x86 host with
`google-chrome`, desktop 1600×1000 and mobile 390×844): the *Shared mind* panel
reads *Steps 71 · Samples 256 · Advantage 1.151 · Acts 2 625 · trained at #4325 ·
By: reflex · Picks: 32 · Coverage: 54 %*, the band of eighteen walks under it, and
the layout holds at 390×844. The same shots exposed two lies that are now fixed:
the `t = 0` note promising a naked planet was drawn in a world with eighteen
people in it (it now needs `population === 0`, from the authoritative state), and
the batch line printed *By: Model* for every chooser that was not the reflex,
losing the provenance the record exists for (`BatchCuration.by` is the model that
answered, or the word `reflex`).

**A question with no slot — the defect the deploy exposed.** The unit above was
proven at the boundary with a fake gateway driven by hand, and it was dead in the
world it was shipped for. The deployed world's own record says so: 41 simulated
days, 984 policy steps, and `policy.curation.by` is `reflex` at every step while
the journal holds 4009 entries (`talk` 1252, `intention` 1539, …) and **not one
`curate`**. `maybeCurate` was the fourth question of the odd turn of the ticker,
behind `maybeName` and `maybeNameConcept` — questions re-asked every half second
— and with `WILL.MAX_IN_FLIGHT = 2` slots already taken it was held back on every
turn; with the chain off it returns before the gate, so it never ran in either
configuration. The order of a turn is now the deliberator's own business
(`Deliberator.turn(rt, willTurn)`), it asks the rarest question first, and
`apps/server/test/policy-turn.test.ts` holds it there: with a chain that never
answers the first request of a turn must be the curation. On the old order both
tests fail with the first request being a naming question — i.e. the batch was
never asked at all. The general lesson, recorded because it will recur: a proof
at the boundary with a gateway driven by hand says nothing about whether the
ticker ever calls it, and the deployed chronicle is the only witness that does.

**A question a small model can answer, and a silence that is recorded.** Fixing
the order exposed the second half of the same defect: the question itself was
unanswerable. Measured against the deployment's own gateway (the probe is the
world's own `curationObservation`/`curationPrompt` plus the deployment's chain
configuration), the question about 96 lives was **54 000 characters** — each
situation written out as a dictionary of 28 named fields — and every model of the
chain failed it: `openrouter/free` timeout at 18 s, four `ollama-cloud` models
HTTP 402, `groq` HTTP 400, `gemini` 429, `synthetic` timeout at 26 s, **no answer
in 91 s**. Three changes, each with its reason:

1. *The situation is two digits per feature, in the network's own order, with the
   legend stated once in the system prompt* (`curationObservation`), and the
   question shows `CURATE_CANDIDATES` = 16 lives instead of 96: **54 000 →
   6 500 characters** (`will.test.ts` holds the bound at 16 000).
2. *The answer is given its own room*, `POLICY.CURATE_MAX_TOKENS` = 1 500: an
   answer that names 32 lives is ~700 tokens of JSON by itself, and with the
   deployment's `LLM_MAX_TOKENS` = 700 every model ended **"truncated before
   answering"**.
3. *A chain chooses priority, never exposure*: `trainPolicy` fills the step to
   `POLICY.BATCH` from the world's own label after the model's picks, so a
   smaller question does not make a smaller step and a life the model was never
   shown is still read (`policy.test.ts`: *"reads a choice that arrived from
   outside, once, and with the emphasis it was given"* now asserts `samples ===
   POLICY.BATCH`, not 3).

And **a silence is an outcome**: it is journalled (`accepted: false, reason:
'unavailable'`, with what the gateway said in `answer`) and buys
`POLICY.CURATE_RETRY_MINUTES` = 60 instead of the full 720-minute cadence. Until
this, a gateway that refused every curation left **no trace at all** — which is
precisely why the feature could ship dead and look alive in every test.

**The room was asked for on the wrong call — the third defect the deploy exposed.**
With the order fixed, the deployed world began asking the curator question on its
cadence and journalling `accepted: false, reason: 'unavailable'` every hour, with
`latencyMs: 0` and the gateway's own words in `answer`: *"truncated before
answering"*, *"timeout after 1500 ms"*, *"ollama-cloud/kimi-k2.6: HTTP 402"*. The
token room added for this question (`CURATE_MAX_TOKENS`) had landed on the
**collective** call — a caller's option applied to the wrong caller — so the
curation still went out with the deployment default (700) and every model spent it
ranking lives and was cut off. Two changes, and one diagnostic:

1. *The call asks for its own room* (`Deliberator.curate`), and the collective
   call takes the default again. The regression test reads the **request**:
   *"asks with the room its answer needs, not the deployment default"* asserts
   `max_tokens === POLICY.CURATE_MAX_TOKENS` on the body the client sends — a test
   that read only the answer could not have seen this.
2. *The question shows only what the chooser may choose.* It carried the world's
   own label for the whole pool (32 ids), while the rules of the same prompt forbade
   naming an id that is not a candidate: a third of the question was unusable, on a
   prompt that has one attempt. The reflex block is now cut to the lives on show,
   and `CURATE_CANDIDATES` is **8** (96 → 16 → 8): the question is **3 784
   characters** (system 1 881, user 1 903) against 6 739 at 16 lives.
3. *The probe asks the world's question.* `scripts/probe-llm.ts --curate` builds
   `curationObservation`/`curationPrompt` from the policy in `data/world.db`, asks
   it through the deployment's own client and runs `parseCuration` on the answer,
   printing the question size, the room, the answering model and the verdict. It
   also stopped passing a directory where `loadAppSecret` expects the secret file
   (it wrote its secret over `data/`).

Measured on the live gateway, same state, one hour apart: before, **eight attempts,
no answer** (429s on gemini/cloudflare, an embedding id 404, a transcription id 400,
a prompt-guard classifier 413, the last model left 1 500 ms of the clock); after,
`gemini/models/gemini-3-flash-preview` **answered in 14 155 ms** and the validator
**accepted**: 8 lives, credit 0.5..2.0, *"Prioritizing high-magnitude negative gains
and unusual idle losses to refine survival efficiency."*

**Verdicts.** `Deliberator.turn` — **added** (order of a turn, rarest first;
`app.ts` keeps the phase split); `policy-turn.test.ts` — **added**;
`curationObservation`/`curationSystem` — **rewritten** (compact situation, legend
once, 8 candidates, reflex block cut to the candidates); `curationObservation`'s
`body` field — **deleted** (the id
already names the life; provenance is not needed to choose); the silence path of
`Deliberator.curate` — **fixed** (journalled, hourly retry); `trainPolicy` —
**fixed** (fills the step from the label); the observation tests — **rewritten**
(compact form, size bound);
`packages/policy` labelBatch/`train` emphasis — **kept**;
`BatchCuration`/`BatchPick`/`sampleId`/`normalizeCuration` — **kept**;
`pruneCuration` — **added** (rotation); `trainPolicy` — **fixed** (stores what it
read); `Deliberator.curate` — **fixed** (delivery accounting, `stale` journal);
`MindPanel` — **fixed** (provenance) and the `t = 0` note — **fixed**
(population); the four curate tests — **added**; the curation observation/prompt/
schema — **kept** (written 2026-11-23, now exercised).

**Closure of the session.**

| gate | result |
| --- | --- |
| build / typecheck / tests | `npm run typecheck` green on all six projects; full suite on **both** hosts after the third fix — the x86 build host **1127 tests, 107 files, 0 failed**, and the Pi's own deploy run the same **1127 / 107**; the new regression test is *"asks with the room its answer needs, not the deployment default"* |
| cap audit | `grep -nE "\bcap\b\|MAX_\|\.slice\(\|\.limit\("` over the touched files: the only ceilings are `POLICY.BATCH` (how many lives **one step** reads), `CURATE_CANDIDATES` (how many lives one question shows the model — a context budget), `PROOF_WINDOW`, `CREDIT_MIN/MAX` (the range one pick may carry) and text truncation of `why`/`because` (prose in a record). `.slice()` hits are array copies. Nothing bounds how many experiences a world collects, how many steps it takes or how long its history grows |
| sandbox audit | the §"Closure" grep re-run over `apps/{web,server}/src`, `packages/{world,policy}/src`: 32 hits, all annotated — 15 the *place* score of the spawn search, the rest prose that says a thing is **not** a score or a game over, plus the local `score` of `labelBatch` (curriculum priority, allowlisted in `purity.test.ts`). Nothing ends a world, no UI element assigns anything to anybody, and the batch curation is about the mind, never about the player |
| 2D isometric audit | no renderer code touched this session: the map is still the PixiJS sprite pipeline with tiles, elevation levels, y-sorting and per-object shadows; the screenshots below show it |
| scale audit | unchanged and untouched (no sprite, camera or zoom code changed); the World drawer screenshot is at the default zoom with the band legible |
| idle run | the deployed world grew with nobody playing: tick 59 011.8 → 59 027.5 and 3258 → 3259 chronicle events in two minutes with no session open, and the journal itself was written by the world (`intention` 1539, `collective` 304, `concept` 519) |
| deploy | Pi `192.0.2.11`, `./scripts/deploy.sh`: typecheck + the whole suite, then arm64 images rebuilt (web 11:17, server 11:16) and `systemctl restart docker-compose@ai-society-game`; `/api/health` → `{"ok":true,"db":"ok","worlds":1}`; the served bundle contains the new panel (`/assets/index-Dk1Y-xdY.js`) |
| live witness (the one thing the boundary cannot prove) | after the redeploy the deployed world answered its own curator question: `policy.curation.by` = `cloudflare/@cf/mistralai/mistral-small-3.1-24b-instruct`, 7 picks, `because: "to learn from a variety of energy, fatigue and injury levels"`; the chronicle wrote it (`events` kind `curate`, tick 60 562.85, `picked: 7`, `pool: 256`); and the next step **read it once** — `policy.steps` 1 009 → 1 010 with `curation.readAt` = 60 621.85. Before the fix the same world had journalled three `unavailable` answers in three cadences and **zero** `curate` events |

### 2026-11-22, session 89 — the band has a place, and it can leave it

Session 51 measured the band and named the hole: it is born scattered around a
point, nobody holds that point as a group, and every body is leashed to the
*coordinates it was born at* — so a band can neither belong to a place nor move
to another one. What was missing was not a behavior but a **record**: a place the
simulation can hold, close and hand to everybody at once.

**The record.** `packages/world/src/camp.ts` (new) holds a `Camp` — `{ id, x, y,
since, until, strainedSince, sentAt, regardedAt }` — and nothing else. No name, no
kind, no leader, no culture: who is on the ground is read off `body.campId`, and
what the place is called is the world's to invent later, in the Codex. A body
gained `campId` and `founding`; its `homeX/homeY` is now the *place's* ground,
which is how "the band moves together" is implemented for free — rehome every
holder and everybody's leash moves with them, with nobody teleported.

**The mechanism.** Hourly (`CAMP.REGARD_MINUTES`) the ground a place stands on is
read on the same field the bodies forage from:

- `heldGround(world, x, y)` samples the 20-tile disc and reports how much of it
  can still be foraged (`fed`), **how much of it has already been eaten**
  (`picked`), how much of it is walkable, and whether there is water a body can
  *walk* to (`waterPath`, the same flood the bodies use).
- `noteStrain` turns that into the band's own signal: a quarter of the holders
  below 30 % of their reserve is a strain *today*; a ground eaten past
  `SPENT_PICKED` is a strain that is a *season turning*. The two get different
  patience — 12 hours against 3 days — and the clock that starts is
  `camp.strainedSince`, in the state and in the digest, not a scratch variable.
- `nextPlace` walks rings outward from 26 to 100 tiles, sixteen bearings per ring,
  and takes the nearest ground that is dry, walkable, watered, **fresh**
  (`picked ≤ FRESH_PICKED`) and feeds better than the present one by
  `BETTER_MARGIN` — a band walks only as far as it has to and never crosses a
  valley for a rounding error.
- The oldest adult holder with the most left in the tank is sent with a `settle`
  intention (`FOUNDING_LIMIT_MINUTES` = 3 days, exempt from the intention radius
  because the errand is what governs the distance). It walks. On arrival
  (`ARRIVE_TILES`) a `camp` body event takes the place: the old one closes at that
  minute, the new one opens, and every holder is rehomed.

**Three bugs, one family.** Each was a number that looked right and measured the
wrong thing; each is now a test.

1. *The ground was never read.* The hourly look was `if (tick % 60 !== 0)
   return` — and the band's clock advances in hundredths of a minute (0.05 per
   real tick), so the modulo was never even. The place was never regarded, and
   `sentAt` stayed `null` for whole runs. The interval is now `Camp.regardedAt`,
   in the state.
2. *Water was sampled, not walked.* `heldGround` set `water` when a sample on an
   8-tile grid had a bank next door; a river is two tiles wide, so the ground the
   band actually drinks from read **dry** (measured at the spawn: `water=false`
   while bodies drank there). It now asks `waterPath`, so there is one notion of
   "water I can reach" in the world and not two.
3. *"Spent" was the wrong quantity.* It was `fed < 0.72` — the food standing on
   the ground — which declares a band's sustainably grazed ground exhausted and
   would make a thin savanna forever uninhabitable. It is now `picked ≥ 0.55`:
   what the band has *eaten*, which regrows.

A fourth, smaller thing: `campId` put the raw minute in the id, so a place was
called `k-3144:-1642:80.94999999999997`. The minute is rounded: two places on the
same tile in the same minute are the same place.

**What the world says.** `npx tsx scripts/measure-ground.ts` (same seed 1234, same
ground, three runs):

| band | days | places | moves | drift | picked | holders | energy | deaths |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 18 | 20 | 1 | 0 | 0 | 0.35 | 18 | 0.867 | 0 |
| 18 | 200 | 1 | 0 | 0 | 0.27 | 18 | 0.861 | 0 |
| 60 | 60 | **13** | **12** | 24.2 | 0.30 | **55 of 55 alive** | 0.802 | 0 |

The same mechanism answers *stay* and *go*: eighteen people live within what their
ground regrows and never break camp across 200 days and two seasons; sixty people
on the same ground take thirteen grounds in sixty days — one every five days —
and every living holder is on the current one. Nothing was tuned to make either
number come out: the first run was the reason the "spent" quantity had to be the
eating and not the standing crop.

**On screen.** The Codex has a **Places** section (folded at rest like every
other): each ground held or left, with its world date (`since year 3, day 41`,
`until year 3, day 46`), the open one marked *held* and the closed ones *left*,
and a **the ground the band held** button that centres the map on it. The
chronicle reads the three moments — *Set out for another ground* (who, how far,
how many holders), *Took another ground* (how far, how many holders), *Left a
ground* (after how many days) — and the body sheet says a walker is *walking to
another ground*.

**Verification.** 11 tests in `packages/world/test/camp.test.ts` (the record's
lifetime, the ground read as fresh/spent, strain and its patience, the next place
deterministic and never worse than the present one, rehome, the record carrying
no label) and 4 in `apps/server/test/camp.test.ts`, which are the wiring the world
cannot prove alone: a fresh world is born holding one place and every body holds
it; the place survives a save with the same digest; and the whole decision runs on
the shipped runtime — a ground eaten down, the owner sent, the 26 tiles walked,
the place taken, and **every holder rehomed** to the new ground, with the taker's
id in the event. Full suite: **106 files, 1 087 tests, all green** (the only
failure was the state-shape test, which now pins `camps` and the record's key set
so that a place can never quietly become a label). Typecheck green on
`packages/world`, `apps/server`, `apps/web`; `npm run build` green; both images
rebuilt and the unit restarted with the live world reloaded from its snapshot
(`/api/health` 200, `/api/status` digest `8b0c97a2998745ae`).

**Audits, this session.**

- *Cap*: `populationCap` / `MAX_ENTITIES` / `lastEra` — **0**. 188 `MAX_`
  occurrences, all physical or parametric bounds (`MAX_STEP_MINUTES`, temperature
  scales, event radii, physiological maxima) or presentation budgets
  (`MAX_INFLIGHT` 6 chunks, `MAX_ARRIVED` 64 in `apps/web/src/render/stream.ts`);
  none caps the simulated state. 85 `.slice(` are string/array slicing and
  payload cuts, 175 `limit` are API pagination, telemetry and LLM context. The
  places array has no bound: a band can take as many grounds as it lives through.
- *Sandbox*: `objective`, `quest`, `mission`, `victory`, `defeat`, `achievement`,
  `unlock`, `level up`, `campaign`, `chapter` — **0**. `score` (18) is the spawn
  generator's own ranking of candidate sites; `game over` (1) is a comment saying
  a dead band is *not* one; `ending` (3) is prose. No state machine ends the
  world, no element of the UI asks the player for a goal — Places lists grounds
  and offers *centre the map*, and nothing else. Idle: `apps/server/test/sim.test.ts
  › grows on its own when nobody is playing (idle run)` is green, and the 200-day
  measurement is a world run to completion with no player input at all.
- *2D isometric*: no `three`/`babylon` anywhere in the runtime bundle (PixiJS
  7.4.2 sprite batching), the projection fixed in `apps/web/src/render/iso.ts`,
  the only `rotate` in the renderer is the cast of a per-object shadow and the
  sway of a canopy. Nothing in this session touched the camera, the tiles or the
  layers.
- *Scale*: `apps/web/test/iso.test.ts` and `bodysprite.test.ts` measure the
  on-screen height of a body at every `ZOOM_LEVEL` against the floors; green in
  the suite above. This session adds no sprite and changes no scale.
- *Art gate*: **not obtainable this session**, and said rather than skipped. The
  the x86 build host is unreachable (`No route to host`), and on the Pi the
  capture of a scratch world fails twice — the browser is closed under it
  (out of memory) and the mobile pass times out waiting for the first frame,
  which is the limit session 84 already measured (a full-screen world cannot be
  painted beside the containers). The change is a folded text section in the
  Codex plus three chronicle lines: no new art, no new sprite, nothing to judge
  against the style bible. The frames remain part of the next session on the
  reference host.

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

**The report.** The repository's own declared debt, README.md §8, declared 2026-11-18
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
README.md §8, declared 2026-11-17 (session 56) and still open after eighteen sessions:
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

**Deployed without a build host.** The x86 build host was offline all session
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
renderer: a headless Chrome on the x86 build host driving the **production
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
`charPlants` at 14.1 ms p50 (34 calls, 487 ms of ten seconds) — declared in README.md §8,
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
- `FIRE.HEAT_C_PER_MIN` 4 → **0.5** (documented in README.md §4): the burns kill, not an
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
declared in README.md §8 as "a death is felt but not acted on". This is that unit.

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
| Art | no new asset: the badge is an inline SVG at the interface's 1.4 px stroke and the Night-theme tokens, `#b9c0cc` on `rgba(9,17,28,.66)` — the coldest mark on the map and the only one with no accent, because a death is not a need. No screenshot this session, and the reason is in the world rather than in the tooling: a capture could not contain a mourn badge, because the deployed world has nobody mourning — its 18 living bodies were born after its 18 dead ones and hold no bond with them (MEASURE.md). The badge is a 20 px DOM mark asserted by its markup and its dictionary label instead |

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
`npm run build` green; the idle runs above. The the x86 build host was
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
the x86 build host answered, but its checkout carries another task's lineage and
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
1 252 s on the Pi (the x86 build host was offline at 09:04 and still offline at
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
| docs | this README (README.md §1 bullet, README.md §4 rows, CHANGELOG.md this section, §"Next units") and `project_vision.md` (a dated decision) |
| declared limits | the rupture's **line is not previewed on the map** — the form gives its strike, its ends and its belt, and the scarp appears as soon as the ground moves. The eruption (matter that arrives) and the material the ground is made of are still open, in §"Next units" |

**Audit verdicts on what this session touched.** `ground.ts`: *kept and
extended* — the bowl/heap geometry is correct and tested, so the fault is a
delegation beside it and not a rewrite. `fall.ts`, `front.ts`: *kept*, read as
the pattern the new module follows. `player.ts` / `app.ts` / `WorldMenu.tsx` /
`ActPanels.tsx`: *kept and extended* with one act each. Nothing was deleted in
this session and no known-wrong code was preserved.

**Run, deployed and verified on 2026-11-17** (host `armhost`, the deploy host
itself; the the x86 build host was not used this session):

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

**Declared**: the x86 build host answered at 11:11 and was unreachable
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
the x86 build host` → *no route to host*, 2026-11-17 09:04), so baseline, suite,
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
(`ssh` to the x86 build host → *no route to host*, 2026-11-17 06:56), so the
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
  documented in README.md §4 with the ceilings of one *act* (`BRUSH_STROKE_MAX_TILES` 512,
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
(`ssh` to the x86 build host → connection timed out, 2026-11-17 02:3x), so the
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
the x86 build host` → connection timed out, 2026-11-16 22:16), so everything was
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
the table is in `params.ts` and README.md §4: three days walks 180 tiles/body/day, six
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

**Known limits, declared** (superseded in part by session 91, which wired the
chain as the curator and left the world's own outcome-derived label as the batch
when the chain is off, late or refusing — see CHANGELOG.md). At the time of this unit the
batch was curated by "newest", not by the LLM chain, with the model-driven
curriculum still to come. There is one shared record of weights, as the
constitution asks; the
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
unbounded (MEASURE.md, session 17). A copy still carries `props: {}`, which is *loss*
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

Session 46 closed with one sentence in README.md §8: *"a cloud's shadow does not obey the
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
- The whole suite on the Raspberry Pi: see MEASURE.md (the number is in the audits).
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
and that it costs ~2.4 fps of ~15 on a software rasteriser (declared in README.md §8).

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
README.md §8. What is proven is narrower and exact: **the step the field offers on moved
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
README.md §8 already declares for the regional chronicle.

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
on this host (the x86 build host was **offline** and is declared in MEASURE.md).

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
found the next defect, which is declared in README.md §8: **the band does not survive 20 000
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
scripted run on the x86 host (README.md §8), and is not claimed here.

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
- `readme README.md §8`'s "a stone's shadow is drawn under the ground of the tile in front"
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
| the whole suite | `npm test` on the x86 build host (16 cores) | **31 files, 322 tests passed** (was 310; +11 in `lexicon.test.ts`, +1 in `apps/server/test/transmission.test.ts`), `npm run typecheck` clean, `npm run build` exit 0 |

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
remote host; see MEASURE.md.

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
files** (see MEASURE.md for the run of this session).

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
  Verdict written into `docs/art/style-bible.md` MEASURE.md so no later session ships a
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
  above against `docs/art/style-bible.md` MEASURE.md, which now names the face and its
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
  reading** — see README.md §8, it is the terracing itself, not the palette.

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

Measured on the x86 build host (Chrome + ANGLE/Vulkan on the **AMD Radeon RX 7800 XT**,
1600×1000): frame p50 **16.7 ms**, p90 17.4, p99 18.8, max 26.8 (**60 fps
locked**); `render` 3.2 ms; the world tick handler 0.05 ms; a 200-tile pan p50
16.6 / p90 19.2 / **max 26 ms** (it was 346 ms). On the RPi5 the same page runs in
headless Chromium, which has no GPU there — SwiftShader — so the Pi's *renderer*
numbers are not a reference and the render process dies under load; the Pi is
verified by build, tests and the deployed instance, and its real-browser frame
rate is declared debt (README.md §8).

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
world. Full suite: see MEASURE.md.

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
the x86 build host in an isolated worktree pinned to this commit: **78 files /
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

### Session 90 — the map and the bodies stand on the same ground; the scar reads as a scar (2026-11-22)

- **Why this unit.** The user's report: *"zooming out from the map, npc position
  is not correct compared to zooming in, same for the 'burnt territory'
  something looks strange"*. Two defects behind one report, both visual, both
  measurable.
- **The body beside its own tile.** The overview band (zoom ≤ 0.25) is one cached
  image per 32×32 chunk, while bodies, trees and everything else stay per-tile
  sprites drawn with the play-band projection. The chunk image was placed with
  `sprite.scale.set(map.texel * 1.006)` — a 0.6 % stretch about the image's
  corner. On a 1 024 px-wide chunk that moves the painted ground up to ~3 px
  away from the tile the sprite stands on, growing toward the far corner: the
  body was over one patch of grass, its ground painted under the next. The
  scale is now exactly `map.texel`, and the invariant is now a test: the image's
  rectangle **is** the projected footprint of its own tiles (same `iso()` the
  sprites use), with and without relief — `farmap.test.ts`, "draws every tile of
  the chunk at its own terrace". A rectangle that is even a pixel wider, taller
  or shifted now fails.
- **The pick was half a tile south.** `screenToTile` undid the projection
  without the `TILE_CENTRE_Y` offset that the drawing applies, so every point
  turned into `{x + ½, y + ½}` — rounding to the tile one row south. A
  right-click opened the menu of the neighbour, a long press followed the wrong
  body, and "centre on the middle of the screen" centred the tile below the
  crosshair. `screenToTileCentre` is now the one inverse the picks, the camera
  centre and `liftTile` use (`iso.ts`), and the false comment in `iso.ts` that
  claimed the *painter* was half a tile off — it never was; the painter and the
  play band already agreed to the pixel — is gone.
- **The scar, at both bands.** The scar was a single rule in `scar.ts`
  (`charGround`), but the two bands did not obey the same rule: the per-tile
  walls (terrace faces, river banks) were never charred, so every step through a
  burnt meadow left a bright green stripe — "green confetti" in a black patch;
  and the ash carpet was one flat tone ending on the front's own line, which at
  1× read as a **puddle** rather than as burned ground. Now: `faceTint` chars a
  riser with the same rule as the ground under it (`charGroundIn` walks
  `ChunkView.faces`), the palette is warm charcoal-grey instead of near-black
  (`0x6b6257 … 0x443e36`), the carpet is thinner (`ASH_ALPHA` 0.94 → 0.8),
  thins across the rim (`ashCover` between `rimFrom` and `grainFrom`) and
  shrinks its decal spread at the rim, which removed the dark "teeth" the grains
  were printing outside every rim tile; grains now take a *lighter* ash step
  instead of a soot one. `charFor` clamps the per-tile dice inward so a tile
  outside the front cannot burn (that clamp was the source of the spikes along
  the edge).
- **The dotted lattice on the overview map.** Every tile of a contour step was
  painted as a small feathered blob, and at 0.25× those blobs read as a **dotted
  line** quilting the map, one per tile. A face is a surface, not a fog: its top
  and bottom are hard edges. The riser is now filled hard inside its band. An
  intermediate "skip one-level steps" attempt left a 20 px hole at terraces and
  failed the four-chunk-corner test (`right > 1`), so every step is still painted
  — the feather, not the step, was the artefact.
- **Verification.** `npm run typecheck` clean; `npx vitest run --root apps/web`
  **309 tests**; `npm test` **1 095 tests, 106 files**; `npm run build` green.
  Frames: `docs/verification/s90-scar-1x.png` and `s90-scar-0.25x.png` (the
  same scar at 1× and 25 %: colours agree within ~10 levels, no dark puddle),
  `s90-map-risers.png` (terraces as continuous soft bands, no dotted contour),
  `s90-mobile-0.75x.png` / `s90-mobile-0.25x.png` (390×844). Captured by the local
  `playwright` MCP through `scripts/capture.mjs --fresh --zooms 1,0.25 --fires …`.
  Host the x86 build host **offline** on 2026-11-22 (ssh timeout): typecheck, tests
  and build run locally, as recorded here.
- **Known limits (unchanged, declared).** The void of unloaded chunks is visible
  when the camera is zoomed below the streaming ring; a faint per-tile lip
  remains on some ground variants at ≥4× (pre-existing, not visible at the
  shipped zooms).

### Session 88 — the ground the fire took is the ground that is drawn (2026-11-22)

- **Why this unit.** The debt declared by s86 and left open since: *the burn scar
  is drawn as hard-edged dark quads at 2×*. It was paint, not a simulation
  defect, and the frames of s86/s88 show both halves of the failure. First a
  diamond per tile whose alpha came from the tile's own dice: at 2× a quilt of
  quads. Then a seamless slab with a field-driven alpha: no lattice, but a slab
  of one flat colour over a meadow reads as **the shadow of a cloud**, not as
  ground that burnt. The lesson this world keeps teaching, again: a tile is the
  simulation's unit, never the picture's. The third attempt is the one in the
  tree, and it is the one the frames support.
- **What the scar is now.** A **carpet of ash decals** (`apps/web/src/render/scar.ts`):
  one baked, mottled, *holed* ash texture (`drawAsh` in `textures.ts`, in the
  LINEAR `soft` atlas) scattered at sub-tile positions, wider than a tile so
  neighbours overlap and no tile edge is in the picture. Three properties do the
  work and each is a test: the **tint is a field** of the ground (`ashDepth`, two
  octaves of value noise over the coordinates — a lobe of deeper ash is a patch of
  ground, not a tile), the **rim ends in grains** (`q` from `grainFrom` to 1
  carries small decals, thinning and shrinking towards the front, because a fire
  does not stop on a grid), and the tile's own dice is read **only for where a
  decal falls**, never for its colour.
- **What was still wrong in the first decal version, and what fixed it.** With
  the ash in place the frames showed a **green lawn with bright tufts** under it:
  the decals are holed on purpose, so the tile beneath them is part of the
  picture, and it was unburnt. Half the scar was missing. Now the fire changes
  the **ground** as well as what lies on it: `SCAR.charDark`/`groundChar` darken
  the tile's own tint (the ground of this world is one biome texture tinted by one
  grey, so darkening the tint darkens grass, speckles and flowers at once) and
  `groundTint` warms it, because charred earth is warm and ash is not the green it
  covers. `charGroundIn` hands the multiplier to the lighting pass, which already
  multiplies by the sun.
- **The tile grid, caught on the mobile frame.** A per-tile tint draws the end of
  the scar as a staircase of diamonds — visible exactly where the eye looks
  (`s88-scar-after-mobile-390.png`, first capture of the day, lower edge of the
  burn). The ground now starts fading **before** the ash does (`SCAR.rimFrom`
  0.7 < `grainFrom` 0.86) and the front's own coordinate is nudged by the tile's
  dice, so the edge is a ragged gradient over two or three tiles and no two
  neighbours step together. A test pins `rimFrom < grainFrom` and the width of the
  band, because this is the third time this layer has drawn a lattice.
- **The lighting lag.** The ground tint is written by `applyShadowLighting`, which
  runs every twelve seconds of wall clock: a scar painted now lay on an unburnt
  lawn for up to twelve seconds. A chunk whose ground changed is re-lit at once
  and only that chunk (`applyViewLighting` at the end of `paintScarChunk`).
- **Files.** `apps/web/src/render/scar.ts` (new planner: `SCAR`, `ashDepth`,
  `groundChar`, `groundTint`, `scarDecals`), `apps/web/src/render/textures.ts`
  (`ASH_FRAME`, `drawAsh`, `soft.add('ash', …)`), `apps/web/src/render/world.ts`
  (`paintScarChunk` paints sprites, `charGroundIn`, `keptFor`, `GroundItem`
  carries `x, y, seed, kept`, `applyTerrainLighting` multiplies by `kept`),
  `apps/web/test/scar.test.ts` (17 tests), `scripts/capture.mjs` (`--fires` gains
  an `out` minute, so the *scar* can be photographed with the flames gone).
- **Verification.** `npm run typecheck` green on all six projects; `npx vitest
  run` **104 files / 1 072 tests, 0 failures** (18 min, local); `npm run build`
  green; deploy through `./scripts/deploy.sh` (build + `systemctl restart
  docker-compose@ai-society-game`), `/api/health` and `/api/status` `ok`. The
  frames of the art gate: `docs/verification/s88-scar-after-2x-1600.png`,
  `s88-scar-after-1x-1600.png`, `s88-scar-after-mobile-390.png` (default and
  follow zoom, desktop and 390×844), all with the flames out and the scar alone.
- **The x86 host was offline all session** (`ssh: connect to the x86 build host
  port 22: No route to host`, retried before and after the work), so the baseline,
  the suite and the build ran **locally on the RPi5** and are declared as such
  (MEASURE.md). The screenshots come from the local gateway `playwright` path
  (`scripts/capture.mjs` + system Chromium), not from `playwright-mcp-remote`.
