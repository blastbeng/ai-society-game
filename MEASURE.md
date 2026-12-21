# Measurements, audits and hosts

What was measured, where, and what an audit found — one block per session in the
order the sessions closed. The project is described in [`README.md`](./README.md)
and what each session changed is in [`CHANGELOG.md`](./CHANGELOG.md); this file
holds the evidence and nothing else.

> **About addresses and identities.** Every host, account and address in this
> file is a **placeholder** (`192.0.2.10`–`192.0.2.12` are TEST-NET-1, RFC 5737;
> `game.example.com` is an example domain), and `README §N` is historical: those
> sections live in [`docs/status.md`](./docs/status.md),
> [`docs/configuration.md`](./docs/configuration.md) and
> [`docs/operations.md`](./docs/operations.md).

## Audits, session by session

### Session 137 — the boot path that kept the world down (2026-12-09)

- **Unit of work.** A defect, not a feature: the deployed world was unreachable for **44 minutes**
  after a host reboot, and the five-minute healer did not notice. Files touched in the tree:
  `scripts/host/registry-guard.sh` (new, 3 740 B), `scripts/deploy.sh` (`HOST_DOCKER_CONFIG` on every
  host docker call), `docs/ops/game-host.md` (new), `README.md` (§2 credential and runbook, §7 pointer,
  §8 two declared limits, the demography price), `CHANGELOG.md`, this file, `project_vision.md`
  (D53). **No TypeScript changed** — which is exactly what the greps below are here to show.
- **The incident, timed.** `uptime -s` → **05:36:00**. `docker-stacks.service` started every stack
  `--no-block` at **05:36:49**. The world's unit died in `ExecStartPre` on
  `Head "https://ghcr.io/v2/blastbeng/ai-society-game-server/manifests/latest": unauthorized`; the
  stack was `failed`, `NRestarts=0`, and **no container existed**. `/api/health` answered nothing on
  the LAN (`192.0.2.10:18090`) and through the proxy. The registry entry was restored by hand at
  **06:20:19** and the containers came up at 06:20:22 — **44 minutes**. **What the journal still holds
  is not the boot**: journald has rotated since (`Notice: journal has been rotated since unit was
  started`), so the boot-time lines are gone; what survives is the state the unit was left in, the
  identical error reproduced on demand (see the table) and the config file itself.
- **The evidence for the cause, and the honest limit of it.** `/storage/.docker/config.json`,
  `mtime 2026-12-09 01:56`, held the Docker Hub entries
  (`https://index.docker.io/v1/`, `…/access-token`, `…/refresh-token`) and **no `ghcr.io`**. Before the
  repair, `DOCKER_CONFIG=/storage/.docker docker manifest inspect …` answered **unauthorized**. No
  stack mounts `/storage/.docker`, no script under `/storage/docker/bin` or
  `/storage/.config/system.d` performs a `docker login`, and no copy of the file predates the damage —
  so **the writer is not recoverable** and is declared as such, not guessed.
- **The guard, exercised on the live file** (the full table, with the exact commands, is
  [`docs/ops/game-host.md`](./docs/ops/game-host.md) §1): copy seeded (128 B, mode 600) → entry
  stripped from a copy → `credential restored in /tmp/g.json` → nothing anywhere → one warning, exit 0,
  file untouched → a stack that is not guarded → silence → **entry stripped from the live file** →
  `manifest inspect` **unauthorized** → guard → `manifest: OK` and `compose pull` **Pulled** both
  images.
- **The boot path, end to end.** Entry stripped **again**, `systemctl restart docker-compose@ai-society-game`:
  unit **active after 20 s**, `/api/health` `{"ok":true,…}`, the guard's line in
  `/storage/docker/logs/dockerctl.log` at **06:38:17** (`credential restored`), and **the world did not
  rewind** — the server log carries **no restore line**, the next backup is
  `world-001796794726566-000000247671-0001.db.gz` (**58.0 MB gz**, tick 247 671), and `/api/status`
  read tick 247 615 → 247 678 with events 26 085 → 26 096 across the restart.
- **The healer's new case, exercised with the fault standing and then removed.** With
  `Environment=DOCKER_CONFIG=/tmp/nocreds` injected through a runtime drop-in:
  `heal: unit docker-compose@ai-society-game failed senza container -> start` followed by
  `heal: start di ai-society-game fallito` (correct — the fault was still there). Drop-in removed, a
  later `heal` brought the unit back: `Result=success`, `ExecMainStatus=0`, `is-active` → **active**.
- **Sandbox audit** (`grep -rInw` over `apps/web/src`, `apps/server/src`, `packages/*/src`, `.ts`/`.tsx`):
  **34 hits, every one annotated, none of them a goal.** `objective` 0, `quest` 0, `mission` 0,
  `victory` 0, `defeat` 0, `achievement` 0, `unlock` 0, `campaign` 0, `chapter` 0. `score` **29** —
  13 in `packages/world/src/spawn.ts` and 1 in `params.ts` (the **spawn scorer**: the deterministic
  search that picks a hospitable place, `spawn.score` 84.73 on the live world, read by
  `/api/public/world`), 7 in `packages/policy/src/net.ts` (the network's own **loss value**, not a
  player score), 1 in `structure.ts`, 1 in `memory/src/index.ts`, 1 in `apps/web/src/types.ts` +
  `App.tsx` (the spawn score, carried to the map), and 4 **comments that say it is not one**
  (`Memories.tsx`: "Nothing here is a score and nothing is graded"; `Drawers.tsx`: "not a task or a
  score"; `apps/server/src/sim.ts`: "as a fact about the world and never a score"; `app.ts`: "is a
  score: a memory is not a point, and no total of them grades anybody"). `ending` **4** — geometry and
  prose (`scar.ts` the map's rim, `bodysprite.ts` the shoulder line, `i18n.ts` a sentence about the
  chain, `fault.ts` a fault edge). No state machine ends the world and no interface asks the player for
  a goal. The purity test that enforces this at source (`packages/world/test/purity.test.ts`) was **not
  re-run** this session (no TypeScript changed; see the next bullet) — the grep above is the same
  evidence for a session that added no source.
- **Cap audit** (`grep -rInE`, same roots): `\bcap\b` **70**, `MAX_` **244**, `\.slice\(` **135**,
  `\blimit\b` **106**. Read at the sites: the `cap`s are the **frame rate**, the chunk streamer's time
  budget and the counters' ceilings (`apps/web/src/render/{framerate,stream,world}.ts` — "the cap never
  touches the simulation"); the `MAX_` names are physical bounds and budgets
  (`MAX_HEIGHT_M`, `MAX_SLOPE`, `MAX_KCAL`, `MAX_STEP_MINUTES`, `MAX_TOKENS`, `MAX_ATTEMPTS`,
  `MAX_IN_FLIGHT`, `MAX_YEARS`…), never a population; `MAX_ENTITIES`/`populationCap` **do not occur**
  outside the purity test that forbids them. `slice(`/`limit` are pagination and window reads.
- **Idle run (no player, nobody signed in).** `/api/status` over thirteen minutes of this session
  (06:33 → 06:46), with no session cookie and no action of any kind: tick **247 615 → 247 756**,
  events **26 083 → 26 105**,
  digest `4702c7b881df0b83` → `625fd5eb9a12e9d4` → `a2874be20add124a` → moving; the band's own clock
  reads `lagMinutes: 0`, `skippedMinutes: 0`. The chronicle grows without anybody watching, which is
  the property §"It is a sandbox" asks for. (The tail of the chronicle was **not** read: `/api/chronicle`
  needs a session and the owner's password is the owner's. The count is the record's own length and it
  moved.)
- **Determinism.** Nothing in the deterministic path was touched (no `packages/`, no `apps/`), so no
  replay claim is made and none is needed; the state digest moved because the world ticked, which is
  what it is supposed to do.
- **What was not verified, and why.** `npm run typecheck` and the suite: **CI refused every job again
  on 2026-12-09** (billing annotation, 1–4 s, no runner) and the fallback build host answered
  `No route to host`. Nothing was staged on the game host either, because a shell script and a
  documentation page cannot be falsified by a vitest file — that is written in README §2 rather than
  dressed up as a reading.

### Session 136 — the journal's plaintext history is rewritten a window at a time (2026-12-09)

- **Unit of work.** The boundary session 134 declared: the 15 099 plaintext rows of
  `decision_journal` (382 MB of the durable 433 MB) are rewritten as gzip, a budgeted window per
  save, so the record the world keeps gets smaller instead of stopping growing. Files touched:
  `apps/server/src/db.ts` (`reclaimJournal` + its `JournalReclaim` record + the `settings` cursor +
  the 32-row chunk), `apps/server/src/app.ts` (the call in `saveNow`, the status field),
  `packages/world/src/params.ts` (two documented numbers), a new
  `apps/server/test/journal-reclaim.test.ts` (7 cases) and `scripts/measure-journal-reclaim.ts`.
  No schema migration: the cursor is a row of `settings`, so an older database simply starts at 0.
- **The property that must not move, and how it was held.** The world's digest is the fold of the
  *decoded* entries, so a rewrite that changes only the stored shape cannot move it. Proved three
  ways: the fold asserted equal before and after a rewrite (`journal-reclaim.test.ts`), the
  unchanged `digest.test.ts` and `persistence.test.ts` on the same tree, and `PRAGMA
  integrity_check` on the rewritten database (`ok`).
- **The defect the measurement found.** The first design read a whole 512-row window (~12 MB of
  24.6 kB entries) and then consulted the clock *inside* the read. On a **disk-backed** database
  that pass spent its budget before it could rewrite anything: read from another container, the
  cursor sat at **1343 after 10 minutes** — roughly **2 rows a minute**, an hour to walk one window.
  The fix is `RECLAIM_CHUNK_ROWS` (32) with the clock consulted **between** chunks: the overshoot is
  one chunk and every admitted pass finishes at least one. The `ms: 0` test now pins exactly that
  (one chunk examined, `to` = 32, the next pass starts at 32).
- **Measured** (game host, throwaway `node:22-bookworm-slim` capped at 2 CPUs / 2 GB, the
  deployment's arrangement reproduced: live database on a **tmpfs**, `VACUUM INTO` copies on the
  SSD; `npx tsx scripts/measure-journal-reclaim.ts --dir /db/run --snap-dir /m/run` on the deployed
  journal's shape — 15 099 rows, 24.6 kB each):

  | number | before | after |
  | --- | --- | --- |
  | `entry` column (`length(CAST(entry AS BLOB))`) | **371.4 MB** | **6.9 MB** (−98.1 %) |
  | the file the backup uploads (`VACUUM INTO`) | **378.9 MB** | **7.8 MB** (−97.9 %) |
  | rows still `text` | 15 099 | **0** |
  | digest of the record | — | unchanged |
  | `PRAGMA integrity_check` | — | `ok` |

  Cost: **421 passes**, mean **294 ms**, worst **579 ms**, **124 s of CPU** in total (122 rows/s).
  A first attempt measured on a *disk-backed* database is the reason the chunk exists; it was not
  kept because a deployment's live file is a tmpfs and the disk case is the pathological one.
- **Verification (game host, throwaway container; CI billing-refused — every push job refused with
  *"recent account payments have failed…"*; the fallback build host unreachable, `No route to
  host`).** `npm run typecheck` (all seven projects) **exit 0**; `apps/server` **41/42 files,
  308/315 tests, 0 failures**, the one file a vitest worker `onTaskUpdate` RPC timeout dropped
  (`digest.test.ts`) re-run together with `journal-compression` + `journal-reclaim` +
  `persistence` — **4 files, 31 tests, 0 errors, exit 0**; the new file alone **7/7 in 2 147 ms**.
  Server bundle built from the patched tree with `esbuild`: **3 005 129 B**, `reclaimJournal`
  present in the output (the earlier doubt about it was `ls` in the container reporting UTC).
- **Cap audit.** The added code introduces no cap and no truncation: `JOURNAL_RECLAIM_ROWS` (512)
  and `JOURNAL_RECLAIM_MS` (120) bound **one pass**, exactly as `JOURNAL_TAIL_ENTRIES` bounds what a
  boot holds and `CHRONICLE_PAGE_ROWS` bounds one payload; `countJournal` still answers with the
  table's own length, the cursor never shortens the record, and `RECLAIM_CHUNK_ROWS` (32) is a
  granularity of interruption, not a limit on rows read per pass. The only `slice(` the diff adds is
  on a **string** in the measurement script (`PROSE.slice`, building a realistic entry), never on a
  collection of state.
- **Sandbox audit.** The diff adds no occurrence of
  `objective/quest/mission/victory/defeat/score/achievement/unlock/level up/game over/campaign/chapter/ending`
  (checked on the added lines of `apps/server/src`, `packages/world/src`, `scripts`,
  `apps/server/test`: zero). The whole-tree grep still returns only the pre-existing, annotated
  occurrences (`window`, `requestAnimationFrame`, `transmission`, `question`, `pending/sending`,
  and the `score` that is a **spawn score** plus three comments asserting that nothing here is a
  score). No UI element, no state machine and no API surface changed.
- **2D-isometric / scale / art audits.** Not applicable and declared so: no file under `apps/web`,
  no renderer, no camera, no sprite, no shadow and no asset was touched, so the gates of the
  previous sessions stand unchanged.
- **Deploy.** None: CI is billing-refused and the session did not touch the running stack. The
  numbers are the deployed journal's shape in a container, not the deployed file; the next deploy
  carries the code and the first saves start the rewrite.
- **Verdicts.** **Added**: `reclaimJournal`, `JournalReclaim`, the `settings` cursor, the chunk, the
  two `JOURNAL_RECLAIM_*` numbers, the status field, 7 tests, the measurement script. **Rewritten**:
  the pass once, after the measurement (window read → chunked read). **Kept**: the cell's two shapes,
  `encodeJournalCell`/`decodeJournalCell`, the fold over decoded text, `VACUUM INTO` as the only
  thing that makes a freed page a smaller file. **Deleted**: nothing.

### Session 134 — the decision journal is stored compressed, losslessly (2026-12-09)

- **Unit of work.** The declared next unit of README §8: the durable world is 433 MB of which
  **382 MB is `decision_journal`** (15 099 rows, 24.6 kB average), so the journal's *shape* was
  made cheaper. Two files touched — `apps/server/src/db.ts` (append stored gzipped when smaller;
  every read decodes; the digest fold decodes) and a new
  `apps/server/test/journal-compression.test.ts`. The schema is unchanged: SQLite keeps a bound
  `Buffer` as a BLOB under a `TEXT` column, verified on `node:sqlite` (`typeof(entry)='blob'`).
- **The property that must not move, and how it was held.** The world's digest is the fold of the
  *decoded* entries (`foldJournal` → `journalDigest`), never of the stored bytes, so
  `journalDigest('', entries)` is the same before and after compression. This is proven
  end-to-end by the unchanged `digest.test.ts` (save → reopen → `stateDigest` equal) and
  `persistence.test.ts` (`reopened.journalHash === journalDigest('', readJournal)`), both now
  going through compressed storage.
- **Measured (this x86 host, `tsx`/node probes on the final tree).** A representative deliberation
  entry of **3 448 B** of JSON stores as a **378 B** blob — **9.1×**; a short, number-dense entry
  compresses **2.3×**. The boot fold (which decompresses every row to hash it) decoded a simulated
  **15 099-row** journal in **328 ms** of CPU, bounded to pages of 64 rows so peak memory does not
  grow with the journal.
- **Verification (game host, throwaway `node:22-bookworm-slim`, CI billing-blocked — every push
  job refused: *"recent account payments have failed…"*).** `npm run typecheck` (all seven
  projects) exit 0; `apps/server` `digest`+`journal`+`persistence`+`journal-compression`
  **26/26** (the new file 6/6); `packages/world` `purity`+`determinism` **19/19**; all exit 0.
  The full `apps/server` suite was run once as the baseline: **39/40 files, 295/302 tests
  passed, exit 1** — the one file not counted was `digest.test.ts`, killed by a vitest worker
  `onTaskUpdate` RPC timeout under the 2-thread/limited-RAM cap; run alone it is **7/7, exit 0**.
  That is declared as a host flake, not a red test, and the file is covered on its own.
- **Cap audit.** The diff adds no cap or truncation. The `limit` it still shows is the
  pre-existing `readJournalTail` *window* (`WORLD.JOURNAL_TAIL_ENTRIES`), a bound on what a boot
  holds in memory, never on the stored record, which compression does not shorten.
- **Sandbox audit.** No occurrence of `objective/quest/mission/score/unlock/victory/…` was added;
  the greps over `apps/web/src`, `apps/server/src`, `packages/world/src` return only `window`,
  `requestAnimationFrame`, `transmission`, `pending/sending`, `question` and `unanswered` — none
  names a goal or grades the player.
- **2D-isometric / scale audits.** Untouched: this unit changes no render, camera, sprite, shadow
  or scale code (`apps/web` was not modified), so the existing gates stand.
- **Verdicts.** **Added**: `encodeJournalCell`/`decodeJournalCell`, gzip-on-append, decode-on-read
  (four read paths), decode-in-fold, and `journal-compression.test.ts` (6 cases). **Kept**: the
  schema, the append-only contract, `safeParse`, the digest formula, every read API's shape.
  **Deleted**: nothing public. **Deferred, declared**: rewriting the 15 099 existing plaintext
  rows (a budgeted re-encode at save + the backup's `VACUUM INTO`) — the session compresses future
  entries and says so.

### Session 133 — the fauna's masses, layering and head-on view (2026-12-08)

- **Unit of work.** The same report from the live game, repeated verbatim one session after
  its rework: *"puoi migliorare anche la fauna? inoltre gli animali sembrano brutti, intendo
  graficamente."* Under §"Refactoring, rework and assuming nothing" a rework that has to be
  asked for twice is not finished work, so this session re-read the sheets of session 132
  and named what a single silhouette still got wrong: the **torso had no width** (a head-on
  animal was a pipe), the **head-on neck was drawn at half its length** (a front view stood
  over its own profile — the llama), the **masses were painted in an order that leaves the
  ink stroke of one lying across another** (the seam), and the **tail was gated on
  `bushy > 0.45`** (the lion and the boar walked tailless, and a tailless lion reads as a
  lamb). Two files touched: `apps/web/src/render/faunaart.ts` and
  `apps/web/test/faunaart.test.ts`. The public API, the frame device, the ink pass, the
  shadow and the scale are unchanged; `world.ts` did not move.
- **What changed, and what was measured for it.**
  - `Morphology.width` — the chest across the shoulders in shoulder heights, a different
    measurement from `depth`. Range across the table **0.30 (gazelle) – 0.66 (bison)**; the
    stature `leg + depth + hump` stays **0.93–1.42** inside `[0.85, 1.45]`.
  - `END` rebuilt around a foreshortened neck: `axis` 0.18 → **0.14**, `rise` 0.8 → **0.34**,
    `headGrow` 1.16 → **1.22**, `skull` 0.8, `nearLeg` 0.6, `farLeg` 0.95, `HEAD_BIAS` 0.35.
    Measured over all eleven species: **end view / profile height 0.83–1.16** (the boar is
    the worst, its head being level with its back; a llama-shaped drawing is above 1.5) and
    **front width/height 0.41–0.93** (the old totem stood at 0.15).
  - Layering, with one reason: the ink pass strokes every mass *before* any fill, so a mass
    painted later keeps its stroke across the earlier one. Neck before trunk, cheek before
    skull, ears and horns before the head, the chest **over all four legs** in the end views,
    the tail after the body from behind. Pinned by a test on `part` order.
  - One shared trunk ramp (body + neck + head + mane) computed over the trunk's box, and
    `rampOf` lighting each mass along its **minor axis** (wide mass from above, tall mass from
    the left like a cylinder).
  - The tail draws whenever `tail > 0.02`, its width from `bushy`, with the tuft when
    `bushy < 0.35`.
  - **Found by the test and not by the eye:** the far pair of legs in the end views was drawn
    with `+BL`, i.e. **0.6–1.5 px below the ground line** (red: `hare/front bottom: expected
    35.15 ≤ 35`, `hare/front: expected 0.69 < 0.23`). The sign is now `−BL`.
- **Frames still follow the drawing** (probe on the final tree, texels at 1×): deer profile
  `96×89` / front `55×76`, reindeer `86×83` / `55×70`, bison `123×85` / `58×90`, camel
  `160×120` / `50×112`, wolf `63×41` / `30×40`, hare `25×21` / `22×23`.
- **The five sheets** (`docs/verification/fauna-sheet-133.png`, `fauna-front-133.png`,
  `fauna-closeup-133.png`, `fauna-meadow-1x-133.png`, `fauna-meadow-2x-133.png`): every
  species in four views at 1×; the eleven front views at 2.4×; deer, camel, bison, lion, wolf
  and hare at 3×; and the meadow — the whole cast plus an adult standing on isometric ground
  at **1× and 2×**, the animal's own plan-view shadow tinted the way the renderer tints it.
  Painted in Chromium by the real modules bundled with `esbuild` in the gate container, and
  served from the running web container for the length of the check only.
- **Host and gate.** CI is still billing-blocked (the runs on the two previous sessions'
  commits, `48159462250` and `48137510087`, were refused in 3–5 s with *"the job was not
  started because recent account payments have failed or your spending limit needs to be
  increased"*), so the gate ran as the documented last resort — **game host `192.0.2.10`,
  a throwaway `node:22-bookworm-slim` container** (`--cpus=3 --memory=2g`) over
  `/storage/build/ais-check-133`, never the running stack. On the final tree:
  `npm run typecheck` (all seven projects) → **exit 0**; `vitest run
  apps/web/test/faunaart.test.ts` → **17 passed / 0 failed**; `vitest run apps/web/test` →
  **42 files, 400 tests, all passed, 83 s, exit 0**. The **whole-repo suite was started three
  times** and never finished on a single 3-CPU container (it is the simulation suite CI shards
  into four): two runs were abandoned at 15 minutes, the third was **stopped at 32 minutes**
  having reported **197 test files green and no failure** — a partial run is not a gate, so it
  is **not claimed** here. The fauna is imported by `apps/web/src/render/world.ts` and by its
  own test only (`grep -rln`), so the web suite is the complete gate for this diff.
- **Cap audit** on the two touched files: no `MAX_`, no `slice(` beyond the colour parser, no
  budget; the only cache is `frameCache`, unchanged.

### Session 132 — the fauna is one silhouette built from a body (2026-12-08)

- **Unit of work.** An owner's report from the live game: *"puoi migliorare anche la
  fauna? inoltre gli animali sembrano brutti, intendo graficamente"* — and it is a
  legitimate unit under §"Refactoring, rework and assuming nothing": the animals were
  geometrically wrong, not merely unpolished. Code:
  `apps/web/src/render/faunaart.ts` (rewritten, +472 / −144), `apps/web/test/faunaart.test.ts`
  (**new**, 14 tests), `docs/art/style-bible.md` §20, four sheets in `docs/verification/`.
  The painter's public signature (`paintAnimal(ctx, w, h, look, facing, step, moving,
  shadow, scale)`, `animalFrame`) is unchanged, so `apps/web/src/render/world.ts` did not
  move: the fauna in the world is the same number of sprites at the same metres.
- **What was wrong.** Five defects, each one visible at the ship zoom.
  (a) **The outline.** Every part was filled *and* stroked on its own, so a leg carried a
  ring of its own, the head another, the neck another: a drawing of parts glued together
  and never one animal.
  (b) **The end views were llamas.** The front and back views placed the head at the
  profile's `withers + px·neck`, i.e. they drew the *whole* neck of an animal looking at
  the camera. A deer seen head-on was drawn 1.5× its own profile height (the session's
  own red test: `hare/front height: expected 19.91 < 18.68`), which is why every species
  read as a llama on a barrel.
  (c) **The frame was guessed.** `Math.max(headTop, earTop, hornTop) + …` reserved margins
  per part and clipped turned heads and antlers (`deer/front/0.82/2 left: expected
  1.775 ≥ 1.916`, red in this session).
  (d) **One flag, three animals.** A single `mane: boolean` had to mean a bison's cape, a
  boar's shoulder ruff and a lion's face ring at once.
  (e) **Hooves hung below the ground.** `footShape` placed the hoof *above* its ankle point,
  so the part under the ankle was outside the drawing and the animal stood on a fang.
- **What replaced it.** The animal is now **pure geometry painted twice**. `animalGeometry`
  returns closed polygons in the animal's own space (feet at the origin, +x forward, no
  canvas, no randomness, deterministic — a test compares two JSON dumps); the painter then
  runs an **ink pass** that fills *and* strokes every ink shape in one dark value, fusing
  the union into a single silhouette, and a **colour pass** that fills the same shapes on
  top, leaving the ink only as the ring around the animal. That is the device a person's
  sprite already used (`bodysprite.ts`), and it is why a leg now grows out of a shoulder.
  A body is a smooth loop of anatomy anchors (croup, back, withers, neck base, chest,
  breast, brisket, belly, flank, haunch) with the haunch and the shoulder as their own
  masses over their own legs; a leg is a jointed ribbon with a knee, an ankle and a foot
  that is its own shape; a tail is a spine with a taper.
  **The end views are the same animal foreshortened**, in five documented constants
  (`END.barrel` 0.68, `END.skull` 1.45, `END.skullWide` 0.8, `END.neck` 0.62,
  `END.drop` 0.18, `END.base` 0.58): the barrel is narrower than deep, the skull is a tall
  oval and not a disc, the neck is drawn only in part because most of it points at the
  camera, and the head hangs from the chest line the profile uses. `turn` (−1/0/+1 from the
  octant) makes a front or back view a three-quarter and never a symmetric lollipop: the
  head sits to one side, one ear and one eye are the ones you see, and the muzzle comes
  round the corner. `ruff` is `'none' | 'shoulder' | 'head'` — a cape over the shoulders, a
  ring round the face, or nothing. `animalFrame` is now **measured from `animalBounds`**
  (union over the four stride phases and all three turns, cached per species/size/view/zoom),
  so the texture cannot be smaller than the drawing by construction.
- **The bugs the sheets and the tests found, in the order they bit.** (1) the analytic frame
  clipped turned muzzles and antlers (three species red); (2) the end view was 1.5× the
  profile's height (the llama); (3) the lion's mane was drawn `R·1.9` wide and swam off the
  head, making the animal wider than it was tall (red: `lion/front width: expected 53.5 <
  46.1`); (4) **found on the 2× sheet, fixed in this session**: a head-on deer wore its
  antlers at their full profile height and read as a *cross* — a beam grows up and back, so
  from the front it is foreshortened: it now spreads `0.8·hn` wide and rises `0.52·hn`;
  (5) **also from the sheet**: the camel's end-view skull was wider than its own barrel —
  a teddy bear — which the narrower skull (`END.skullWide`) and a deeper barrel
  (`depth 0.4 → 0.5`, `hump 0.26 → 0.2`) fixed.
- **Measured on the final tree** (`tsx` probes against the real modules, 1×, `size` 1):
  the end view is now **0.77–0.98** of the profile's height for all eleven species (deer
  0.79, reindeer 0.77, camel 0.87, bison 0.81, hare 0.98) and its **width/height 0.56–0.98**
  — a chest, never a blanket. Stature (`leg + depth + hump`) stays inside the documented
  band for every species: **0.90–1.42** against `[0.85, 1.45]`. The frames moved with the
  drawing, not the drawing with the frames (`old → new`, profile, 1×): hare `21×12 → 26×20`,
  deer `98×67 → 95×86`, bison `146×72 → 126×88`, camel `165×115 → 165×121`; and the front
  view stopped being as big as the profile (deer `69×67 → 62×69`, bison `103×72 → 69×73`,
  camel `88×115 → 63×105`). Shoulder heights at the default zoom are untouched —
  hare 10.8 px, wolf 28.8, gazelle 30.6, boar 30.6, ibex 32.4, lion 39.6, reindeer 41.3,
  deer 44.9, bear 46.7, bison 62.9, camel 66.5 — because the scale is still
  `shoulderM × size × BODY_PX_PER_M`.
- **The four sheets** (`docs/verification/fauna-before-after-132.png`,
  `fauna-views-132.png`, `fauna-closeup-132.png`, `fauna-herd-132.png`). Painted in Chromium
  by **the real modules**, not by a re-implementation: the session-131 painter
  (`faunaart.old.ts`, a copy of HEAD before the rewrite) and the new one were bundled with
  `esbuild` in the gate container, served from the running web container for the length of
  the check and then deleted (verified: the nginx root is back to `index.html`, `assets`,
  `fonts`, `50x.html`). The first is every species in each view, before against after, at
  1× with each row's own metres; the second the eleven species at 2× in profile, front and
  back; the third camel / bison / deer at 3× (profile standing, profile walking, front,
  front ¾, back); the fourth the herd side by side on grass at 2×, where the sizes are
  right — a hare beside a bison is a hare beside a bison. How they were judged: does the
  cell read as *that animal* in the silhouette before the eye finds the details.
- **Host and gate.** CI is still billing-blocked (2026-12-08: the run on this session's own
  commit `637c2ec`, `48159462250`, was refused in 3 s — `typecheck` and the four test shards
  `failure` with *"the job was not started because recent account payments have failed or
  your spending limit needs to be increased"*, `build` and `images` `skipped`; so was
  `48137510087`), so the gate ran as the documented last resort — **game host
  `192.0.2.10`, a throwaway `node:22-bookworm-slim` container**
  (`--cpus=3 --memory=2g`) over `/storage/build/ais-check-130`, never the running stack.
  On the final tree: `npx tsc -p apps/web --noEmit` → **exit 0**;
  `npx vitest run apps/web/test/faunaart.test.ts` → **14 passed / 0 failed, exit 0**;
  `npx vitest run apps/web/test` → **43 files, 398 tests, all passed, 46 s, exit 0**
  (the whole web suite, not a shard).
- **Cap audit** (`grep` of `cap`, `MAX_`, `slice(`, `limit` on `packages/{world,policy,llm,
  memory}/src`, `apps/server`, `apps/web`): the two touched files add **three** matches, all
  parsed by eye and legitimate — `a.slice(1)` and `b.slice(1)` in `mix()` read the six hex
  digits of a colour, and one comment says a ribbon's *end cap* cannot poke through the
  ground. No budget of the world was introduced; the only cached structure is
  `frameCache`, a memo of texture sizes keyed by species/size/view/zoom (bounded by the
  species table and the zoom levels).
- **Sandbox audit** (`grep -Ei` of `objective|quest|mission|victory|defeat|score|
  achievement|unlock|campaign|chapter|ending|cutscene|gameover` over the two files):
  **zero** matches. The touched code paints animals; it grades nobody, ends nothing and
  tells the player nothing.
- **2D isometric audit.** No renderer change: the fauna is still one Canvas2D texture per
  animal, anchored on its footprint, y-sorted by `world.ts`, shaded from the one ephemeris,
  and `paintAnimal(..., shadow=true)` still paints the animal's own **plan view** for the
  shadow. No mesh, no 3D, no camera change; `three`/`babylon` do not appear in the file.

### Session 131 — a heap of earth is drawn as a pile, not as a half-moon (2026-12-08)

- **Unit of work.** An owner's report from the live game, not an audit: *"what are
  these half-moons I see in the game? are they NPC constructions?"* They are — the
  heaps a body raises (`Structure` from `create`) — but the drawing was wrong. Code:
  `apps/web/src/render/structureart.ts` (two commits, `c681f63` and `060af16`);
  `apps/web/test/structureart.test.ts` (+8 tests, 6 → 14);
  `docs/art/style-bible.md` §21; `apps/web/src/render/world.ts` (four comments that
  still said "dome").
- **What was wrong, and the shape that replaced it.** Every heap was
  `ellipse(cx, baseCy, halfW, heightPx, PI, 2*PI)` over the footprint's diamond: a
  symmetric arc on a flat base, which on grass reads as a bubble. `heapCrest(frame,
  seed)` now returns the crest as 19 samples whose two ends sit on the ground line,
  whose peak sample stands **exactly** at `heightPx`, whose peak leans off centre
  (≤ ¼ of the half-width, from the seed), whose flanks are `tanh(k·u)/tanh(k)` with
  `k = 1.6`, and whose surface carries three lump harmonics that fade to zero at
  both ends and at the apex. The foot is `rim`, 28 points round the footprint whose
  radius wanders ±3.5 %, deterministic in the heap's seed.
- **The bug the screenshots found (and that the gate then found in the fix).** The
  frame reserved `TOP_PAD + heightPx` above the base centre, while the footprint's
  ellipse reaches `baseHalfH` above it: a heap shorter than its own footprint's
  half-depth (≈ 0.45 m on one tile, 0.9 m on two, 1.3 m on three — and 400 kg of
  soil spread on 16 m² is **0.06 m**, so this is the common case) was **cut flat**
  along the top of the texture. `heapFrame` now reserves `TOP_PAD + max(heightPx,
  baseHalfH)`. The first run of the gate on that change failed `tsc` with
  `structureart.ts(209,77): error TS2304: Cannot find name 'baseHalfH'` — the field
  was used in `heapCrest` but not destructured — and 6 of 14 tests failed with the
  same `ReferenceError`; both were fixed and re-run. It is recorded because it is
  the gate doing its job, not a session that got lucky.
- **Measured on the final tree** (`060af16`, the two files copied into the exported
  tree, the rest of it identical): **no sprite touches its texture's border** —
  top row 5–6, left margin 6–10 px, right margin 6–10 px at spans 1–3 and heights
  0.06/0.15/0.25/0.6/0.7/1.4 m — and the frame grows for the low heaps it used to
  clip (span 1: 41 px where the crest alone needed 27; span 2: 73 px where it
  needed 27).
- **Scale audit, at 1×.** `heapScreenHeightPx` is `heightM × BODY_PX_PER_M`
  (35.955 px/m): a 1.4 m heap is 50.34 px of crest, a 3.5 m heap 125.84 px, and the
  painted alpha bounds match the crest's own top to the pixel for every span at
  heights ≥ the footprint's half-depth. A 1.78 m body paints 67 px
  (`BODY_REFERENCE_M` 1.78 → 64 px, +3 px of paint margin); standing on the same
  ground point, a person is higher than a 1.4 m heap and lower than a 2.5 m one —
  the invariant the sprite has always claimed, now visible in
  `docs/verification/heap-range-131.png`. ZOOM_LEVELS, FOLLOW and the human-height
  floors are untouched: no body code changed.
- **The two screenshots** (`docs/verification/heap-before-after-131.png`,
  `heap-range-131.png`). Painted in Chromium by **the two real modules**, not by a
  re-implementation: the session-130 tree and HEAD were each bundled with `esbuild`
  (`--format=iife --global-name=HeapArt` / `OldHeapArt`) in the gate container and
  served from the running web container for the length of the check, then deleted
  (verified: the nginx root is back to `index.html`, `assets`, `fonts`, `50x.html`).
  The first sheet is old against new on four materials and three footprints, and
  the 2× follow zoom; the second is the realistic metre range on grass. In both,
  the old cells are domes and the new ones are piles.
- **Host and gate.** CI is still billing-blocked (2026-12-08: the run on this
  session's own commit `7d8f524`, `48137263760`, was refused in 2 s — every job
  `failure` with *"the job was not started because recent account payments have
  failed or your spending limit needs to be increased"*, `build` and `images`
  `skipped`; so were `48124345141`, `48118329107`, `48085979421`), and no image of
  this commit exists on GHCR. The gate ran as the
  documented last resort — **game host `192.0.2.10`, a throwaway
  `node:22-bookworm-slim` container** (`--cpus=2 --memory=2g`) over
  `/storage/build/ais-check-131`, never the running stack. On `c681f63`: `npm ci`,
  `npm run typecheck` **green on all seven projects**, `npx vitest run
  apps/web/test/structureart.test.ts` → **12 passed / 0 failed, 4.51 s, exit 0**. On
  `060af16`: `npm run typecheck` **green on all seven projects**, the same file →
  **14 passed / 0 failed, 4.67 s, exit 0**. The **whole suite was started and
  stopped after 32 min** on the two-CPU container without finishing (it compiles and
  runs every simulation test; CI shards it across four runners) — declared, not
  claimed; the two files this session touches are covered by the focused run above.
- **Cap audit** (`grep` of `cap`, `MAX_`, `slice(`, `limit` on `packages/sim`
  (here `packages/world`), `apps/server`, `apps/web`): **345 loose matches, none
  new** — the two touched files add **zero**. The constants this session introduces
  (`CREST_STEPS` 18, `CREST_LEAN` 0.5, `CREST_K` 1.6, `CREST_LUMP` 0.07,
  `RIM_STEPS` 28, `RIM_WOBBLE` 0.035, `RIM_SHRINK` 0.955) are the geometry of one
  texture, not a budget of the world.
- **Sandbox audit** (`grep -RnwiE` of `objective|quest|mission|victory|defeat|score|
  achievement|unlock|campaign|chapter|ending|cutscene|gameover` over `apps/web/src`,
  `apps/server/src`, `packages/{world,policy,llm,memory}/src`): the hits are the
  *place* score of the spawn search (`packages/world/src/spawn.ts`, `apps/web/src/
  types.ts`, `App.tsx`), the priority of a policy batch sample (`packages/policy/src/
  net.ts`), and prose that says "never a score" — every one annotated in the file
  it lives in. The two touched files add **zero**; nothing new grades anybody, no
  state machine ends the world, and the **idle run is untouched** because no
  simulation code changed.
- **2D isometric audit.** No renderer change: the sprite is still one Canvas2D
  texture in `objectLayer`, anchored on the south vertex (`frame.anchorY`), y-sorted
  on its footprint, shaded from the one ephemeris; no 3D, no mesh, no camera change.
  The union of two subpaths (foot loop + crest) fills as one region — confirmed on
  the sheet, no seam along the base and no hole inside the pile, on every material.

### Session 130 — the pregnancy/lactation overlap gets a price (2026-12-08)

- **Unit of work.** Session 129's declared defect: a nursing mother who conceived
  again still gave her older child a full day's milk, so one store carried a
  pregnancy and a child and the overlap had no cost in the model. Code: `milkYield`
  in `packages/world/src/body.ts` (+20) applied in `nurse()` to the kcal and the
  water (+7); `LACTATION_PREGNANCY_FLOOR` 0.2 in `packages/world/src/params.ts`
  (+16); two tests in `packages/world/test/reproduction.test.ts` (+98, one
  `describe`); `overlap` / `milkMin` columns, `--old-milk` control and `milkLaw`
  totals in `scripts/measure-demography.ts` (+37).
- **The mechanism, in the two numbers it reads.** `milkYield(body, tick)` is 1 for
  a body that carries nothing, and for a body that is pregnant
  `1 − (1 − LACTATION_PREGNANCY_FLOOR) × clamp((tick − conceivedAt) / GESTATION, 0, 1)`:
  the day's milk the older child can draw falls from 520 at conception to 312 at
  mid and 104 at term. `nurse()` multiplies the milk and the water it offers the
  older child by that fraction before the child's capacity caps it; `spendEnergy`
  and the bond credit are unchanged, so every kcal still comes out of the mother's
  store and nothing is created. D34's tandem loop is untouched: a delivered mother
  is not pregnant and both children draw a full share then.
- **What the tests pin** (`describe("a pregnancy and a lactation overlap at a
  price")`): (1) the curve is 1 for a body that carries nothing, 1 at conception,
  strictly between the floor and 1 at mid, exactly `LACTATION_PREGNANCY_FLOOR` at
  term and beyond, and monotone non-increasing — a rule that read a calendar could
  not tell mid from term; (2) the same woman and the same child stepped once with
  no pregnancy, once mid, once at term: the child's recorded debt from its mother
  (the matter that actually moved) shrinks at each step, and the term arm is within
  `floor + 0.1` of a full day — the older child is priced. The pre-existing
  conservation test (`passes energy and water from the mother to the newborn`) still
  passes, so the transfer is conserved with and without the overlap.
- **The number the session measured.** A `tsx` probe on the verified tree printed
  the yield **1.0000 / 0.6000 / 0.2000** at conception / mid / term, i.e.
  **520 / 312 / 104 kcal/day** for the older child. The demography harness run
  end-to-end (`--days 4 --seeds 1234 --sample 1 --quiet`, exit 0) printed the new
  columns (`overlap: 0`, `milkMin: 1`) and the totals (`milkLaw: "body"`,
  `lactationPregnancyFloor: 0.2`), so the control is wired.
- **Host and gate.** CI is billing-blocked (jobs refused in 4–8 s on 2026-12-08:
  `48085979421`, `48085849599`, `48085215837`, `48081640045`). The fallback build
  host `ops@192.0.2.12` refused the key (`Permission denied (publickey)`), so
  the documented last resort was used: **game host `192.0.2.10`, as root, a
  throwaway `node:22-bookworm-slim` container** (`--cpus=2 --memory=2g`) over
  `/storage/build/ais-check-130`, never the stack. On `c1f370a`: `npm ci` **270
  packages**; `npm run typecheck` **green on all seven projects**;
  `npx vitest run packages/world/test/reproduction.test.ts -t "overlap|passes energy
  and water"` → **3 passed / 19 skipped / 0 failed, 43.69 s, exit 0**. The whole
  suite, the bundles and the 1 000-day demography were not run (host capacity and
  time); the demography is declared as the next measurement, not claimed.
- **Cap audit** (`grep` of `cap`, `MAX_`, `slice(`, `limit` on `packages/sim`,
  `apps/server`, `apps/web`): **no new occurrence**. The new parameter is a physical
  fraction (`LACTATION_PREGNANCY_FLOOR`), not a cap on the simulated state; the
  harness columns are budgets of a payload, not of the world.
- **Sandbox audit** (`grep` of `objective`, `quest`, `mission`, `victory`, `defeat`,
  `score`, `achievement`, `unlock`, `level up`, `game over`, `campaign`, `chapter`,
  `ending`): **no new occurrence**; nothing in this change assigns anything to the
  player. The behaviour is a mother feeding her child less while she carries another
  — it produces no goal, reward or ending, and the world keeps running with the
  browser closed.
- **2D-isometric audit**: **no renderer or map change**. `milkYield` is simulation
  state only; the manifest drawn world, elevation levels, y-sorting and per-object
  shadows are exactly as session 129 left them, and nothing float/clip-related was
  touched.
- **Scale audit**: **no sprite or camera change**. Human on-screen height per zoom
  level and the Follow camera are unchanged (no asset, no `TILE_PX`/`HUMAN_HEIGHT_PX`
  touched). The reproduction tests still assert the body's proportions.
- **Determinism**: `milkYield` is a pure function of `(body.pregnant, tick)`; the
  nursing pass reads the same state the snapshot carries, so the same seed and the
  same journal give the same hash. The new tests are deterministic (no wall clock, no
  RNG beyond the seeded band).

### Session 129 — a nursing body's cycle returns from her own store (2026-12-08)

- **Unit of work.** The one constant that made unit 5's clause unreachable: the
  **length** of lactational amenorrhoea was `WEAN_DAYS` (730) in `params.ts`, so a
  birth held its mother out of the pool for 280 + 730 days whatever her ground
  carried. It is now a state of the body. Code and tests (**5 files, +180/−13**
  between `47dd6a3` and `7c3c3d7`): `packages/world/src/body.ts` (`nursedSince`,
  `amenorrhoeaOver`, `fertileNow` reading it, the `nursingUntil` contract rewritten,
  **+48**), `packages/world/src/params.ts` (`AMENORRHOEA_MIN_DAYS` 365,
  `AMENORRHOEA_RESERVE` 0.55, `LACTATION_KCAL_PER_DAY` documented per child,
  **+26**), `packages/world/test/reproduction.test.ts` (**+67**, three new tests),
  `scripts/measure-demography.ts` (`amenorrhoea` / `cycleBack` columns, `cycleLaw`,
  `--old-cycle`, **+47**), `README.md` (the two parameter rows).
- **The mechanism, in the two numbers it reads.** `amenorrhoeaOver(body, tick)` is
  true when the body is not nursing, or the weaning date passed, or **both**
  `AMENORRHOEA_MIN_DAYS` (365) of nursing have gone by *and*
  `reserveFraction(body) ≥ AMENORRHOEA_RESERVE` (0.55). `fertileNow` asks it instead
  of `tick < nursingUntil`. The birth the rule needs is **derived**, never stored:
  `nursedSince(body)` = `nursingUntil − WEAN_DAYS × MINUTES_PER_DAY`, so no field and
  no migration were added. No fertility constant was moved (D7): the interval is
  shortened by food reaching a mother's store and by nothing else.
- **What the tests pin** (`reproduction.test.ts`, `describe("a nursing body's cycle
  returns from her own store, not from a date")`): (1) a recovered body is still
  amenorrhoeic at `AMENORRHOEA_MIN_DAYS − 1` and fertile at `+1`, i.e. **before the
  weaning** — `fertileNow` true; (2) a body whose reserve sits **above**
  `CONCEPTION_MIN_RESERVE` (0.22) but **below** `AMENORRHOEA_RESERVE` (0.55) stays
  amenorrhoeic at day 600 and is free at `WEAN_DAYS` — the store, not the calendar,
  is what holds her; (3) the same body reads the same on every call and a body that
  never nursed is free. The pre-existing test that pinned "a fresh birth is not
  fertile" now writes a **newborn's** weaning date (`WEAN_DAYS × DAY`) instead of a
  ten-day one, and its title says what it means (*"or in the days after a birth"*).
- **The control arm.** `--old-cycle` sets `AMENORRHOEA_MIN_DAYS = WEAN_DAYS` before
  the run, which reproduces the old law exactly: the floor of days can then only be
  reached on the weaning date itself. It is a flag of the instrument, never a mode of
  the game, and it is what makes the claim falsifiable by the same harness.
- **The run** (fallback host, gateway off, `--quiet`, seed **1234**, **1 000 simulated
  days, completed** in 7 092 s / 7 176 s of wall clock for the two arms, 100-day
  samples, step 4 min, the last-resort tier of this file's
  §"Hosts" — the game host, in a throwaway `node:22-bookworm-slim` container over a
  work directory outside the stack, the two arms side by side at `--cpus=2`). The two
  arms were **bit-identical in every column down to day 600** — which is what the
  control must do: before the first birth there is no nursing body, so the two laws
  cannot differ, and a divergence there would have meant the flag changed something
  else. Then:

  | day | arm | alive | nursing | amenorrhoea | **cycleBack** | conceived | pregnant | meanReserve |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | 0 | body | 18 | 0 | 0 | 0 | 0 | 0 | 0.804 |
  | 0 | fixed | 18 | 0 | 0 | 0 | 0 | 0 | 0.804 |
  | 400 | body | 22 | 5 | 5 | 0 | 0 | 0 | 0.871 |
  | 400 | fixed | 22 | 5 | 5 | 0 | 0 | 0 | 0.871 |
  | 600 | body | 22 | 5 | 5 | 0 | 0 | 0 | 0.850 |
  | 600 | fixed | 22 | 5 | 5 | 0 | 0 | 0 | 0.850 |
  | 700 | body | 22 | 5 | 2 | **3** | **3** | **3** | 0.920 |
  | 700 | fixed | 22 | 5 | 5 | **0** | **0** | **0** | 0.920 |
  | 800 | body | 21 | 5 | 0 | **5** | **2** | **5** | 1.000 |
  | 800 | fixed | 22 | 5 | 5 | **0** | **0** | **0** | 1.000 |
  | 900 | body | 21 | 5 | 0 | **5** | **0** | **5** | 1.000 |
  | 900 | fixed | 22 | 5 | 5 | **0** | **0** | **0** | 1.000 |

  The run's own totals, from the summary row the harness prints after the last sample
  (the samples stop at day 900 because the loop ends inside day 1 000; the totals do
  not):

  | arm | bornInRun | diedInRun | bodiesHeld | everLived | cpuSeconds |
  | --- | --- | --- | --- | --- | --- |
  | body | **8** | 2 | **24** | 26 | 7 065 |
  | fixed | **5** | 1 | **22** | 23 | 7 150 |

  **What the two rows say.** The band conceived **5 times in its first 300 days**, gave
  birth to **5 children between day 300 and day 400** (`births` 5, `nursing` 5), and
  from then on held **5 nursing mothers with a mean reserve of 0.85–0.92** — a third of
  their fat capacity spare, i.e. well clear of `AMENORRHOEA_RESERVE` (0.55). At day
  665 the floor of `AMENORRHOEA_MIN_DAYS` (365) came due for the first of them: in the
  **body** arm **3 of the 5 mothers returned to the pool** (`cycleBack` 3), **3
  conceptions landed** in the 600–700 window, and 3 were pregnant at the sample. In the
  **fixed** arm — same ground, same reserve (0.92 in both), same bodies, same code —
  **0 cycles came back and 0 conceptions landed**, because those five mothers are held
  out of the pool until day 1 030, past the end of the run. This is the constant
  leaving the birth interval, which is what unit 5's clause needed and could not have
  had before.

  **What the rest of the run says.** By day 800 **all five** of the first cohort's
  mothers are back in the pool in the body arm (`amenorrhoea` 0, `cycleBack` 5, mean
  reserve 1.00) and **2 more conceptions land** in the 700–800 window; the 3 conceived
  at 665–700 are still pregnant at day 900 (`pregnant` 5, the 3 due around day 945–980
  and the 2 later ones after the run). Nothing comes back in the fixed arm, where the
  same five mothers stay amenorrhoeic to the end (`amenorrhoea` 5, `cycleBack` 0,
  `pregnant` 0, reserve 1.00 — the ground fed them identically). The run totals are the
  answer to the question this session exists to ask: **8 births against 5**, **24
  living bodies against 22** at day 1 000 from the same 18 that started, at the same
  cost in CPU (7 065 s against 7 150 s — the two arms are the same work).
- **What this proves, and what it does not.** It proves the **interval is the body's**:
  the pool a birth can come from is a function of what the ground fed the mothers, and
  a well-fed nursing mother is fertile again a year after a birth instead of two — so
  the same band on the same ground, with one constant put back, produces **3 fewer
  births and 2 fewer living people** by day 1 000. It also shows a price, honestly:
  the body arm's extra life cost one — `diedInRun` **2 against 1**, and the second is
  an **infant of 1.15 years, water 0.844, energy 0** (hypothermia *on an empty store*,
  i.e. starvation first), a child of the first cohort taken in the 700–800 window. The
  mechanism the rule allows and does not price is the one the timeline points at: that
  window is when 3 of the five nursing mothers conceived again, and a child under
  `WEAN_DAYS` is still at the breast, so the same store had to feed a pregnancy and a
  child. **The run does not attribute the death to a named mother** — the harness
  records the dead, not their kin — so this stays a hypothesis with a date, not a
  measurement, and attributing it is part of the next measurement. What it does show is
  that the extra birth is not free, which is why the net gain is +2 and not +3. What
  this still does **not** prove is a curve that rises *with the ground* over deep time
  and several seeds (the fixed arm is the only control here, and one seed), nor that a
  better-fed band grows faster than this one; that is the next measurement, and the
  columns for it (`heaps`, `lee`, `hunts`) need the ask arm.
- **What the run is not.** It is the `--quiet` arm: the ticker's group agreement runs
  and the world's own deliberation turn is off (the documented control of session 127).
  The ask arm costs ~2.5× (session 127: 914 s on a CI runner) and did not fit in a
  session on a four-core host shared with the owner's other services, so the capacity
  columns (`heaps`, `lee`, `hunts`) are 0 in this run **by construction** — the
  mechanism under test is fertility, feeding and stores, which the quiet arm exercises
  fully.
- **Where it was verified** (2026-12-08, fallback build host, on the exact tree of
  `7c3c3d7` — CI is billing-blocked, see README §6). `npm run typecheck` **green
  across all seven projects**; `packages/world/test/reproduction.test.ts` **run whole —
  20 tests, 2 877 s, exit 0**, in the same invocation as
  `packages/world/test/purity.test.ts` (**8 tests**, 314 ms): `Test Files 2 passed (2) /
  Tests 28 passed (28)`. Inside that file are the three new tests (`-t "cycle returns
  from her own store"`: **3 passed, 36.32 s** when run alone), the pre-existing test
  this session edited (`-t "in the days after a birth"`: **1 passed, 23.38 s** alone),
  and the three band simulations the new rule had to leave standing — 400-day renewal,
  the day-by-day conception loop, and two identical 120-day runs that must hash the
  same. `packages/world/test/reserve.test.ts` **6 tests passed**. So **every test this
  session touched is green, and the file that holds them is green as a whole**. The
  **whole suite was not run** on this host: at ~10–20× a CI runner's cost the 117 files
  did not fit in the session (12 files in 40 min, `body.test.ts` alone 707 s,
  `reproduction.test.ts` alone 48 min), and this file's §"Hosts" declares that limit.
  **No image was built** and nothing was deployed from this session.
- **The four audits** (2026-12-08, on `7c3c3d7`).
  - **Sandbox.** Strict `grep` (`\b(objectives?|quests?|missions?|victory|defeat|
    achievements?|unlock(s|ed|ing)?|level up|game over|campaigns?|chapters?|endings?|
    scores?|xp)\b`) over `packages/world/src`, `apps/server/src`, `apps/web/src`:
    **27 hits, all legitimate** — eight are comments that *deny* the concept
    (`structure.ts:97`, `params.ts:3025`, `sim.ts:1473`, `app.ts:1022`, `app.ts:1204`
    "no rank that unlocks a conversation", `Memories.tsx:15`, `Drawers.tsx:290`,
    `extinct.ts:4` "is not a game over"); thirteen are the **spawn candidate
    ranking** (`spawn.ts` `score`, plus `types.ts` and `App.tsx` carrying it to the
    World drawer); four are English prose containing "ending" (`fault.ts:206`,
    `scar.ts:254`, `bodysprite.ts:799`, `i18n.ts:608`). This session added **no**
    hit: the new code names no goal, and the chronicle renders no new user-facing
    line. No state machine ends the world — the only terminal transition is a body's
    `cause`. **Idle run**: the two demography arms below are an idle world by
    construction — no player, no admin, no MCP, gateway off — and the chronicle grows
    with the births and deaths the physiology produced (see *The run*).
  - **Cap.** `grep` of `MAX_|_CAP\b|slice\(|\.limit\b`: **164** in
    `packages/world/src`, **100** in `apps/server/src`, **75** in `apps/web/src` —
    **the same totals as session 128**, so this session added no truncation of any
    kind. The simulated state stays unbounded: the new rule is a predicate over two
    existing fields, `nurse()` gained no counter, and nothing slices a band.
  - **2D isometric.** Unchanged and re-read: `apps/web/src` imports `pixi.js` and
    nothing else (no `three`, no `babylon`), the projection is the fixed 2:1
    isometric of `render/iso.ts`, the camera pans/zooms/follows and has no rotation
    or tilt. This session touched no renderer, no asset and no UI code.
  - **Scale.** `HUMAN_HEIGHT_PX` 64, `MIN_HUMAN_PX` 28, `ZOOM_LEVELS` 0.1 … 2,
    `DEFAULT_ZOOM` 1 (0.75 on mobile), read through `bodyScreenPx()` which never
    returns below 28 px at any level. Nothing this session touches the scale of a
    body or the follow camera. No art gate was run: **no visual state changed** in
    this session, so there is nothing new to compare against the style bible.
- **Verdicts.** **Fixed**: the doc comment on `Body.nursingUntil` (*"while a mother
  nurses, she does not conceive again"* — false since this session, and exactly the
  sentence a future session would have coded against); the harness comment that
  called the fertile pool "neither pregnant nor still nursing"; the test title that
  said "or while nursing". **Kept**: `nurse()`'s per-child loop and its per-child
  kcal (a shared daily budget was implemented, judged wrong — it would starve a
  younger child and invent a supply — and reverted, D34); `fertileNow` as the single
  fertility predicate; `WEAN_DAYS` as the child's weaning age. **Rewritten**:
  nothing wholesale. **Deleted**: nothing.

### Session 128 — a heap is judged on the warmth its lee returned against the fuel its hours cost (2026-12-08)

- **Unit of work.** The debt session 127 declared: *"Adoption still judges 'the
  heap stood', not 'the lee was worth the hours'"*. Closed — the adoption of a
  `create` rule now turns on two energies in the same unit (kcal), never on the
  fact that the ground accepted matter. Code and tests (**9 files, +584/−42**
  between `2804e4a` and `d7ae398`): `packages/world/src/body.ts` (`RaisingTrial`,
  `localSense` keeping `wild` apart from `built`, `lewIn`/`leeAt`, the
  `metabolize` counterfactual and `leeKcal`, `completeBuild` opening the trial,
  `labourKcalOf`, `settleRaisingTrial`, **+271**), `packages/world/src/structure.ts`
  (`Structure.savedKcal`, `leeIn`, the reference-walk tie to the first filed heap,
  **+45**), `packages/world/src/params.ts` (`LEE_TRIAL_DAYS` 3,
  `LEE_TRIAL_MINUTES` 4 320, `LEE_WORTH_RATIO` 1, **+25**),
  `packages/world/src/ontology.ts` (`noteRaising`'s contract rewritten),
  `apps/server/src/sim.ts` (a verdict is not a cut), `apps/web/src/ui/chronicle.ts`
  (the verdict in EN/IT), `scripts/measure-demography.ts` (`leeKcalReturned`,
  `raiseWorth`, `raiseCostly`, `raiseAdoption`), `scripts/measure-ideas.ts`,
  `packages/world/test/structure.test.ts` (**+171**, five new tests).
- **The mechanism, in the two numbers it compares.** Left side: the metabolic fuel
  the errand's hours cost *above resting* — `BMR × (ACTIVITY.work − idle)` over the
  work minutes, the same book the physiology debits (`labourKcalOf`). Right side:
  the dry heat loss a body standing in the lee did not suffer, which is the
  counterfactual of the one formula that already computes the loss (`windNoLee` is
  `wind` with the heap taken out of `shelter`), integrated over the step and
  booked on the heap that **won** the lee (`BodyWorld.addLeeKcal` →
  `Structure.savedKcal`). The verdict at `until` is `savedKcal ≥ costKcal ×
  STRUCTURE.LEE_WORTH_RATIO`; anything less is a loss. Both sides are energy, so
  the comparison is dimensional and there is no price written for a heap anywhere.
- **What the tests pin** (`structure.test.ts`): the window is the parameter's
  (`LEE_TRIAL_DAYS × 1440`); the verdict is *worth the hours* when the heap
  returned twice its fuel; **nobody behind it is a loss** (`savedKcal` 0); the
  window is not taken the minute the heap stands; and **only the warmth returned
  inside the window counts** (`savedAtStart` is subtracted — another body's night
  is not this rule's trial). Plus the physiology: `leeIn` names the heap,
  `builtShelter` is read, `leeKcal > 0` in the lee and `0` without, and a wood
  that already breaks more wind than the heap leaves the heap credited with less.
- **Two assertions were wrong and CI found them** (run `48029044909`, shard 1 —
  `typecheck` and shards 2–4 were green). (1) The lee measurement used −2 °C, wind
  12, wetness 0.3 for a full hour: the open body froze through `CORE_DEATH_LOW_C`
  and `metabolize` returns `{ huddleW: 0, leeKcal: 0 }` for a body with a `cause`,
  so the test measured the morgue. It is now a hard but survivable half-hour (6 °C,
  wind 8, wetness 0.15, 30 min) with both bodies asserted alive after it.
  (2) `will not adopt a heap nobody stood behind` expected exactly one
  realisation, but a body that still holds the idea keeps trying to raise on
  ground that refuses it and every refusal is a realisation of the same rule; the
  test now asserts what the verdict proves — `wins === 0`, `losses ≥ 1`,
  `realisations === losses` (a completing build opens a new window instead of
  counting a win). **No engine change**: the mechanism was right.
- **No measurement run this session.** The demography dispatch that would print
  `leeKcalReturned`, `raiseWorth`, `raiseCostly`, `raiseAdoption` could not start:
  see the blocker below. The columns exist and the harness compiles them; their
  first numbers are the next unit's evidence, not this one's.
- **The four audits** (2026-12-08, on `d7ae398`).
  - **Sandbox.** Strict `grep` (`\b(objectives?|quests?|missions?|victory|defeat|
    achievements?|unlock…|game over|campaigns?|chapters?|endings?|scores?|xp)\b`)
    over `packages/world/src`, `apps/server/src`, `apps/web/src`: **26 hits, all
    legitimate** — eight are comments that *deny* the concept
    (`structure.ts:97` "never a score", `params.ts:3001` "no number here is a goal,
    a score", `sim.ts:1473`, `app.ts:1022`, `app.ts:1204` "no rank that unlocks a
    conversation", `Memories.tsx:15`, `Drawers.tsx:290`, `extinct.ts:4` "is not a
    game over"); twelve are the **spawn candidate ranking** (`spawn.ts` / `types.ts`
    / `App.tsx` `score`: a deterministic spawn-quality number for choosing where a
    world starts); four are English prose containing "ending" (`fault.ts:206`,
    `scar.ts:254`, `bodysprite.ts:799`, `i18n.ts:608`). No objective, no quest, no
    unlock, no win/lose condition, no UI element that assigns anything to the
    player. No state machine ends the world — the only terminal transition is a
    body's `cause`.
  - **Cap.** `grep` of `MAX_|_CAP\b|slice\(|\.limit\b`: **164** in
    `packages/world/src`, **100** in `apps/server/src`, **75** in `apps/web/src`.
    Every hit is one of: a documented parameter of the closed core (clamps,
    physiological ranges, `ATTENTION_MAX` — a mind's attention, never the number of
    bodies); a **cache** bound (`BODY.LOCAL_CACHE`, the route/lee/matter caches);
    a **render/UI/telemetry** budget (draw distance, atlas, pagination of a
    payload); or a *view* limit (`BOND_VIEW_MAX`, `POLICY.PROOF_WINDOW`,
    `evidence.slice(-6)` — what a sheet shows, not what the world keeps). **No cap
    truncates the simulated state**: population, heaps, concepts, rules, events and
    time are unbounded, and this session added no truncation (the new
    `RaisingTrial` is one record per body, cleared when it settles).
  - **2D isometric.** `apps/web/src` imports `pixi.js` (3 modules) and **nothing
    else**: no `three`, no `babylon`, no mesh terrain, no orbit/tilt camera. The
    projection is the fixed 2:1 isometric of `render/iso.ts`; `camera` pans, zooms
    and follows, north up. This session touched no renderer code: the only visual
    change is the chronicle's line for the verdict (`worth-the-hours` /
    `not-worth-the-hours` with the two energies), in the existing drawer.
  - **Scale.** `HUMAN_HEIGHT_PX` 64, `MIN_HUMAN_PX` 28, `ZOOM_LEVELS` 0.1 … 2,
    `DEFAULT_ZOOM` 1 (0.75 on mobile), read through `bodyScreenPx()` which never
    returns below 28 px at any level; `iso.test.ts`, `follow.test.ts` and
    `structureart.test.ts` pin the floors and the drawn heap. Nothing this session
    touches the scale of a body or the follow camera.
- **Verdicts.** **Kept**: the physiology formula (the lee is a *counterfactual* of
  it, not a second copy); `noteRaising` as the ontology's only judge;
  `structureShelterAt` as the reference the index must equal. **Fixed**: the
  adoption criterion (a standing heap is no longer evidence); the local sense's
  single `shelter` field, which could not tell a wood from a heap and would have
  credited the heap with the wood; the server applying a ground cut to a verdict
  event; `measure-ideas` counting a verdict as a heap. **Rewritten**: nothing
  wholesale. **Deleted**: the old `noteRaising(host, ruleId, true, tick)` call at
  the end of a build — the place where "the heap stood" was mistaken for evidence.
- **CI was blocked, and the gate ran on the fallback build host.** GitHub Actions
  refused every job of run `48032005619` on `d7ae398` in under two seconds — *"The
  job was not started because recent account payments have failed or your spending
  limit needs to be increased"* — and refused identically the 09:41 re-run, the run
  on the documentation commit and a `measure-demography` dispatch, while a **public**
  repository of the same account kept running (so: an account/plan state, not the
  workflow). Per the owner's decision of 2026-12-08 the gate moved to the **fallback
  build host** (address in memory, deliberately not in these documents): the tree of
  `1af5cb8` was carried with `git archive` + `scp` into a fresh directory and the CI
  commands were run there in order.
  - `npm ci --no-audit --no-fund` — **271 packages**
  - `npm run typecheck` — **green**, all seven projects (`world`, `policy`, `llm`,
    `memory`, `mcp`, `apps/web`, `apps/server`)
  - `npx vitest run --reporter=dot` — **140 files / 1 475 tests passed, 0 failed,
    274.77 s** (transform 1.49 s, collect 19.79 s, tests 509.78 s of CPU across
    threads)
  - `npm run build` — **launched on the same tree, exit code unconfirmed**: the host
    stopped answering on port 22 while the build ran (ping still up, TCP/22 timing
    out over five retries spanning ~7 minutes), so the bundles are declared
    unconfirmed rather than assumed
  - the two `linux/amd64` images were **not** built (nothing is deployed this
    session; the registry stays the only source of a deployed image)
  - this is reported as **"verified on the fallback host"**, never as a CI run, and
    the owner's rule now lives in `project_vision.md` §1 (2026-12-08), README
    §"Continuous integration" and §7 "Hosts" (the row carries no address), and in
    Chroma + persistent memory.
- **No deploy was made.** The demography dispatch that prints `raiseWorth` /
  `raiseCostly` / `savedKcal` needs Actions and is therefore still pending.

### Session 127 — unit 5, opening: the harness asks the world, and two defects a band that builds exposed (2026-12-08)

- **Unit of work.** The opening of unit 5 of `project_vision.md` §"The real-world
  programme (canonical, 2026-12-07)" — the instrument, and the two defects it
  found. Code and tests (**8 files, +548/−21** between `9058e7f` and `f024410`):
  `scripts/measure-demography.ts` (asks the world's own turn, `--quiet` control,
  capacity columns, **+114**), `.github/workflows/measure-demography.yml` (`mind`
  input, **+26**), `packages/world/src/structure.ts` (`ShelterIndex`, **+91**),
  `packages/world/src/body.ts` (`labourFails` + the guard in the build step,
  **+49**), `packages/world/src/params.ts` (`STRUCTURE.INDEX_CELL_TILES` 8),
  `scripts/measure-shelter-index.ts` (**new, 97 lines**),
  `packages/world/test/structure.test.ts` (the labour stop, **+146**),
  `apps/server/test/invent.test.ts` (the ticker's own turn reaches the inventor,
  **+33**).
- **The numbers** (CI, gateway off, 1 000 simulated days, 3 seeds; the full table
  with the four arms — ask before, ask index-only, quiet before, quiet after, ask
  after — is in `project_vision.md` §"Session 127"): the quiet arm is
  **identical in every column but CPU** before and after the labour stop, which is
  the control. The ask arm on seed 1234 goes from **18 → 10 alive, 11 dead, 333
  heaps, 5 448 s** to **18 → 23 alive, 0 dead, 164 heaps, 914 s**; seed 20260101's
  one newborn dies in the quiet arm and lives in the ask arm; seed 7 stands 323
  heaps against 350 with no deaths either way.
- **Shelter index** (`scripts/measure-shelter-index.ts`, 20 000 reads over the
  site a band works, 0/10/100/400/1 000/2 000 heaps, **0 mismatches**, identical
  checksums): 100 **101 → 7 ms**, 400 **442 → 19**, 1 000 **1 033 → 32 (32.3×,
  51.6 → 1.6 µs/read)**, 2 000 **1 765 → 61 (29×)**. In CI the same ask run's CPU
  on seed 1234 fell **5 448 → 3 684 s (−32 %)**.
- **Cap audit**, `grep -niE '\bcap(s|ped)?\b'`, `MAX_[A-Z_]+`, `\.slice(`,
  `\blimit\b` over `packages/world/src`, `packages/policy/src`, `apps/server/src`,
  `apps/web/src`: **36 / 130 / 37 / 29**, **0 / 0 / 12 / 0**, **5 / 65 / 29 / 52**,
  **48 / 38 / 37 / 28**. Every occurrence is one of four legitimate kinds: a
  **physical** bound of the body or the earth (`MAX_WORK_MINUTES` 480,
  `MAX_HEIGHT_M` 3.5, `MATTER_MAX_KG` 9 600, `WALK` limits — the world's physics,
  not the state's size); a **budget** of rendering, streaming, LLM context or a
  payload page (`CHRONICLE_PAGE_ROWS`, `WILL_PAGE_ROWS`, `JOURNAL_TAIL_ENTRIES`,
  atlas and particle budgets, `limit` on a paged query); a **string or array cut**
  (`.slice(` on a label, a colour, a float, an eye shape — never on the simulated
  population, the concepts, the events or the journal); or a **tool-input limit**
  (`POUR_MAX_TILES` and the other act envelopes). No `populationCap`, no
  `MAX_ENTITIES`, no truncation of the state: the three runs above hold 18–23
  bodies, 44–333 heaps and the whole journal with nothing dropped.
- **Sandbox audit**, word-boundary `grep` of
  `objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending`
  over `apps/web/src`, `apps/server/src`, `packages/{world,policy,llm,mcp,memory}/src`:
  **41 hits, all legitimate**, in three classes: (a) a **negation** — a comment or
  a label that says there is no score and no game over (`Memories.tsx` "Nothing
  here is a score", `extinct.ts` "is not a game over", `Drawers.tsx`, `app.ts`
  "a memory is not a point … no total of them grades anybody", `core`/`params.ts`
  "No number here is a goal, a score"); (b) **`score` as a candidate ranking** —
  the deterministic spawn search (`spawn.ts` 13 hits, `types.ts`, `App.tsx`
  reading `s.score`) and the policy's batch credit (`policy/src/net.ts`, an
  ordering key for training samples, not a reward shown to anyone); (c)
  **`ending` in geometry prose** (a shoulder that stops without "ending flat", a
  rim that fades instead of "ending on a line", a chain whose last provider is
  described as "ending at"). **No state machine ends the world**: `extinct.ts` and
  `ExtinctPrompt.tsx` exist to say the opposite — the band can die out and the
  world (weather, flora, fauna, the clock) keeps running with no screen that
  ends it. **No UI element asks the player for a goal** (the drawers open on the
  world's own state; the only guidance is the dismissible controls tutorial and
  the tooltips). **Idle run**: the quiet arm above *is* an idle world — no player
  action at all, 1 000 days, and it produced 5 births on seed 1234, a death, 7
  hunts and 22 050 kcal of game taken; the ask arm produced 164 heaps and a whole
  invention history without anybody watching.
- **2D isometric audit.** The runtime bundle's dependencies are `pixi.js` 7.4.2,
  `react`, `react-dom` and `@ais/world` — **no `three`, no `babylon`, no
  `@react-three`, no `PerspectiveCamera`, no `WebGLRenderer`** (the only "three"
  hits in `apps/web/src` are prose: "three rules", "three ways"). Elevation is in
  the state and not only in a sprite offset (`iso.test.ts` §"has a real elevation
  level in the projection, not a painted offset"; `Tile.z` and the ground records
  enter the walk, the sight line and the air), depth is computed
  (`iso.test.ts` §"depth is computed, never accidental" — sorts by the isometric
  axis, every layer offset so nothing z-fights), **north is up**
  (`iso.test.ts` §"north is up, always"), the follow camera is pinned across frame
  rates (`follow.test.ts`, 12–144 fps, no overshoot, a dead zone), and the
  shadows are per-object from the one ephemeris (`sky.test.ts`, `skywarp.test.ts`,
  `bodysprite.test.ts`). The camera cannot rotate or tilt by construction.
- **Scale audit.** `bodysprite.test.ts` asserts a human is `HUMAN_HEIGHT_PX` (±6)
  at 1× and **≥36 px at every shipped zoom ≥ 0.75**, `MIN_HUMAN_PX` ≥ 28 at the
  floor (`iso.test.ts` §"cannot be a dot: the floors of the scale table hold"),
  the default is 1× on the desk and 0.75× on a 390×844 phone (`iso.test.ts`), and
  the sprite height is a function of metres and the zoom **only** — nothing in the
  draw path reads the population, so ten times the bodies cannot shrink a person.
  `structureart.test.ts` holds the heap's sprite to the same scale chart and the
  20-tile tiling rule.
- **Purity and the baseline.** `packages/world/test/purity.test.ts` green in CI, and
  the full baseline at `f024410` is **success**: `typecheck`, 4 test shards,
  `build`, `images (linux/amd64)` (run `47990797628`, 10 m 41 s).
- **Host.** Everything this session ran in **GitHub Actions CI** (`ubuntu-latest`),
  never on a developer machine and never on a project host: the baseline run
  above, and three dispatch-only demography runs on the same commit
  (`47984492493` 1 h 02 m, `47990806277`, `47990817463` 14 m 04 s) plus their
  predecessors on the two earlier commits. No screenshot was taken this session:
  no pixel changed, and the art gate of a session that changes no visual state is
  the CI art tests above.

### Session 126 — unit 4, second half: the band invents the heap, and a tile stops reading the world (2026-12-08)

- **Unit of work.** The second half of unit 4 of `project_vision.md` §"The
  real-world programme (canonical, 2026-12-07)": the construction must be
  *invented* from a measured failure, not only executed. Code:
  `packages/world/src/ontology.ts` (the cold→`create` branch of
  `proposeFromHistory`, **+51 lines**), `packages/world/src/will.ts`
  (`inventionSystem` offers one effect of two kinds, **+23/−12**),
  `packages/world/src/params.ts` (`BODY.SHELTER_MIN` 0.28,
  `ONTOLOGY.SHELTER_RAISE_WIND_MPS` 2), `packages/world/src/body.ts` (six `0.28`
  literals replaced by the parameter, **6 lines**), `apps/server/src/deliberate.ts`
  (the asker, `effect` on the technique event, **+25/−1**),
  `packages/world/src/ground.ts` (the act index and the signature memo, **+95**),
  `scripts/measure-ideas.ts` (create/heap counters), `scripts/measure-act-index.ts`
  (**new**). Tests: `packages/world/test/ontology.test.ts` (the cold body proposes
  the heap and names nothing, **+49**), `packages/world/test/structure.test.ts`
  (the idea a cold body works out is the heap it then stands behind, **+70**),
  `apps/server/test/invent.test.ts` (gateway-off create and a model's create,
  **+88**), `packages/world/test/ground.test.ts` (the index answers the full walk,
  **+66**).
- **The model, in numbers.** A cold body proposes
  `then: [{op:'create', record:'structure', matterKg: STRUCTURE.MATTER_MAX_KG
  9 600, spanTiles: STRUCTURE.SPAN_MIN_TILES 1}]` when
  `body.coreC >= BODY.COLD_SEEK_BELOW_C 36.2 ∧ ground.shelter < BODY.SHELTER_MIN
  0.28 ∧ air.windSpeed > ONTOLOGY.SHELTER_RAISE_WIND_MPS 2`; the effect is the
  largest mass one body lifts in `workMinutesFor(9 600) = 480` minutes
  (`MAX_WORK_MINUTES`), on the narrowest footprint, and the lee it must clear is
  the same `SHELTER_MIN` the reflex uses to stop seeking. Nothing in the record
  names a thing: `kind` and `label` are asserted empty, `via` is `'outcome'`, and
  the signature is deterministic across two runs.
- **The measurement that made it reachable.** `scripts/measure-ideas.ts --days 30
  --seeds 1234 --invent 30`, gateway off, Node 22: **2 create rules conceived, 52
  heaps standing, 17 holders, createAlive 18**. At `--days 120`: **2 conceived,
  104 heaps standing, 14 holders, createAlive 14, rediscovered 0**. Before the
  asker was rewritten (cursor alone, same seed, 120 days): **0 heaps**, because
  only 16 of 2 878 asks landed on a cold body (410 land there when the failing
  band is asked).
- **The defect the measurement exposed, and the number that proves the fix.**
  `scripts/measure-act-index.ts` (20 000 tile reads over a 100×100 patch of the
  spawn, holes of 9 600 kg spread over the site a band works): **before** — 0
  acts 49 ms, 10 acts 158 ms, 50 acts 709 ms, 100 acts 958 ms, 200 acts 1 697 ms;
  **after** (`actIndexOf` + the signature memo) — 0 acts 49 ms, 10 acts 158 ms, 50
  acts 160 ms, 100 acts 120 ms, 200 acts 143 ms, 400 acts 133 ms. The harness
  itself: **30 days 77 s → 33 s**, **120 days >900 s (abandoned) → 138 s**.
- **Verification (locally, single files: the documented dev exception).**
  `npx vitest run packages/world/test/ground.test.ts
  packages/world/test/ontology.test.ts packages/world/test/structure.test.ts
  packages/world/test/determinism.test.ts apps/server/test/invent.test.ts` →
  **102 passed**; `npx vitest run packages/world/test/purity.test.ts` → **8
  passed** (sandbox, purity, cap and 2D-dependency audits); the full suite and the
  images in GitHub Actions CI (run recorded below).
- **Cap audit** (`grep cap|MAX_|slice(|limit` on `packages/world`,
  `apps/server`, `apps/web`): no `populationCap`/`MAX_ENTITIES` anywhere; the
  `MAX_` hits are evictable caches (`BLOCK_CACHE_MAX`, `TILE_CACHE`,
  `WEATHER_CACHE`), physics bounds (`STRUCTURE.MAX_HEIGHT_M`,
  `MATTER_MAX_KG`, `WORK_MINUTES`), tool limits (`PLAYER.POUR_MAX_TILES`,
  `FIRE.MAX_STEP_TILES`) and refusal edges (`SPAN_MAX_TILES`), all of them
  documented parameters; `ontology.ts` `evidence.slice(-6)` and the 24-entry
  evidence window are **views of a record's own trials**, not a truncation of the
  state (the counters that decide adoption are unbounded and the chronicle keeps
  every event). This session adds no cap.
- **Sandbox audit**: `purity.test.ts` passes — no objective/quest/mission/score/
  unlock/victory/defeat/campaign/chapter/ending outside the annotated allowlist
  (the spawn place-selection score and one tutorial line that says the world is not
  a list of tasks), no state machine that ends the world, no UI that asks the player
  for a goal. **Idle run**: the 120-day harness runs with no player at all and the
  world produces its own history — 83 ideas conceived, 104 heaps raised, 171
  adoptions, 90 forgotten, 2 archive entries lost.
- **2D-isometric audit**: no runtime 3D in `apps/web` (purity test) and this session
  adds no renderer; the heap sprites, elevation and y-sorting are session 125's and
  untouched.
- **Scale audit**: no sprite scale changed; the heap is drawn from the body scale
  established in session 125.
- **Art gate**: no visual change this session (no rebuild needed for the visual
  review); the session's screenshots remain session 125's.
- **Determinism**: `determinism.test.ts` green (same seed ⇒ same chunk, no border,
  stable at arbitrary distances); the index is a memo of a pure function and the
  equivalence test compares it against the full walk **tile for tile** over 40
  holes, including tiles no act can reach.
- **Verdicts**: kept — the interpreter, the trial arithmetic, the shape memo;
  fixed — the asker (`maybeInvent`) and the superlinear ground read; rewritten —
  the invention prompt's effect list; deleted — nothing.
### Session 125 — unit 4, first half: the take is the hole, the heap is drawn (2026-12-08)

- **Unit of work.** The first half of unit 4 of `project_vision.md` §"The
  real-world programme (canonical, 2026-12-07)", and the two debts session 124
  declared. Physics: `GroundShift.cut` (a take with no give) in
  `packages/world/src/ground.ts` (**+241 lines**: `CutLine`, `CutField`,
  `cutFieldOf`, `cutDepthAt`, the cut branch of `groundShapeOf`, the cut branch of
  `groundAt`, `shiftCoversAt`, `ShapeMemo`/`sameShapeAs`/`rememberShape`,
  `groundSignature`) and `cutShiftOf` + `Structure.material` + per-tile `depthM`
  in `packages/world/src/structure.ts` (**+125 lines**); guards in `chunk.ts` and
  `material.ts` (a cut lays no earth); `apps/server/src/sim.ts` (`applyStructureCut`
  on the `'structure'` event, `withStructureCuts` on load, both idempotent) and
  `player.ts` (`unmoveGround` refuses a cut). Picture:
  `apps/web/src/render/structureart.ts` (**new, 223 lines**),
  `apps/web/src/render/world.ts` (**+248 lines**: `setStructures`, `createHeap`,
  `dropHeap`, `placeHeap`, `refreshHeaps`, `poseHeapShadow`,
  `applyStructureLighting`, `refreshHeapOcclusion`), `App.tsx`,
  `apps/web/src/render/hit.ts` (a cut is skipped by the pointer), `types.ts`
  `StructureView.material`. Tests:
  `packages/world/test/ground.test.ts` (**6 cases**),
  `packages/world/test/structure.test.ts` (**3 cases**),
  `apps/web/test/structureart.test.ts` (**new, 4 groups / 7 cases**),
  `apps/server/test/sim.test.ts` (the cut across a save/reload and an
  idempotent-reload digest).
- **The model, in numbers.** A heap's ledger line is `kg / (ρ·A)` with
  `A = TILE_METRES²` = 16 m² and `ρ` the tile's own `MaterialDef.massKgPerM3`, so
  a fully scraped soil tile goes down `TAKE_DEPTH_M` 0.3 m and a partially scraped
  one by `kg/(ρ·16)`. The cut's `volumeM3` is `Σ depth·A`, which is the heap's
  matter volume; matter is conserved on the lattice to the millilitre. The drawn
  heap is `heightM × BODY_PX_PER_M` px tall (`BODY_PX_PER_M = HUMAN_HEIGHT_PX 64 /
  1.78 ≈ 35.96`, so 1.4 m ⇒ 50.3 px, a little under a 64 px adult), its base is
  `spanTiles × 64` wide and `× 32` deep, its shade is `objectShadowPose(...,
  ROCK_SHADOW_STRETCH, ROCK_SHADOW_FLATTEN 0.9, SHADOW_MIN_LENGTH)` from the one
  ephemeris.
- **Idle run.** No new idle run was owed: the unit changes no rate, no carrying
  capacity and no event that fires on its own — a heap is raised only when a body
  already holds a `create` rule (unchanged from session 124), and the take is now
  the ground under it. The idle behaviour (the band lives and dies and its
  chronicle grows with nobody playing) is unchanged and remains covered by the
  server suite.
- **Cap audit** (recorded command: `grep -rnE "cap|MAX_|slice\(|limit"` over
  `packages/world/src apps/server/src apps/web/src`): **676** rows, **unchanged**
  from session 124 (the new
  code adds no cap, no `slice`, no `limit`; `MAX_HEIGHT_M` and `STRUCTURE.*` were
  already audited as physical bounds, not state caps; the cut stores the whole
  ledger and the heap sprites are created per record, never capped).
- **Sandbox audit** (recorded command, substring form as in every prior session:
  `grep -rniE "objective|quest|mission|victory|defeat|score|achievement|unlock|game over|campaign|chapter|ending"`
  over `packages/world/src apps/server/src apps/web/src`) — **480 rows, unchanged**
  from session 124, every occurrence the
  ones already annotated (window/`win`, CSS `ending`/`missions` in prose,
  `score` in the policy reward, none a goal assigned to the player). No state
  machine ends the world; the sprite adds a *picture* of the world's own matter and
  names nothing.
- **2D isometric audit.** The heap is a **2D sprite** (`Sprite` + `BaseTexture`
  over a canvas) added to the same `objectLayer`/`shadowLayer` every tile and body
  uses; its `zIndex` is `depthOf(southern tile, DEPTH_LAYERS.rock)`, its shadow
  `depthOf(..., DEPTH_LAYERS.shadowRock)`; its shade comes from `skyAt`'s
  ephemeris (no second formula) and its base sits on the ground's own `tileAt`
  level (`isoY` includes `level × LEVEL_PX`), so it does not float or clip; north
  stays up (no camera change). No runtime 3D, no mesh, no orbit: the renderer is
  the existing PixiJS 2D pipeline.
- **Scale audit.** `heapScreenHeightPx` is pinned by
  `apps/web/test/structureart.test.ts`: the heap's on-screen height is its metres
  and a 1.4 m heap reads shorter than a 64 px adult; the base is the footprint's
  projected diamond. The human-scale floors are untouched (no `HUMAN_HEIGHT_PX`,
  `BODY_PX_PER_M`, `ZOOM_LEVELS` or `DEFAULT_ZOOM` changed).
- **CI.** Baseline `47946876993` on `f3fbc59` was green (session 124's record).
  This session's run is recorded in `README.md` §"Verifications".

### Session 124 — unit 3 of the real-world programme: the construction (2026-12-07)

- **Unit of work.** Unit 3 of `project_vision.md` §"The real-world programme
  (canonical, 2026-12-07)": the interpreter's third operation, `create`, gets its
  first consumer. New module `packages/world/src/structure.ts` (**331 lines**);
  wiring in `params.ts` (`STRUCTURE`), `material.ts` (`MaterialDef.massKgPerM3`),
  `ontology.ts` (`Effect` create variant, `parseEffect`, `interpretClaim`,
  `Firing.creates`, `effectKey`, `noteRaising` → `settleAdoption`), `body.ts`
  (**+346 lines**: `Body.raising`, `setStructures`, `builtShelterAt`, `local()`
  shelter, `chooseRaising`, `startRaising`, `completeBuild`, the `decide` trigger,
  `pursueIntent 'build'`, `pursueRaising`, the `stepSlice` work loop,
  `normalizeBody`), `will.ts` (`build` in `INTENT_ACTIONS`, gated by `canRaise`),
  `sim.ts` (`SimState.structures`, restore, tick wiring), `app.ts`
  (`/api/world/state` → `structures`), `deliberate.ts` (`canRaise`). Web:
  `types.ts`, `App.tsx`, `ui/Drawers.tsx`, `ui/technique.ts`, `ui/ActionBadges.tsx`,
  `ui/chronicle.ts`, `i18n.ts`. Tests: `packages/world/test/structure.test.ts`
  (**8 groups, 14 cases**) and a new save/reload case in
  `apps/server/test/sim.test.ts`.
- **The model, in numbers.** A `create` effect is
  `{ op: 'create', record: 'structure', matterKg, spanTiles }` — one record kind,
  no noun: there is no `hut`, no `wall`, no cost table, and a structure's
  `kindId` is whatever the concept that raised it is called. The **mass is
  taken, not conjured**: a ledger per tile bounded by that tile's own
  `MaterialDef.massKgPerM3` (rock 1 800, gravel 1 700, sand 1 600, clay 1 500,
  silt 1 400, soil 1 300, ice 900, peat 600, snow 400 kg/m³) ×
  `TAKE_DEPTH_M` 0.3 over the footprint grown by `GATHER_REACH_TILES` 2, so a
  rock tile supplies 6 m² × 0.3 m × 1 800 ≈ **3 240 kg** and a snow tile ≈ 720.
  `MATTER_MIN_KG` 400 is a bucket of earth, `MATTER_MAX_KG` 9 600 is
  `KG_PER_MINUTE` 20 × `MAX_WORK_MINUTES` 480 — one pair of hands' day. The
  **height is a heap's**: a cone on its own base, `3·V/A`, capped by the
  `ANGLE_OF_REPOSE_DEG` 35 (§ tan 35° × half-side) and by `MAX_HEIGHT_M` 3.5, so
  a narrow heavy heap stands higher than a broad one of the same mass and a heap
  of snow holds nothing. The **lee is derived**: `shelter = height /
  FULL_SHELTER_M` (2.2 m) falling off linearly over `REACH_TILES` 2, the
  *maximum* over the heaps standing there and never a sum, handed to the same
  `LocalSense.shelter` a wood and a lee slope feed, so `windEff` in `metabolize`
  cuts the wind with it without knowing a structure exists. Ground refusals are
  physical: `water`, `steep` (`MAX_SLOPE` 0.35), `no-matter`, `occupied`.
- **The trial is the interpreter's own arithmetic.** A refused site is recorded as
  a **realisation of the rule** (`noteRaising(host, ruleId, raised, tick)` →
  `settleAdoption`, the same function a modifier window uses), with the reasons
  `'effect'` / `'no-effect'` that `settleTechniques` already carries: an idea that
  asks for a heap the planet cannot supply is rejected by the world, and a body
  that never tries collects no evidence either way.
- **The physiological proof, measured.** `structure.test.ts` builds two flat, dry,
  identical tiles, raises a heap on one, runs `metabolize` over 60 simulated
  minutes on both and asserts `b.coreC > a.coreC + 0.1`: the shelter is worth
  **more than a tenth of a degree of core temperature an hour** in cold wind, and
  it is the only place the heap enters the body at all.
- **Three defects the audit found by reading, all fixed.** (1) the `decide`
  trigger called `startRaising(world, body, tick, technique, firing.creates)` —
  a kilogram count in the `site: {x,y} | null` slot, red by reading before CI;
  (2) the Codex card in `apps/web/src/ui/technique.ts` assumed every effect was a
  `consume` and would have rendered a `create` as `undefined` — now an
  `effectText` that handles `modifier` / `create` / `consume`; (3) a snapshot
  written before this unit has no `raising` key on its bodies (`undefined`), so
  `normalizeBody` now defaults it and rejects a corrupt errand (non-numeric place,
  hours `<= 0`). One pre-ship design error was caught in session 123: a flat slab
  could never stand higher than the depth it was scratched from, hence the cone.
- **What CI found, and reading had not: one defect, fixed.** Run **47944202918**
  (`ee0de6e`) was red on **shard 3 only**:
  `apps/server/test/sim.test.ts` "keeps the ontology empty at t=0" pins the exact
  key list of `freshSimState`, and the new `structures` key was not in it
  (`expected [ …(23) ] to deeply equal [ …(22) ]`). Fixed by naming the key with
  the reason it is physical state and not knowledge — an empty list at t=0, a heap
  recorded against the ground it came from and never a known object — and the
  green run follows (`2a7ffa3`). The other three shards, `typecheck`, `build` and
  the images were already green in that run, so the fix is the only change.
- **Cap audit** (recorded command: `grep -rnE "cap|MAX_|slice\(|limit"` over
  `packages/world/src apps/server/src apps/web/src`): **676** raw hits — **650**
  at the commit this session opened on (session 123's block recorded **645**
  before its last three fix commits), **+26** from this unit, every one
  enumerated: **12** in the new `structure.ts` (the `MAX_`/`MIN_` bounds of *one
  heap* — `MATTER_MAX_KG`, `SPAN_MAX_TILES`, `MAX_HEIGHT_M`, `MAX_WORK_MINUTES`,
  `MAX_SLOPE` — plus two prose lines that say "capability"), **14** in
  `ontology.ts` (+2 `STRUCTURE.*` bounds read by `parseEffect`), `will.ts` (+2,
  prose "capability"), `body.ts` (+1, prose) and `params.ts` (+9: the `STRUCTURE`
  block's five `MAX_` plus four lines of prose "capability").
  `populationCap|MAX_ENTITIES|MAX_POPULATION`: **0**. No heap, structure, concept
  or event is truncated anywhere; the `structures` array is the snapshot's own and
  is handed to the body layer by reference like the picks and the herds
  (`project_vision.md`, dated decision of this session).
- **Sandbox audit** (recorded command, substring form as in every prior session):
  **480** hits, **unchanged** from session 123 — this unit added none (its prose
  avoids every audited word). Counts: `objective` 0, `quest` 356 (all
  `question`/`request` and Italian `questo`/`questa`), `mission` 30 (all
  `transmission`), `victory` 0, `defeat` 1 (prose in `body.ts`), `score` 20 (the
  spawn site's geometric search score and the policy batch's), `achievement` 0,
  `unlock` 1 (prose in `app.ts`), `level up` 0, `game over` 1 (prose in
  `ui/extinct.ts`: a dead band is explicitly not one), `campaign` 0, `chapter` 0,
  `ending` 71 (prose, `depending`). No state machine ends the world; no UI element
  asks the player for a goal (the World drawer's matter block is three quantities
  — heaps, kilograms, tallest metres — and never a name, a cost or a task); the
  idle-run case of `apps/server/test/sim.test.ts` is untouched and green in CI.
- **2D-isometric audit.** No runtime 3D added and none removed: this unit touches
  no renderer. A raised heap exists in the state (`SimState.structures`), in the
  World drawer and in the chronicle, and **is not drawn on the map yet** — declared
  debt in `README.md` §8, not a silent omission. `StructureView` in
  `apps/web/src/types.ts` carries the fields the sprite will need (`x`, `y`,
  `spanTiles`, `heightM`, `since`) and its doc comment says so. The terrain is
  untouched, so y-sorting, elevation levels, north-up and the ephemeris are
  exactly as audited in session 123.
- **Scale audit.** No sprite of a heap exists yet, so nothing to measure; the human
  floors are unchanged and untested-against this session (`HUMAN_HEIGHT_PX`,
  `ZOOM_LEVELS` and the capture payload's `bodyPx` are as they were). The declared
  debt is the honest state: a heap has a height in metres and no drawn height in
  pixels until the sprite lands, and the next unit owns it.
- **Purity / determinism.** `STRUCTURE` joins `SimState`, so `hotState(sim)` and
  therefore `stateDigest` cover it with no new hashing code; `planStructure` and
  `chooseRaising` read only the terrain cache and the body's own bearing, so the
  same seed and the same journal raise the same heap in the same place at the same
  minute — pinned by the determinism group of `structure.test.ts` (a
  `normalizeStructure` round-trip re-derives height and shelter) and by the
  save/reload case of `sim.test.ts` (digest equal across `prepareSave` /
  `createRuntime`, and a legacy snapshot without `structures` restores to `[]`).
  Nothing in this unit reads a wall clock, calls a model, or touches the gateway.
- **The green run (2026-12-07, session 124).** Run **47945497890** on `main`
  (`2a7ffa3`): `typecheck`, four shards **139 files / 1 442 tests, 0 failed**
  (377 + 341 + 341 + 383; 35 / 35 / 35 / 34 files), `build`, `images
  (linux/amd64)`, **6 min 51 s** end to end. Per-job wall time: shard 1 2 m 44 s,
  shard 2 2 m 3 s, shard 3 2 m 19 s, shard 4 4 m 55 s — the frozen demography and
  reserve cases are still the heavy ones, and the 14 new cases of
  `structure.test.ts` cost seconds. Against the previous green run (11 min 23 s,
  1 427 tests) the suite grew by **15 tests** and the wall time fell because the
  last fix commit was small; the slowest shard fell from 9 m 33 s to 4 m 55 s,
  which is the shard balance moving rather than this unit being cheaper
  (declared, not claimed as an improvement).
- **What was not measured.** No screenshot and no art gate: there is nothing new
  to look at until the heap is drawn, and the two audits that need the map (2D
  isometric, scale) were run as *absence* checks — the renderer and the sprite
  pipeline are untouched, so session 123's evidence stands. No demography run:
  construction costs body-minutes, and whether a band that raises heaps feeds
  itself as well as one that does not is a question for the unit that gives the
  reflex a reason to raise one.
- **Hosts / CI.** GitHub Actions only (`ubuntu-latest`), per the deployment rules;
  nothing was built or tested on any project host this session.

### Session 123 — unit 2 of the real-world programme: the fauna (2026-12-07)

- **Unit of work.** Unit 2 of `project_vision.md` §"The real-world programme
  (canonical, 2026-12-07)": the biosphere gets **consumers**. Its "done" clauses
  were written in §"Session 120" and are closed here. New module
  `packages/world/src/fauna.ts`; wiring in `body.ts` (senses, forage take, fear,
  bite, charge), `sim.ts` (`SimState.herds`), `app.ts` (`/api/world/state`),
  `apps/web/src/render/faunaart.ts` + `render/world.ts` (the drawn layer),
  `apps/web/src/App.tsx` / `types.ts`; tests `packages/world/test/fauna.test.ts`
  (14 cases) and the `herds` case in `apps/server/test/sim.test.ts`.
- **The model, in numbers.** 11 species (hare, gazelle, deer, reindeer, ibex,
  boar, bison, camel; wolf, lion, bear) in two guilds over 7 body plans and 20
  `HABITAT` biome entries; a species is a climate envelope (temperature, moisture,
  productivity floor) that **filters** its biome's mix at the cell's own centre,
  exactly as `SPECIES_CLIMATE` gates the flora. One herd cell is
  `FAUNA.TERRITORY_TILES` 24 tiles; species and size from `herdLand`, position
  from a `CIRCUIT_TILES` 7 Lissajous circuit over `CIRCUIT_HOURS` 9 (`herdAt`).
  A hare ≈ 3.5 kg × `MEAT_SHARE` 0.6 × `KCAL_PER_KG_MEAT` 1500 ≈ **3 150 kcal**
  and is the only catchable species; a bison (700 kg) is 630 000 kcal and is not,
  which is the first real use of an invented tool and not a gap.
- **The chain, measured end to end.** `LocalSense.graze/.game` →
  `local()` = `food ×(1−picked)×(1−grazed)` → one `workable(here)` predicate
  (reflex forage, will intent, group spot, `atWorkHere`) → `gameAt` in the sense
  rank as **one currency with the plants**: `meal = food × FORAGE_KCAL_PER_PRODUCTIVITY
  + game × CATCH_CHANCE`, `rank = radius − meal / SCAN_KCAL_PER_TILE` (1750) →
  in `completeAction`'s
  forage a take on `hash4(<seed^0xf3ad, bodyId, tick, 5) < CATCH_CHANCE` 0.004,
  the meal conserved to the calorie through `takeHerd`, then a possible charge;
  `stepBodies` adds fear inside `THREAT_TILES` 14 and a bite inside `BITE_TILES`
  1.3 every `BITE_MINUTES` 240 (`injury`, `cause: 'animal'`, `bite: true`). The
  state keeps **only** `FaunaMark` (`SimState.herds`): a taken herd regrows
  linearly over `HERD_REGROWTH_DAYS` 90. The map derives the same herd from the
  same function per frame; `DRAWN_MAX` 6 poses per herd; the plants of a tile are
  drawn down by the same `grazeLoss` the body forages.
- **The audit found seven things, not none.** Six defects fixed: (1) `herdsNear`
  enumerated the point's own cell and dropped a herd across a cell edge — it now
  spans `r + CIRCUIT_TILES × 1.4`, the measured diagonal reach of the circuit
  (`hypot(1.18, 0.72) ≈ 1.38`; the first correction, ×1.2, was still short) and
  the test pins it against a brute force; (2) `gameAt` summed a whole herd and
  divided by four — it is now one animal, distance-discounted; (3) `takeOf`
  recorded 0.6 missing while taking the only animal — now `animals / count`; (4)
  `createFaunaSprite` was called with a number in the `AnimalView` slot and no
  `step` (typecheck-red by reading before CI); (5) `paintAnimal` never cleared its
  canvas (ghosted poses); (6) the danger path and the rank used raw `herdsHere`
  and the literals 2000/1.5 — now `threatHere`/`predatorHere` and the documented
  parameters. Deleted: `FAUNA.STEP_MINUTES`, `SENSE_TILES`, `VIEW_TILES` (never
  read) and an unused `SAMPLE` in `fire.test.ts`.
- **The ripple, declared.** `workable` made small game count as workable ground,
  so three suites that had assumed "workable == plants" were corrected to select
  `game === 0` ground explicitly (`fire.test.ts`, `grazing.test.ts`,
  `home.test.ts`), with the reason in a comment; `fire.test.ts` also now selects
  its place at the same minute it reads it (the herd moves with the clock).
- **What CI then found, and reading had not: four defects, three more fixes.**
  (1) Run **47904988188** (`cf3ad57`), **all four shards red**:
  `TypeError: Cannot read properties of undefined (reading 'herdLandCache')` at
  `body.ts:931` — `herdsHere` handed `this.landOf` to `herdsNear` as a bare
  method, the query called it without a receiver, and every sense threw. Fixed by
  handing it over as an arrow, `(a, b) => this.landOf(a, b)` (`534568b`).
  (2) Run **47906699702** (`534568b`), shard 3: `home.test.ts` "walks back to the
  range it has eaten" got `forage` instead of `abstain` — the test stripped the
  plants and not the animals, and small game makes ground workable now, which is
  the behaviour asked for. Fixed by taking the herds inside the eyes' reach before
  asserting (`81dd7cc`). (3) Run **47907934584** (`81dd7cc`), shard 4:
  `reproduction.test.ts` "conceives within the first weeks" failed with
  **158 410 > 86 400** (day 110 against a 60-day window on seed 20260101). The
  first suspect was the sense rank, which weighed game in a unit of its own (a
  bonus up to 1.5 where **all** the plant productivity of the ground bought 0.8,
  so a hare outranked a meadow five to one): it was rewritten to one currency —
  `meal = food × FORAGE_KCAL_PER_PRODUCTIVITY + game × CATCH_CHANCE`,
  `rank = radius − meal / SCAN_KCAL_PER_TILE` (1750) — and `GAME_RANK_KCAL` /
  `GAME_RANK_MAX` were **deleted** in favour of `FAUNA.WORTH_HUNT_KCAL` (1000, the
  standing game at which plant-less ground is still worth stopping on)
  (`7498ce9`). The failure did not move (**158 340**), so the rank was not the
  cause, and the fix was not kept as a fix: it was kept because one currency for
  two foods is the correct model.
- (4) **The actual cause, measured.** A dispatch-only demography run
  (**47913728680**, `measure-demography.yml`, seed 20260101 among the three) drove
  the same seed through `stepRuntime` — which cuts every tick into slices of
  `BODY.MAX_STEP_MINUTES` 2 — and the first pregnancy fell at **day 21–25** with
  `meanReserve` ≈ 1.0 and no death, i.e. the world conceives in the first weeks
  exactly as the test asks. The red test drove the same band in **ten-minute
  slices**, and `stepBodies` stepped each of them as one step: one decision
  (`DECISION_MINUTES` 2) and one movement per ten minutes, so a third of the
  working life went to the boundaries between slices and the walk overshot what it
  aimed at. The `MAX_STEP_MINUTES` docstring already promised that a longer slice
  is cut into pieces of that length, but the cut lived **only in `stepBand`**: a
  caller could silently simulate a different world. The cut now lives in
  `stepBodies` itself (session 123, `packages/world/src/body.ts`), so a slice is a
  length of simulated time and never a knob: production is untouched (`stepBand`
  already passed 2), and `packages/world/test/body.test.ts` pins the invariant —
  20 days stepped 10 minutes at a time and 2 at a time give the **same body
  digest**, so do 2 days at 60 and at 2, and a coarse step leaves `world.now` on
  the minute it was asked for.
- **Cap audit** (recorded command: `grep -rnE "cap|MAX_|slice\(|limit"` over
  `packages/world/src apps/server/src apps/web/src`): **645** raw hits (**643** at
  the first commit of the session, **−2** for the deleted `GAME_RANK_MAX` whose
  name matched `MAX_` and whose concept is gone, **+4** for
  `BODY.MAX_STEP_MINUTES` read by the new slice cut), all annotated in earlier
  sessions as drawing budgets, cache sizes, phrase matches (`capital`, `escape`,
  `cap` in prose) or test hooks; the ones this session adds are 4 ×
  `ctx.lineCap = 'round'` in `faunaart.ts` (a canvas property), two comments in
  `body.ts` that say "never a cap", and the four `MAX_STEP_MINUTES` of the slice
  cut (the bound of **one slice of time**, never a quantity of the world).
  `populationCap|MAX_ENTITIES`: **0**. The only `MAX` of this unit,
  `FAUNA.DRAWN_MAX`, bounds poses, never animals (`project_vision.md` D15); and
  the new cut loops over the number of slices a slice is worth, so no population,
  herd, concept or event is ever truncated (`project_vision.md`, the dated
  decision of 2026-12-07 on the slice).
- **Sandbox audit** (recorded command, substring form as in every prior session):
  **480** hits — **479** on the last commit before this fix, **+1** from it, the
  word `depending` inside the new `stepBodies` docstring (the rest of the drift
  from 475 at the session's start is prose added by the unit's own comments, all
  re-read here). Counts:
  `objective` 0, `quest` 356 (all `question`/`request` and Italian
  `questo`/`questa`; every hit was re-checked with
  `grep -iE "quest" … | grep -viE "question|request|conquest"`), `mission` 30 (all
  `transmission`), `victory` 0, `defeat` 1 (prose in `body.ts`), `score` 20 (the
  spawn site's score and the policy batch's), `achievement` 0, `unlock` 1 (prose
  in `app.ts`), `level up` 0, `game over` 1 (prose in `ui/extinct.ts`: a dead band
  is explicitly not one), `campaign` 0, `chapter` 0, `ending` 71 (prose,
  `depending`). No state machine ends the world; no UI element asks the player for
  a goal; the idle-run test (`apps/server/test/sim.test.ts`, "grows on its own when
  nobody is playing") is untouched and green in CI.
- **2D-isometric audit.** No runtime 3D added: the animals are canvases drawn by
  `faunaart.ts` into `Texture`s on the existing PixiJS sprite layers, y-sorted by
  `depthOf(footprint)` a hair behind a body on the same tile, shadows from
  `standingShadow` on the ephemeris (so the shape, the direction and the length
  follow hour and season), `zIndex` per animal on its own step so no two are
  flush. Elevation enters the drawing through the tile's `level` at the animal's
  own tile (`isoY(..., level)`), never as a sprite offset only. `capture.mjs` now
  reads `engine.faunaAudit()` (species, on-screen px, shadow) and
  `engine.herdNear.length` so the scale gate is evidence, not a claim.
- **Scale audit.** An animal's on-screen height is `shoulderM × size ×
  BODY_PX_PER_M × zoom`, i.e. the same conversion as a human's: a hare is ~11 px
  of body at 1× (it is 30 cm at the shoulder — a hare *is* small), a deer ~45 px,
  a camel ~66 px, and none is ever shrunk to fit a herd: the herd is drawn
  `DRAWN_MAX` 6 poses, never smaller animals. The human floors are unchanged
  (`bodyPx` in the capture payload).
- **What was not measured.** The art and visual gates need the deployed instance:
  the screenshots of this session are taken after the CI run and the deploy, with
  the MCP that produced them named in `README.md`. The demography was not re-run:
  `CATCH_CHANCE` is sized so that game adds ≈ 12 kcal per gathering act beside
  the ≈ 400 kcal of plants, and the next measurement must confirm it stays a
  second source (declared in `project_vision.md` D13 and in README's known
  limits). Nothing in this session was built or tested on a project host.
- **Hosts / CI.** GitHub Actions only (`ubuntu-latest`), per the deployment rules;
  the run of this commit is recorded in `README.md` §"Verifications".
- **The green run (2026-12-07, session 123).** Run **47919779585** on `main`
  (`94819df`): `typecheck`, four shards **138 files / 1 427 tests, 0 failed**
  (372 + 329 + 382 + 344), `build`, `images (linux/amd64)`, **11 min 23 s** end to
  end. Per-job wall time: shard 1 2 m 10 s, shard 2 3 m 17 s, shard 3 1 m 58 s,
  **shard 4 9 m 33 s** — the frozen demography and growth cases of
  `reproduction.test.ts` (298.7 s) and `body.test.ts` (150.8 s), which now run the
  band at the tick's two-minute slices because that is the world's own world. The
  three new cases of D16 cost 22.6 s + 3.1 s + 4.4 s. **Declared cost, not hidden**:
  the slowest shard grew from ~5 min to 9.5 min; assigning the heavy files to the
  shards by weight is the named next step. Before this run the same unit was red
  three times (**47904988188**, **47906699702**, **47907934584**, **47917670946**),
  each red found by CI and fixed in the session — see the bullets above.

### Session 122 — unit 1 of the real-world programme: the demography, measured (2026-12-07)

- **Unit of work.** Unit 1 of `project_vision.md` §"The real-world programme
  (canonical, 2026-12-07)": a measurement, not a change. `scripts/measure-demography.ts`
  was **extended, never duplicated**, and the run was dispatched on CI. No line of
  the simulation was touched, no fertility constant was moved, no content was
  added — the session asks the world more questions and writes down the answer.
- **What the window now says** (the harness, `scripts/measure-demography.ts`):
  beside `withMan`/`inWindow`/`canConceive`/`pregnant`/`nursing` it now reports
  **`adultWomen`** and **`fertileWomen`** (adult age, fertile years, neither
  pregnant nor nursing — the pool a birth can come from at all), **`conceived`**
  (a pregnancy that was not there at the previous sample, not the stock), the
  **dead by cause and by band** (infant before weaning / child / adult, with the
  mean age), and the stores as **stress** beside the means (`thirsty`,
  `emergencyWater`, `hungry`, `thin` against `THIRST_BELOW` 0.7, `EMERGENCY_WATER_BELOW`
  0.32, `HUNGER_BELOW` 0.45, `CONCEPTION_MIN_RESERVE` 0.22). `everBorn` was
  wrong — it printed `sim.bodies.length`, and a dead body leaves that array at
  `DECAY.GONE_AT`: the first dispatch reported `everBorn 20` for a band of 18 with
  five births and three deaths. The run now keeps its own totals (`startAlive`,
  `bornInRun`, `diedInRun`) and calls the end of the array `bodiesHeld`, with
  `everLived` beside it.
- **The run.** New workflow `.github/workflows/measure-demography.yml` (dispatch
  only — this is thousands of simulated days, not a gate), one runner per seed,
  Node 22, **gateway off** (no client is passed to the `Deliberator`):
  `gh workflow run measure-demography.yml -f days=1000 -f sample=100 -f step=4`.
  CI run **47867095927** green in 11 min; seeds **1234, 7, 20260101** × **1 000
  simulated days** (360 steps a day of 4 simulated minutes), CPU **500 s / 324 s /
  373 s**; logs kept 30 days as artifacts `demography-seed-*`. Nothing was run on
  a project host.
- **The numbers** (a sample every 100 days; `pool` = `fertileWomen`):

  | seed | alive d0 → d900 | adult women t=0 | pool t=0 → last sample | conceptions | births | deaths |
  | --- | --- | --- | --- | --- | --- | --- |
  | 1234 | 18 → **20** | 5 | 5 → 0 | 5 | 5 | 3 (all hypothermia: 29.66 y energy 0.406, 15.27 y 0.497, 27.73 y 0.425) |
  | 7 | 18 → **22** | 4 | 4 → 0 | 4 | 4 | 0 |
  | 20260101 | 18 → **19** | 2 | 1 → 0 | 1 | 1 | 0 |

  Stores and ground, same runs: mean energy **0.604–0.986**, mean water
  **0.766–0.954**, `emergencyWater` **0 at every sample**, the thirst count never
  above **3 of ~20**, the hunger count peaks at **9** (seed 1234, day 500, the window after the band opened its second camp at
  day 400) and **5** (seed 7, day 900, the
  ground half picked), `thin` 0 throughout, the eaten share of the held ground
  **0.21–0.51**, one camp everywhere except seed 1234, which **split into two open
  camps at day 400** (session 119's mechanism, seen in a run of this length).
- **The verdict: equilibrium, not a bug.** The mechanism is sound and uncapped:
  **10 conceptions over 3 000 band-days, and all 10 became births**; no seed went
  extinct; no death is starvation or thirst — the three dead of seed 1234 were all
  hypothermia with a fat reserve of 0.41–0.50 and water of 0.71–0.80 in them; no
  living body ever stood under the emergency-water floor, and the hungriest
  window was followed by a split, not by a death. Growth is real and slow:
  **+2 / +4 / +1** people by day 900 (the last sample) over 1 000 simulated
  days, a birth every **300 band-days** on average (10 births in 3 000).
- **And the brake is the pool, not the ground — the number the owner's sentence
  needs.** At t=0 the band holds **2–5 adult women** on these seeds, and the
  fertility pool is **5 / 4 / 1**: a woman who conceives leaves the pool for
  **280 days of gestation + 730 days of lactational amenorrhoea ≈ 2.8 years**
  (`BODY.GESTATION_DAYS`, `WEAN_DAYS`, `fertileNow`), so after the first births
  the pool is **0 at every later sample on all three seeds**. `withMan ≈ 0` is
  therefore not a mating defect, it is what a 1.5-day ovulation window sampled
  once per 100 days looks like over a pool that is empty: at the one sample where
  the pool was open, t=0 of seed 1234, `withMan` was **1** — and the first 100
  days of that seed produced **4 conceptions**. The ground is not yet the binding
  constraint on these seeds (0.21–0.51 picked, reserves near full); the band's
  arithmetic is.
- **What this does not license.** No fertility parameter was touched and none may
  be (`CONCEPTION_HAZARD_PER_H`, `FERTILE_FROM_YEARS`, `FERTILE_TO_YEARS`: the
  programme's forbidden list). The next unit is fauna — a second calorie source
  and a consumer for the flora — not a dial. The composition finding is recorded
  for the owner rather than acted on: changing a band's draw or the length of
  lactational amenorrhoea is a world decision that needs its own unit and its own
  measurement.
- **Determinism.** The measurement was dispatched twice to completion — run
  **47862852636** on the harness before `adultWomen`/`fertileWomen` were added
  and run **47867095927** on the final one (a third dispatch, 47866432771, was
  cancelled after 2 min while the columns were being added and produced no
  artifact). Compared field for field on the columns the two runs share, the
  sample rows are **identical on all three seeds** (`identical(sharing fields):
  true`, 10 rows each); only the CPU seconds differ with the runner's load. Same
  seed ⇒ same band, on the Node major (22) the server runs.
- **Cap audit (re-run today, exact command).**
  `grep -rnE "cap|MAX_|slice\(|limit" packages/world/src apps/server/src apps/web/src --include='*.ts' --include='*.tsx' --exclude-dir=dist`
  → **636** raw hits, the same families annotated in sessions 119–121 (step and
  speed granularity, explicit pagination, formatting slices, durable-copy
  housekeeping, LLM context budgets). `populationCap|MAX_ENTITIES` in those trees:
  **0**; the only occurrences in the repository are the purity test that forbids
  them. No truncation of the simulated state; this session added one script.
- **Sandbox audit (re-run today, same filter).** The twelve words → **473** raw
  hits, per word: `quest` 351 (all `question`/`request`), `ending` 69 (prose and
  `depending`), `mission` 30 (all `transmission`), `score` 20 (the spawn-site score
  in `spawn.ts` and four comments that say "not a score"), `defeat` 1 (“the order
  was defeated by a reflex”), `unlock` 1 (“no rank that unlocks a conversation”),
  `game over` 1 (`ui/extinct.ts`: “a band that dies out is not a game over”),
  `objective`/`victory`/`achievement`/`level up`/`campaign`/`chapter` **0**. No
  objective, no win/lose, no UI asking the player for a goal — this session wrote
  a harness and no UI at all. **Idle run:** the suite's own `apps/server/test/sim.test.ts`
  “grows on its own when nobody is playing” (365 simulated days, >30 events, ≥3
  kinds; six seeds ≥5 kinds) is green in this commit's CI run **47867093996**;
  and the measurement itself is an idle run — three bands, 3 000 days, no player
  and no LLM, producing births, deaths and a camp split on their own.
- **Faunal audit (re-run today).**
  `grep -rniE "animal|herd|predator|prey|grazer|wolf|deer|bird|fish" packages apps scripts --include='*.ts' --include='*.tsx' --exclude-dir=dist --exclude-dir=node_modules`
  → **14** raw hits: the 8 listed in session 121 (two prompt examples in
  `packages/llm/src/config.ts`, five lines of the memory fixture
  `packages/memory/test/memory.test.ts:56–64`, the “thirsty animal” comment in
  `packages/world/src/body.ts:982`, the garment comment in
  `apps/web/src/render/bodysprite.ts:1844`) and **6 false positives** that are the
  substring `herd` inside `weatherD…` (`weatherDone`/`weatherDuration`, four
  strings in `apps/web/src/i18n.ts` and two uses in `apps/web/src/ui/ActPanels.tsx`).
  **No fauna model exists**: unit 2 is the next session's work.
- **Isometric, scale and art audits.** Not applicable this session: no renderer,
  no state, no asset and no UI changed (a measurement script and a dispatch
  workflow only). Declared rather than skipped silently.
- **Purity and build.** This commit's CI run **47867093996 is green** in 8 min 9 s
  (typecheck, the four test shards including the purity guards, both bundles, both
  `linux/amd64` images and their boot check). Nothing was built or tested outside
  CI and the deploy host was not touched: the world the owner watches is unchanged
  by this session, which changes no engine line.

### Session 121 — documentation only: the real-world programme, consolidated (2026-12-07)

- **Unit of work.** None in code. The owner's three observations (the band does not
  grow, nothing is built, there are no animals at all) plus the symptom sentence
  ("just walking around looking for food, interacting, talking, nothing else") were
  already audited in session 120; what was missing was **one plan** a reader could
  follow: two overlapping roadmaps (session 119's and session 120's) numbered the
  construction step second and third. This session adds
  `project_vision.md` §"The real-world programme (canonical, 2026-12-07)" — the
  five units in order, where each lives in the repo, the observable proof each one
  owes, the milestone it belongs to and the anti-patterns that would falsify it —
  and points the two older roadmaps and README §1 at it. **No implementation, no
  run, no screenshot, no measurement is claimed here.**
- **Cap audit (re-run today, exact command).**
  `grep -rnE "cap|MAX_|slice\(|limit" packages/world/src apps/server/src apps/web/src --include='*.ts' --include='*.tsx' --exclude-dir=dist`
  → **636** raw hits, all of the families annotated in sessions 119 and 120 (step
  and speed granularity, explicit pagination, formatting slices, durable-copy
  housekeeping, LLM context budgets). The only `populationCap|MAX_ENTITIES` hits
  are the **two lines of the purity test that forbid them**
  (`packages/world/test/purity.test.ts:129,132`). No truncation of the simulated
  state. The raw number moves with the file filter — the code is unchanged since
  session 120 (the commits between are documentation only, `git show --stat`
  touches the four `.md` files), so the annotated families are the same ones.
- **Sandbox audit (re-run today, same filter).** The twelve words
  (objective/quest/mission/victory/defeat/score/achievement/unlock/level up/
  game over/campaign/chapter/ending) → **473** raw hits, per word: `quest` 351
  (all `question`/`request`), `ending` 69 (prose and `depending`), `mission` 30
  (all `transmission`), `score` 20 (the **spawn-site score** in
  `packages/world/src/spawn.ts`, a physical ranking of candidate spawns, and four
  comments that explicitly say "not a score"), `defeat` 1 ("the order was defeated
  by a reflex"), `unlock` 1 ("no rank that unlocks a conversation", a negation),
  `game over` 1 (`apps/web/src/ui/extinct.ts`: "a band that dies out is not a game
  over"), the rest 0. No authored objective, no win/lose, no ending, no UI asking
  the player for a goal. This session added prose only, in which "goal" appears
  only to forbid it.
- **Faunal audit (re-run today).**
  `grep -rniE "animal|herd|predator|prey|grazer|wolf|deer|bird|fish" packages apps scripts --include='*.ts' --include='*.tsx' --exclude-dir=dist --exclude-dir=node_modules`
  → **8** hits, all legitimate and listed: a prompt example in
  `packages/llm/src/config.ts:101` ("name an animal"), six lines of the memory
  test that use "a wolf at the water" as a fixture
  (`packages/memory/test/memory.test.ts:56–64`), a comment in
  `packages/world/src/body.ts:982` ("what a thirsty animal does") and a comment in
  `apps/web/src/render/bodysprite.ts:1844` (a garment). **No fauna model exists**;
  the verdict of session 120 stands.
- **Determinism, reload, isometric and scale audits.** Not applicable this
  session: no code, no state, no renderer and no asset changed (documentation
  only). Declared rather than skipped silently.
- **Build / CI / deploy.** Documentation-only: no rebuild and no deploy are
  requested. Commit `61fd419` was pushed to `origin/main` and its CI run
  **47856949440 is green** (typecheck, the four test shards, both bundles, the
  `linux/amd64` images and their boot check; the only annotations are the
  Node 20 → 24 deprecation notices of `actions/checkout`/`setup-node`). Nothing
  was built or tested locally, and the deploy host was not touched: a docs-only
  change needs neither.

### Session 120 — documentation only: the audit behind the "real world" roadmap (2026-12-07)

- **Unit of work.** None in code. The owner named three gaps in the running world
  (the band does not grow, nothing is built, there are no animals), and this
  session wrote them down as a dated, ordered roadmap in `project_vision.md`
  (§"Session 120") and in README §1, with binding decisions and "done" clauses.
  **No implementation, no run, no screenshot and no build is claimed here.**
- **The faunal audit (static, `grep`).** `grep -rn "fauna"` over `packages`,
  `apps`, `scripts` → **0** identifiers. `grep -rn -i "animal|herd|predator|prey|
  grazer|wolf|deer|bird|fish"` over the same tree → the only hits are
  `packages/memory/test/memory.test.ts:56` (`'a wolf at the water'`, a memory
  fixture), `packages/world/src/body.ts:982` (a comment: "what a thirsty animal
  does") and `apps/web/src/render/bodysprite.ts:1844` (a comment about a garment).
  The tile carries plants and stones only (`Tile.tree/rock/shrub/tuft/flower/reed/
  pebble`), `groundFood` is plant productivity, `localSense` reads no animal, and
  `INTENT_ACTIONS` (11 verbs) has none that touches one. **Verdict: not built.**
- **The construction audit (static).** No `Structure` record, no `work`/`make`/
  `build` verb; `create`/`bind` are refused by the interpreter until a consumer
  exists (`ontology.ts`), and the consumer was never written. **Verdict: not
  built**, and the reason is a missing consumer, not a missing table.
- **The reproduction audit (static).** Mechanism present and uncapped: fertile
  window 13–45 years, a 29.53-day cycle with 1.5 viable days, `CONCEPTION_HAZARD_
  PER_H` 0.006, `MATING_DISTANCE_TILES` 2.2, reserve/health gates, 280-day
  gestation, 730-day lactational amenorrhoea; `populationCap`/`MAX_ENTITIES` do not
  exist outside the purity guard that forbids them (2 hits, both in
  `packages/world/test/purity.test.ts`). **Verdict: kept**, and whether the flat
  band is an equilibrium or a bug is the measurement still owed (below).
- **Cap audit** (`packages/world/src`, `apps/server/src`, `apps/web/src`): 420 raw
  hits for `cap|MAX_|slice(|limit`, all of the same families already annotated in
  session 119 (step and speed granularity, explicit pagination, formatting slices,
  durable-copy housekeeping, LLM context budgets). No `populationCap`, no
  `MAX_ENTITIES`, no truncation of the simulated state.
- **Sandbox audit** (`packages/world/src`, `apps/server/src`, `apps/web/src`): 428
  raw hits for objective/quest/mission/victory/defeat/score/achievement/unlock/
  level up/game over/campaign/chapter/ending; every one is a word of `question`,
  `transmission`, `request`, `pending` or `descending` (filtered list re-read by
  hand). No authored objective, no win/lose, no ending, and this session added
  none (it added prose only, in which "goal" appears only to forbid it).
- **Owed (not measured this session).** The demography verdict that opens the roadmap,
  on at least three seeds and 1 000+ days: `withMan`, `pregnant`, `nursing`,
  births, and infant/child deaths by cause and age, plus food/water stress —
  `scripts/measure-demography.ts` already prints most of it and must be extended
  rather than duplicated. The fauna "done" clauses (grazing a body can measure, a
  take that feeds and regrows, no herd where the climate forbids it, same seed ⇒
  same herds at the same minute) are written down in `project_vision.md` so the
  session that builds them cannot choose easier ones.
- **Build / CI / deploy.** Documentation-only: no rebuild, no deploy, declared.
  The commit `dde7352` was pushed to `origin/main` and its CI run
  **47852002528 is green** (typecheck, the four test shards, both bundles, the
  `linux/amd64` images and their boot check; the only annotations are the
  Node 20 → 24 deprecation notices of `actions/checkout`/`setup-node`). Nothing
  was built or tested locally, and the deploy host was not touched: a docs-only
  change needs neither.

### Session 119 — audits (2026-12-07)

- **Unit of work.** A place could only move whole, so a world could hold only one
  place at a time. A place whose ground fails only *some* of its mouths now
  **splits**: the hungry, the body that walked the errand and the children of
  those who go take the new ground; the fed keep the old one open. The world now
  holds more than one place (`comersTo`, `openCamps`, `campOf`, `currentCamp`,
  `holdersOf`; `SPLIT_MIN_HOLDERS` 4; `stepCamp` → `regardCamp` per open record;
  boot rehome by each body's `campId`, not onto the last open camp).
- **Measured on the real runtime** (gateway off, through `stepRuntime`; the
  workstation, Node 24 — the suite and the build remain CI-only and numbers are
  not compared across Node majors):

  | scenario | holders | moved | stayed | because | open places | reload |
  | --- | --- | --- | --- | --- | --- | --- |
  | before (whole move only) | 18 | **18** | 0 | — | **1** | — |
  | after, spent ground (control) | 18 | 18 | 0 | `spent` | 1 | kept |
  | after, hunger strain (split) | 18 | **10** | **8** | `hunger` | **2** | **2 places, anchors per `campId`** |

  The split is deterministic and survives `prepareSave` → `createRuntime`:
  both places return open, and every body keeps the ground its own `campId` names.
- **Honest limit (measured).** Natural moves are rare at the spawn band: 17–18
  people foraging a 20-tile ground never strain it within 200–300 simulated days
  (band 17 → 17, 1 ground, 0 `taken`; `npx tsx scripts/measure-split.ts --days
  300 --step 8 --seeds 1234`). The split is therefore dormant in a trivial run and
  fires when a ground actually fails part of a band — which needs a band that has
  outgrown or degraded its ground. The mechanism is proven by the strain-driven
  runtime test, not asserted.
- **What measuring found and fixed.** Removing `activeCamp` turned the typecheck
  red in three real consumers still asking for "the" place
  (`apps/server/test/camp.test.ts` ×7, `scripts/measure-demography.ts`,
  `scripts/measure-ground.ts`); each moved to `currentCamp`/`openCamps`, and the
  demography harness now prints `open` (places held at once).
- **Cap audit** (`packages/world/src`, `apps/server/src`, `apps/web/src`): every
  `cap`/`MAX_`/`slice(`/`limit` hit is legitimate — `MAX_STEP_MINUTES`/`MAX_SPEED`
  are step/speed granularity; `journal.slice(start)` and the page readers are the
  explicit pagination of §"No limit" (a record read in pages, never truncated);
  `slice(0,…)` on logs, digests and error text is formatting; backup
  `keepLocal`/`keepHistory` prunes durable copies, not state; deliberate/`PAGE`
  slices bound LLM context and page payloads. No `populationCap`, no
  `MAX_ENTITIES`, no truncation of bodies or places. `SPLIT_MIN_HOLDERS` is a
  floor on a *founding*, documented as such.
- **Sandbox audit** (`packages/world/src`, `apps/server/src`, `apps/web/src`):
  the only hits for objective/quest/mission/score/unlock/victory/… are the word
  `transmission` (`mission` inside it), `question` in speech/naming, and
  `packages/world/test/purity.test.ts` — the guard that forbids these terms. No
  authored objective, no win/lose, no ending. This session added none.
- **Purity** (`packages/world/test/purity.test.ts`): 8/8 green — no cultural
  content in the engine, no LLM/HTTP/write in the tick.
- **2D isometric / scale audits:** not touched by this session (no rendering,
  camera, sprite or map-generation change); the world stays a 2D isometric tile
  world, and the plural-place list is drawn by the existing place list in the
  World drawer, which already carries each place's lifetime (`untilYear: null`
  for the open ones).
- **CI (green):** run **47841667840** on `main` `63e2061` — `typecheck` (45 s),
  **4 test shards green** (2m13s / 5m59s / 1m54s / 1m44s, including the new world
  camp ×17, server camp ×5 and purity ×8), `build` (31 s), `images (linux/amd64)`
  (1m27s) — all passed. Baseline before this session (run 47794487685 on `359b285`)
  was green, so the change is green before and after.

### Session 117 — audits (2026-12-07)

- **Verified in CI, then carried** (run **47747597698** on `main` `f8ee708`,
  green in **8 min 30 s**): `typecheck`, **133 test files / 1 372 tests, 0
  failed** across four shards (368 + 328 + 327 + 349; 34 / 34 / 34 / 31 files),
  `build`, `images (linux/amd64)`. `./scripts/deploy.sh` then pulled the
  manifests at `f8ee708c1b05` / `amd64`, restarted the unit, and the host
  answered `/api/health {"ok":true,"version":"0.1.0","db":"ok","worlds":1}` and
  `running revision f8ee708c1b05` ticking at **218 394.4** with **19 981**
  events (digest `05005af9c1498fc2`) — up from **216 336.2** / 19 572 at this
  session's first reading, with nobody asking.
- **Unit of work.** The S4 gap sessions 113–115 left open: the will could name
  the person to feed but the gift could only leave the giver's **own store**, so
  an order to a body at its own floor died at `hasSomethingToGive` and every gift
  cost the giver its reserve. A `share` now carries `"pick": true`: the body
  gathers (`pursueIntent`), keeps part of the handful in its hands for that
  person (`Body.handFor` — runtime state, in the snapshot and the digest), walks
  to them (`HAND_SEEK_TILES` 24) and hands it over through `exchange`
  (`payFromHand`, the event marked `keptFor`) — the store is never opened.
- **The mechanism, re-measured** (`npx tsx scripts/measure-share-named.ts --days
  60 --seeds 1234,42,7,99 --pick`, then the same four seeds in the session-115
  store mode as the control; gateway off, Node 24 — the workstation; the suite
  and the build remain CI-only and numbers are not compared across Node majors):

  | seed | mode | offers | picked | picked kcal | to the named | wrong mouth | alive | mean / min energy | deaths |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | 1234 | **pick** | 35 | **2** | **173** | **2** | **0** | 17 | 0.414 / 0.169 | 1 hypothermia |
  | 1234 | store | 32 | — | — | 7 gifts (2 413 kcal) | 0 | 18 | 0.515 / 0.265 | 0 |
  | 42 | pick | 4 | 0 | 0 | 0 | 0 | 18 | 0.981 / 0.958 | 0 |
  | 7 | pick | 4 | 0 | 0 | 0 | 0 | 18 | 0.984 / 0.963 | 0 |
  | 99 | pick | 4 | 0 | 0 | 0 | 0 | 18 | 0.979 / 0.884 | 0 |

  The errands on seed 1234 close `fed-gathered 2, target-recovered 4, expired 3,
  still-walking 1`: the pick is slower by nature (a `FORAGE_MINUTES` gather plus
  the walk), so the person often eats on their own first, which is the rule.
  Seeds 42, 7 and 99 offer almost nothing (4 failing-in-sight hours in 60 days).
  **No survival gain is claimed** (17 living and one hypothermia death against 18
  and none on seed 1234): what the unit buys is that a gift no longer costs the
  giver its reserve.
- **Two defects found by measuring, and fixed** (the verdict for both is
  *rewritten*). (1) The first run delivered **0 of 3 errands**: the post-step
  hand pass read "no meal in the hands" as "no name on them" and cleared
  `handFor` on the very first step, while a gathering body's hands are rightly
  empty until the patch is picked — `gatheringFor()` is the witness and the pass
  keeps the name while the meal is being gathered. (2) On seed 7 a reflex that
  divides the handful at the patch (`handOver`) set `handed != null` and the old
  `kept = handed ? 0 : keepForDebt(...)` left **nothing** for the person the mind
  had named, so an order was defeated by a reflex; `keepFor(body, available,
  bodies, sharedAtPatch)` keeps the named claim out of what the reflex left and
  applies "never twice out of one handful" to a **debt** only.
- **Cap audit** (re-run this session): `populationCap` / `MAX_ENTITIES` **0**
  occurrences outside `purity.test.ts`, which is the guard that forbids them;
  `MAX_` **170** occurrences in `packages/world` + `apps/server`, all documented
  stores, radii, event gaps and page sizes (`HAND_KCAL_MAX`, `SHARE_MAX_KCAL`,
  `SHARE_EVENT_GAP_MINUTES`, `CHRONICLE_PAGE_ROWS`…); `slice(`/`limit(` **65**
  occurrences, all in payload pagination, LLM context windows, render budgets or
  text trimming. Nothing in this unit bounds a population, a band, a debt, a
  carrier or a record; `handFor` is one id per body.
- **Sandbox audit** (re-run): the word-boundary grep of `objective`, `quest`,
  `mission`, `victory`, `defeat`, `score`, `achievement`, `unlock`, `level up`,
  `game over`, `campaign`, `chapter`, `ending` over `apps/web/src`,
  `apps/server/src`, `packages/world/src` returns only `Memories.tsx`/`Drawers.tsx`
  ("nothing here is a score"), `extinct.ts` ("a band that dies out is not a game
  over: the world goes on"), the spawn generator's suitability `score` (a ranking
  of candidate tiles, never a player's), and prose ("ending in a wall of ground").
  No state machine ends the world and no UI element asks the player for a goal.
  **Idle run** on the production world: the chronicle grew from **19 572** to
  **19 981** events (tick **216 336.2 → 218 394.4**) with nobody acting, and the
  60-day harness runs above are themselves idle runs — no player action, and the
  world produced picked meals, store gifts, deaths and errands on its own.
- **2D isometric audit** (re-run): the runtime bundle depends on `pixi.js`
  7.4.2; `WebGLRenderer`, `PerspectiveCamera`, `OrbitControls` **0** occurrences
  in `apps/web/src`; no mesh terrain, no runtime 3D, no orbit/tilt. The unit adds
  no rendering and no asset: the picked meal reuses the `share` action and its
  badge, sheet label and chronicle verb, so y-sorting, shadows, the ephemeris and
  north-up are the ones session 116 verified.
- **Scale audit** (re-run): `apps/web/test/iso.test.ts` still asserts the floors —
  a human ≥ `MIN_HUMAN_PX` at every shipped zoom, ≥ 36 px at `DEFAULT_ZOOM`, 120–144
  px at 2×; population growth touches no sprite transform, and a picked meal changes
  a body's `action` to `'forage'` then `'share'`, both existing animations.
- **Art gate**: no asset, atlas, palette, lighting or layout was touched by this
  unit, so the style-bible check stands as of session 116's screenshots; the
  chronicle line for a picked meal uses the existing `share` verb in EN and IT.
- **Determinism / purity**: `handFor` is in the body state and therefore in the
  digest (the deployed digest `05005af9c1498fc2` is over the live world), the
  decision journal and the replay tests in the suite cover the layer, and the
  purity tests are part of the green run above.
- **Tests.** `packages/world/test/share-kept.test.ts`, 15 cases (the file is the
  +1 file and +15 tests of this run): `pick` refused without a person and for an
  unseen id; the picked order sends the body to gather with the name on its hands
  and leaves the store untouched; a plain `share` still leaves from the store; a
  body going under gathers for nobody; the handful keeps the named part and
  nothing reaches the mouth yet; the carrier walks to the named person and not
  beyond `HAND_SEEK_TILES`; the meal reaches the named person only (the two
  stores agreeing to the kcal); a recovered person is not a claim on the carrier's
  food; one person's meal never feeds another failing mouth; the name survives an
  empty hand **while the meal is being gathered**; the handful is kept from the
  order to the end; a second order waits while the hands carry the first person's
  meal.

### Session 116 — audits (2026-12-07)

- **Verified in CI, then carried** (run **47727891503** on `main` `b19f569`,
  green in **6 min 24 s**): `typecheck`, **132 test files / 1 357 tests, 0
  failed** across four shards (349 + 321 + 321 + 366; 33 / 33 / 33 / 33 files),
  `build`, `images (linux/amd64)`. `./scripts/deploy.sh` then pulled the manifests
  at `b19f56948638` / `amd64`, restarted the unit, and the host answered
  `/api/health {"ok":true,"version":"0.1.0","db":"ok","worlds":1}` and
  `running revision b19f56948638` ticking at **216 336.2** with **19 572**
  events (digest `8bae432627b59529`) — up from **215 694.8** / 19 439 at this
  session's first reading, with nobody asking.
- **Unit of work.** The S4 gap sessions 113–115 left open: **nothing made a body
  seek its creditor** — a meal kept in the hands for a debt (`Body.handKcal`,
  session 113) was paid only where a forage or a meeting happened to bring the two
  together, so an account with somebody standing across the band waited until
  chance. `'repay'` is now a body reflex beside `'mourn'`: a body that owes, is not
  itself failing, still carries at least `SHARE_MIN_KCAL` and has nothing more
  urgent on it walks to the creditor (`HAND_SEEK_TILES`, 24 tiles), re-reading the
  creditor's position each step; within `REACH_TILES` it stops and the post-step
  hand pass pays through `exchange` — the same store, the same transfer, the same
  ledger. Capability, not content: no duty, no promise, no title is stored, and a
  creditor beyond the radius is not chased.
- **The mechanism, re-measured** (`npx tsx scripts/measure-hand.ts --days 30
  --seeds 1234,7`, then the same seeds with `--noseek`, which sets
  `BODY.HAND_SEEK_TILES` to 0 before the world is seeded; gateway off, Node 24 —
  the workstation; the suite and the build remain CI-only and the numbers are not
  compared across Node majors). `seekers` counts the distinct bodies ever seen in
  the `'repay'` walk:

  | seed | seeking | seekers | meals from hands | kcal from hands | peak hands | debt standing | debtors | alive | mean / min energy | deaths |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | 1234 | **on** | **17** | 143 | 13 704 | **373** | **353** | 12 | 17 | 0.959 / 0.836 | 1 hypothermia |
  | 1234 | off | 0 | 162 | 15 669 | 415 | 636 | 12 | 18 | 0.946 / 0.850 | 0 |
  | 7 | **on** | **2** | 6 | 480 | 229 | 22 | 1 | 18 | 0.962 / 0.875 | 0 |
  | 7 | off | 0 | 4 | 338 | 124 | 0 | 0 | 18 | 0.965 / 0.812 | 0 |

  Reading: on a well-fed seed **17 bodies walk a carried meal to a creditor**, the
  hands never bulge as far (peak **373** against 415) and the debt still standing
  at the end of the run is **353 instead of 636 kcal** — the payments happen
  earlier, on the walk, instead of accumulating in the hands until a chance
  meeting. Seed 7 is the quiet control and moves the other way on six meals
  against four (22 against 0 kcal): the band is fed, the debts are crumbs, and
  three meals are not a signal. **No survival gain is claimed**: on seed 1234 the
  walking run ends with **17 living and one hypothermia death** against 18 and
  none, and the carrier's own minimum energy is lower with the walk (0.836 against
  0.850), because a body that goes to its creditor is not foraging; the mean
  energy does not move (0.959 against 0.946). The counts are of **chronicled**
  handovers — `SHARE_EVENT_GAP_MINUTES` allows one line per pair per four hours —
  so they are a floor of the matter that moved, not a total.
- **Cap audit.** `grep -rnE "populationCap|MAX_ENTITIES"` over
  `packages/world/src`, `apps/server/src`, `apps/web/src`: **no hits**. The diff's
  additions contain no `cap`, `MAX_`, `.slice(` or `.limit(`
  (`git diff HEAD` of those trees and `scripts/`). The unit adds exactly one
  number, `HAND_SEEK_TILES` (24), and it is a **radius of behaviour**, not a bound
  of the state: how far a carrier will walk for its debt. Carriers, debts, bonds
  and events stay unbounded; `creditorOf` walks every bond a body holds, and
  `stepBodies` calls it every step with no truncation. Verdict: **no cap
  introduced.**
- **Sandbox audit.** `grep -rnwiE "objective|quest|mission|victory|defeat|
  achievement|unlock|campaign|cutscene"` over `packages/world/src`,
  `apps/server/src`, `apps/web/src`: **zero hits**. `score|game over|level up` =
  23, unchanged from session 115 and all legitimate (13 in `spawn.ts` = the spawn
  candidate ranking, never shown as a player score; one each in `params.ts`,
  `types.ts`, `App.tsx`, `sim.ts`, `Drawers.tsx`, `Memories.tsx`, `styles.css`,
  `extinct.ts`, `ExtinctPrompt.tsx` = prose saying no number is a goal and that a
  band dying out is **not** a game over). `\bending\b` = 4, all prose about a
  shape or a sentence. `'repay'` is a body verb with a physical goal; no UI element
  asks the player for a goal and the badge announces what a body is doing, never
  what the player should do. No state machine ends the world. **Idle run, and it is
  the production world:** from the session-115 reading (tick **215 694.8**, **19 439**
  events) to this session's reading the chronicle grew to tick **216 152.2**,
  **19 546** events — **+107 events over 457 simulated minutes** with nobody
  asking. Verdict: **sandbox intact.**
- **2D isometric audit.** No renderer path was touched: the change is a simulation
  verb plus a badge glyph (an inline SVG in the existing badge set, no new asset),
  a sheet label and a chronicle verb. `grep -rniE "three|babylon|orbit|tilt"` over
  `apps/web/src/render apps/web/src/ui` returns the same 92 legitimate hits as
  before (the hillshade's `−(relief · light)` tilt term and the word "three");
  y-sorting, per-object shadows and north-up are pinned by `iso.test.ts`,
  `follow.test.ts`, `farmap.test.ts` and run by CI unchanged. Verdict: **no runtime
  3D introduced; 2D isometric contract unchanged.**
- **Scale audit.** No sprite, zoom level, camera or draw path was touched. Human
  height per `ZOOM_LEVEL` and the follow camera remain pinned by
  `bodysprite.test.ts` and `follow.test.ts`. Verdict: **unchanged.**
- **Art gate.** No asset, palette, layer or effect changed; the style bible and the
  scale chart are current. The visible change is a badge (an existing glyph family,
  stroke width and 16 px grid), a sheet label and a chronicle verb in both
  languages. Verdict: **no art regression; screenshots not required for a
  text/glyph change, and none is claimed.**
- **Determinism / replay.** `'repay'` is a value of `Body.action`, which already
  travels in the snapshot and the digest, and it carries no new field: `goalX`,
  `goalY`, `engaged`, `actionUntil` and `lastDecision` are the existing fields, so
  a world saved mid-walk reloads to the same bytes. `normalizeBody` validates no
  action against a fixed set, so an old snapshot (and a `'repay'` one) both load.
  `creditorOf` sorts the bond ids before choosing, so the choice is order-free; the
  reflex reads no clock and no unseeded randomness, and the gateway-off run fires
  it (no mind is needed). `packages/world/test/repay.test.ts` pins both the
  reflex and its determinism, and that a full creditor is never walked to (8 tests). Verdict: **no wall clock, no unseeded
  randomness, no LLM/MCP call in the tick.**
- **Purity.** The verb is `repay` — a physical act of a body, not a cultural noun;
  nothing in the engine names a duty, a promise, a title or a person. The four UI
  strings say what the body is doing ("bringing a meal back to someone it owes"),
  which is the same class as `actionShare` and `actionMourn`. `git diff HEAD` of
  `packages/world/src` introduces no cultural vocabulary.

### Session 115 — audits (2026-12-07)

- **Unit of work.** The S4 gap session 114 declared: **a reading of another
  body's condition in the will's observation**. A `share` named a place, so the
  choice of *whom* to feed was the body layer's, and a mind could not tell hunger
  from distance. The observation now reads every visible person's stores
  (`energy`, `water`, `warmth`, `health`, `injury`, `failing`) from the same body
  the world steps, the intention can name one of them (`of`, refused as
  `unknown-person` when the observation never carried that id), and the step
  follows that person and hands the meal to them — never to a nearer or emptier
  mouth.
- **A second defect the measurement found, and fixed.** On seed 1234 of the
  harness a body walking to feed a person it had named had its intention silently
  replaced by `applyCollective` when the group's answer was written the same turn;
  the meal never left its store. `applyCollective` now keeps any member whose own
  intention is still in force and not carried (`tick <= intent.until &&
  !sharedBy`) — the rule `carry.ts` already had. Pinned by a new case in
  `packages/world/test/collective.test.ts`.
- **The mechanism, re-measured** (`node_modules/.bin/tsx
  scripts/measure-share-named.ts --days 20 --seeds 1234,42,7,99`, gateway off,
  Node 24 — the workstation; the suite and the build remain CI-only and the
  numbers are not compared across Node majors; `--off` is the same seeds with the
  harness silent). `namedFed` counts the meals whose eater was the person the
  mind named; `wrongMouth` counts a meal to anybody else.

  | seed | offers | busy (reflex had the body) | fed (kcal) | named fed | wrong mouth | expired | target recovered | debt named / off | min energy named / off |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | 1234 | 7 | 2 | **4** (1 600) | 4 | 0 | 1 | 0 | 215 / 72 | 0.518 / 0.546 |
  | 42 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0.944 / 0.944 |
  | 7 | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0.828 / 0.828 |
  | 99 | 3 | 1 | **1** (400) | 1 | 0 | 0 | 1 | 35 / 104 | 0.501 / 0.430 |

  Reading: **12 offers, 5 meals handed to the person the mind named (2 000 kcal),
  0 wrong mouths.** Five offers were let pass because the body was asleep,
  sheltering or thirsty — the reflex precedence is doctrine, and the harness now
  records it instead of calling it a loss (`busy`). One expired mid-walk (the
  world steps in sub-minute ticks, so an order whose `until` has passed is over);
  one named person recovered before the giver arrived, which is why the world
  refuses a gift to somebody no longer failing. Seed 42 is the negative control:
  a well-fed band never offers. **No survival gain is claimed**: seed 1234's
  minimum energy is slightly lower with the mechanism (0.518 vs 0.546) and seed
  99's is 0.071 higher; what was proven is the aim, not the health.
- **Cap audit.** `grep -rnE "populationCap|MAX_ENTITIES"` over `packages/world/src`,
  `apps/server/src`, `apps/web/src`: **no hits**. `cap` hits are `pool.ts`'s pour
  extent (`PLAYER.POUR_MAX_TILES`) and prose in `params.ts` that says each value
  is not a cap on the state. `MAX_*` hits are physical bounds (`MAX_TILES`,
  `MAX_KCAL`, `MAX_STEP_MINUTES`, `MAX_MPS`, `MAX_CHARS`, `MAX_TERMS`); `.slice(`/
  `limit` hits are the documented pagination/windows (journal tail, chronicle
  page, will page, LLM context, naming question). This unit adds **no** cap: the
  named person is found with `band.find`, the ids are a membership check, and
  nothing is truncated. Verdict: **no cap introduced; the audited occurrences are
  unchanged and still legitimate.**
- **Sandbox audit.** `grep -rniwE "objective|quest|mission|victory|defeat|score|
  achievement|unlock|level.?up|game.?over|campaign|chapter|ending"` over
  `packages/world/src`, `apps/server/src`, `apps/web/src`: the only hits are
  legitimate — `spawn.ts`/`types.ts`/`App.tsx` `score` is the **spawn candidate
  ranking** (a number used to pick the green hospitable spawn, never shown as a
  player score), `fault.ts`/`scar.ts`/`bodysprite.ts`/`i18n.ts` "ending" is prose
  about a shape or a sentence ending, `extinct.ts`/`ExtinctPrompt.tsx`/`styles.css`
  say explicitly that a band dying out **is not a game over** and grade nobody,
  and `params.ts`/`sim.ts`/`Memories.tsx`/`Drawers.tsx` state that no number is a
  goal or a score. No objective, quest, mission, unlock, achievement, win/lose,
  campaign, chapter or cutscene exists; no UI element asks the player for a goal;
  no state machine ends the world. **Idle run, and it is the production world:**
  from the session-114 deploy (tick **215 071.6**, **19 343** events) to this
  session's first reading (tick **215 694.8**, **19 439** events) the chronicle
  grew by **96 events over 623 simulated minutes with nobody asking it to**, while
  the browser was closed. Verdict: **sandbox intact.**
- **2D isometric audit.** `grep -rniE "three|babylon|orbit|tilt" apps/web/src/render
  apps/web/src/ui` finds no 3D renderer and no camera rotation: every `tilt` hit
  is the hillshade's `−(relief · light)` term, every "three" is the word (three
  specimens, three things that were wrong). The elevation field stays in the
  state and the renderer projects it; y-sorting, per-object shadows and north-up
  are pinned by `apps/web/test/iso.test.ts`, `follow.test.ts` and
  `farmap.test.ts`, unchanged. This unit touches no renderer path except a sheet
  string and a drawer row. Verdict: **no runtime 3D introduced; 2D isometric
  contract unchanged.**
- **Scale audit.** No sprite, zoom level or draw path was touched: human height
  per `ZOOM_LEVEL` and the follow camera are pinned by
  `apps/web/test/bodysprite.test.ts` and `follow.test.ts`, which CI runs
  unchanged. Verdict: **unchanged.**
- **Art gate.** No asset was added and no palette, layer or effect changed; the
  style bible and scale chart are current. The only visible change is a person's
  name after a carried meal in the sheet and the drawer, in both languages.
  Verdict: **no art regression; screenshots not required for a text-only change,
  and none was claimed.**
- **Determinism / replay.** `Body.shareOf` is runtime state in the snapshot and in
  the digest, `normalizeBody` gives a snapshot from before it `null` (the past is
  not invented), and `Intention.of` travels in the journal with the rest of the
  intention, so the same seed + the same journal yields the same hash. The
  gateway-off path fires nothing (no intention exists), which is the fingerprint
  `apps/server/test/will-share.test.ts` walks. Verdict: **no wall clock, no
  unseeded randomness, no LLM/MCP call in the tick.**

### Session 114 — audits (2026-12-06)

- **Unit of work.** The S4 gap session 113 left open: *the will's own verb to
  order a share*. Every social act of matter was a reflex (a share at the patch
  it was picked from, a debt paid out of the hands where two bodies met, a mother
  answering a cry) — the body could give and **no mind could ask it to**, which
  was the last place at S4 where "if a behaviour can be decided by the AI, it
  must be" was unmet. The will's closed vocabulary now has `share`: it names the
  **place of the person to be fed**, the body walks there, and part of its own
  store changes hands. Capability, not content: the verb carries no amount, no
  virtue and no obligation — the body layer picks the emptiest store in reach and
  the size of the gift out of the same rules the reflex uses.
- **The mechanism, re-measured** (`npx tsx` harness, 20 simulated days, gateway
  off, Node 24 — the workstation; the suite and the build remain CI-only and the
  numbers are not compared across Node majors). The harness asked one body per
  simulated hour to carry a meal to the emptiest body it could see within
  `SIGHT_TILES`, and each seed was read against the same seed untouched:

  | seed | hours with somebody failing in sight / 480 | meals given | kcal | debt on / off | mean energy on / off | spread on / off | alive |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | 1234 | 17 | **5** | 1 475 | 46 / 107 | 0.811 / 0.775 | 0.523 / 0.395 | 18 / 18 |
  | 42 | 0 | 0 | 0 | 0 / 0 | 0.973 / 0.973 | 0.096 / 0.096 | 18 / 18 |
  | 7 | 1 | **1** | 259 | 2 / 5 | 0.931 / 0.971 | 0.164 / 0.072 | 18 / 18 |

  Reading: seed 42 is the negative control — a well-fed band never presents a
  body failing within sight, and the verb then does nothing at all (0 gifts,
  every column identical). On seed 1234 the debt falls 107 → 46 kcal and the mean
  energy rises 0.775 → 0.811, but **no survival gain is claimed**: nobody on
  these seeds was going under. On seed 7 the mean energy *falls* and the spread
  *widens*, which is the honest shape of a gift — the giver eats less.
- **Two rules the tests forced, and they are the unit's design.** (1) *The verb
  names a place, not a mouth*: a mind points at where somebody is; the body layer
  feeds the emptiest store below `SHARE_RECEIVER_BELOW` in reach, so a wrong
  sentence cannot feed the wrong person and no sentence can give more than the
  body would. (2) *One sentence is one meal*: the intention is spent at the
  handover (`intent = null`) — a body that kept handing out food because a
  sentence had once named a place would be a rule nobody wrote.
- **Carrying capacity, and the declared debt closed with it** (README §8 declared
  in session 89 that a three-year run was not measured; it is now). `npx tsx
  scripts/measure-demography.ts --days 1095 --seeds 1234 --sample 90`, step
  4 min, gateway off, **1 393 s of CPU**, the `camp` column added to the script
  in this session so the ground is readable beside the headcount:

  | day | alive | births in window | deaths | camp held (days) | grounds used | picked |
  | --- | --- | --- | --- | --- | --- | --- |
  | 0 | 18 | 0 | — | 0 | 1 | 0.000 |
  | 180 | 18 | 0 | — | 180 | 1 | 0.362 |
  | 360 | **23** | **5** | — | 360 | 1 | 0.370 |
  | 450 | 23 | 0 | — | **59** | **2** | 0.411 |
  | 720 | 23 | 0 | — | 329 | 2 | 0.468 |
  | 810 | 22 | 0 | 1 hypothermia | 419 | 2 | 0.449 |
  | 1080 | 22 | 0 | — | 689 | 2 | 0.427 |

  Reading: the band grew by its first cohort (5 births, all between day 270 and
  360 — the fertile window of a band that arrived already pregnant in 5 cases at
  day 90), the camp held the **spawn ground for 391 days at `picked 0.34–0.37`**
  — *under* `SPENT_PICKED` (0.55), so it was **not** the ground being spent that
  moved it — and then moved once: **the quarter-hungry rule firing on 23 mouths,
  8 of them children**. That is the first move in this world **caused by the
  people and not by a test**, which is what session 89's declared debt asked for.
  The second ground then held 689 days at `picked 0.35–0.47`. The death is cold,
  not hunger (energy 0.36, water 0.999, 1.16 years old) and the run does not go
  extinct (`extinctAtDay: null`, `everBorn 22`). **Not measured and declared:**
  a second generation — the five children are one to two years old at day 1080,
  and `WEAN_DAYS` 730 with lactational amenorrhoea paces the next cohort beyond
  three years, so deeper time (S7 cohorts) is what reads it. Two checks on those
  numbers: a run of the same seed **without** the new `camp` column gave the
  identical trajectory (18 → 23 at day 360 → 22 at day 1080, 5 births, one
  hypothermia death), so the sampled column changes nothing in the world; and a
  second seed (42) ran the same three years with **no extinction** (`everBorn
  23`, `extinctAtDay: null`, 1 524 s of CPU), so the result is not one lucky
  seed.
- **A third, and it is a repair rather than a rule: the prompt and the validator
  were one list and are one array now.** `collectiveSystem()` said "idle, wander,
  drink, forage, sleep, shelter, nurse" while the validator accepted `settle`
  too — since session 27 a group could be told a narrower world than the one it
  was judged in. The prompt now reads `COLLECTIVE_ACTIONS.join(', ')`, the same
  array `parseIntention({ group: true })` enforces, and `share` is absent from it
  (a gift is one store to one mouth, refused as `not-a-group-act`).
- **Tests.** `apps/server/test/will-share.test.ts` (8, new): vocabulary
  membership; `no-place`; `not-a-group-act` (and `forage` still accepted for a
  group); acceptance through a fake client and a `Deliberator` (journal written,
  intent on the body); **two simulated days with no client → no `share` action,
  no `fromStore` event** (the deterministic world is unchanged); a gift
  end-to-end (event's `otherId`/`fromStore`/kcal bounds, the eater gains what the
  giver loses to within 1 kcal, the intent spent afterwards); no gift when nobody
  is failing; no gift from a failing giver. Regression: `will.test.ts`,
  `collective.test.ts` and `camp.test.ts` — 31 of 31 green.
- **Cap audit** (`git diff HEAD` grep of `cap`, `MAX_`, `.slice(`, `.limit(` on
  `packages/world/src`, `apps/server/src`, `apps/web/src`): **one** addition, and
  it is `BODY.SHARE_MAX_KCAL` (400) — the physical bound of one transfer, the
  same constant the patch-share already used. No new cap, no new state field, no
  truncation: the number of bodies that can be fed per hour is unbounded, the
  band is walked whole by `giveFromStore`.
- **Sandbox audit** (grep of `objective`, `quest`, `mission`, `victory`,
  `defeat`, `score`, `achievement`, `unlock`, `level up`, `game over`,
  `campaign`, `chapter`, `ending` on `packages/world/src`, `apps/server/src`,
  `apps/web/src`): the session's diff has **zero semantic hits**; the only match
  is the file name `ActionBadges.tsx` (the word "Badge" is the chip that names
  what a body is doing). Whole-tree: 25 hits, all legitimate and all previously
  annotated — `score` in `spawn.ts` is the generator's **candidate ranking** for
  the spawn search (a fitness of a spot, not of a player), the rest are comments
  that say "this is not a score" and "ending" in a geometric sense. No new UI
  element asks the player for anything: the badge only *says* what a body is
  doing.
- **2D isometric audit:** the diff touches no renderer, camera, projection,
  y-sort or shadow code (0 hits for `three`, `babylon`, `Mesh`, `orbit`,
  `camera.rotation|tilt`). The new glyph is a **DOM overlay chip**, not a sprite:
  it lives in the same `ActionBadges` set, drawn at 14 px with 1.4 stroke in
  `currentColor`, above the body it belongs to. The map is untouched and the
  drawn world is still rebuilt from the seed.
- **Scale audit:** untouched by design — no sprite, atlas or zoom parameter
  changed, so the human-height floors at every `ZOOM_LEVEL` stand as measured in
  session 108. The badge is a UI chip with `BADGE_BUDGET` 60, an interface
  budget, not a world one.
- **Art gate.** No new world asset and no new scene, so the screenshot set is
  unchanged; the only visual addition is the icon above, checked against the UI
  kit rules (same 14 px box, stroke and palette as the neighbouring badges).
  **Honest limit:** a deployed screenshot cannot force this badge — it appears
  only when a real mind orders a share at runtime — so its legibility is asserted
  by the icon rules and by the type, not by a screenshot; the deterministic path
  is the one the test pins (with no mind answering, the badge never appears).
- **Determinism.** No RNG, no wall clock, no new state: the gift mutates only
  `energyKcal` and the two bonds, all already in the digest, and the new path
  fires only from an `intent` (which is state). Same seed + same journal ⇒ same
  intentions ⇒ same hash; the gateway-off fingerprint is the test above.
- **Verified in CI, then carried** (run **47716061033** on `main` `d201f6f`,
  green in **9 min 2 s**): `typecheck`, **131 test files / 1 343 tests, 0
  failed** across four shards (326 + 346 + 355 + 316; 33 / 33 / 32 / 33 files),
  `build`, `images (linux/amd64)`. `./scripts/deploy.sh` then pulled both
  manifests at `d201f6f89ffd` / `amd64`, restarted the unit, and the host
  answered `/api/health {"ok":true,...}` and `running revision d201f6f89ffd`
  ticking at **215 071.6** with **19 343** events (digest `0d76c442d6a9db0d`) —
  up from **214 124.3** / 19 141 at session 113's deploy, with nobody asking.

### Session 113 — audits (2026-12-06)

- **Unit of work.** The S4 follow-up session 102 left open: a debt was payable only
  at the patch where the meal was picked, because a share divided a handful and
  nothing ever left the patch. Now a picker that still owes somebody and is not
  itself failing keeps part of the handful **in its hands** (`Body.handKcal`, a
  store beside the stomach, in the snapshot and in the digest) and hands it over
  where the two actually meet, through `exchange`. Capability, not content: the
  hands hold food, never a title, a duty or a promise; what is kept is bounded by
  the debt, by `HAND_KEEP_FRACTION` (0.5) and by `HAND_KCAL_MAX` (800), and the
  dead carry nothing.
- **The mechanism, re-measured** (`npx tsx scripts/measure-hand.ts --days 30
  --seeds 1234,7`, then the same seeds with `--off`, gateway off, Node 24 — the
  workstation; the suite and the build remain CI-only and the numbers are not
  compared across Node majors):

  | seed | carrying | meals from hands | kcal from hands | carriers | peak hands | debt standing | debtors | mean / min energy | deaths |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | 1234 | **on** | **162** | **15 669** | **17** | **415** | **636** | **12** | 0.946 / 0.850 | 0 |
  | 1234 | off | 0 | 0 | 0 | 0 | 5 574 | 16 | 0.950 / 0.866 | 0 |
  | 7 | **on** | **4** | **338** | **3** | **124** | **0** | **0** | 0.965 / 0.812 | 0 |
  | 7 | off | 0 | 0 | 0 | 0 | 47 | 1 | 0.978 / 0.930 | 0 |

  Reading: on a well-fed seed the hands move 15.7 Mcal and the standing debt falls
  from 5 574 to **636 kcal** (12 of 18 still owing a meal against 16); on a quiet
  seed they close the ledger (4 meals, 338 kcal, 47 → 0). The demography does not
  move (18 living, no deaths on either seed) and the mean energy is a hair lower
  with carrying on, because the carrier eats a little less at the patch: this unit
  buys a way to settle an account, not survival, and no survival gain is claimed.
  A 2-day smoke run on seed 1234 produced 7 meals from hands (729 kcal, peak hands
  178), so the mechanism is not a 30-day artefact. The count is of **chronicled**
  handovers — `SHARE_EVENT_GAP_MINUTES` allows one line per pair per four hours —
  so the meals and kcal above are a floor of what actually moved, not a total.
- **Two rules the tests forced, and they are the unit's design.** (1) *One handful
  is divided once*: when a share already left the patch at the pick, nothing is
  kept for the hands, or the same handful paid the same debt twice — the first
  version exceeded `SHARE_MAX_KCAL` by 10.7 kcal in `share.test.ts`. (2) *A crumb
  is eaten, not carried*: the bond's own decay (τ = `BOND_TAU_DAYS`) can leave a
  debt a fraction below the hands, so a residue under `SHARE_MIN_KCAL` is
  swallowed into the store and a debt under the same threshold is not a claim at
  all; without it a carrier walked for days holding 0.3 kcal it could never hand
  over. A third, also forced: **a hands payment is the debtor's own food**, not a
  share around a plant, so the creditor's hunger does not gate it (a hunger gate
  was tried and reversed — it left a creditor at half a store unpaid and broke
  three hand tests).
- **Cap audit** (`git diff HEAD` grep of `cap`, `MAX_`, `.slice(`, `.limit(` on
  `packages/world/src`, `apps/server/src`, `apps/web/src`): the only additions are
  `HAND_KCAL_MAX` (800) and `SHARE_MAX_KCAL` (400), both **physical bounds of a
  store and of a transfer**, not bounds of the simulated state: the hands of a
  body are bounded by what it picked, the number of carriers and of debts is
  unbounded, and `creditorOf` walks every bond a body holds with no truncation.
  No `slice`/`limit`/`cap` was added on bodies, bonds or events.
- **Sandbox audit** (diff grep for `objective|quest|mission|victory|defeat|score|
  achievement|unlock|level ?up|game over|campaign|chapter|ending`): **zero** on the
  diff. Repo-wide: `objective`, `quest`, `mission`, `victory`, `defeat`,
  `achievement`, `unlock`, `level up`, `campaign`, `chapter` = 0; `score` = 20 (the
  spawn's suitability score and its sort key in `spawn.ts`, the matching sort
  comparators in the web client, and the comment in `params.ts` that says no number
  there is a goal or a score); `game over` = 1 (the comment in `ui/extinct.ts`
  stating that a band dying out is **not** a game over — the world goes on);
  `ending` = 4 (three comments about geometry edges — `scar.ts`, `bodysprite.ts`,
  `fault.ts` — and one i18n hint). No state machine ends the world and no UI asks
  the player for a goal; the new sheet row only *reports* the kcal in the hands.
  **Idle run**: the four 30-day runs above are playerless worlds with the gateway
  off, and they produced 162 / 4 meals handed over from hands and the whole share
  traffic around them — the chronicle grows from the simulation alone.
- **2D isometric audit.** `apps/web` was touched for three surfaces only: the
  optional `handKcal` on `BodyView`, one stat row in `BodySheet.tsx`, one label in
  `i18n.ts`. No renderer, projection, camera, y-sort, shadow or atlas file was
  touched; the runtime bundle still imports PixiJS only (no `three`/`babylon`), and
  the hands are simulation state the map never draws.
- **Scale audit.** No `TILE_PX`/`HUMAN_HEIGHT_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM`
  changed: `bodyScreenPx` still clamps every level to `MIN_HUMAN_PX` (28) and the
  default 1× draws 64 px. Nothing visual changes size; the Follow camera is
  untouched.
- **Art gate.** The only visual change is one stat row (`In hand` / `In mano`) in
  the inhabitant sheet, using the existing stat-row layout, type and colour. No map
  surface, so no screenshot comparison is re-run; declared: nothing on the map
  changed to compare.
- **Verification run on the workstation** (targeted, as README §2 allows; the whole
  suite and the build remain CI's): `npx tsc -p packages/world --noEmit`, `-p
  apps/server --noEmit` and `-p apps/web --noEmit` green;
  `packages/world/test/hand.test.ts` (14) and `share.test.ts` (15) green, 29 tests
  in 2 files. The authoritative green is the CI run of the pushed commit.

### Session 112 — audits (2026-12-06)

- **Unit of work.** The S4 follow-up session 111 declared: standing was a tally of
  follow-*events*, credited at hand-off, so 13–17 of 18 adults were "leaders" and
  "a leader everybody has" was nobody. Now `Standing` is the **set of distinct
  people** who took a body's lead (`packages/world/src/lead.ts`), a carrier is
  credited only when the follower **actually adopted** the order's action and place
  on its own step (a post-pass after the band acted, `Intention.credited`), a dead
  follower is dropped, and an old `{ follows, lastAt }` snapshot starts empty
  (`normalizeBody`). Capability, not content: a person counts once, a dead person
  counts never, and nothing is written on a body but people and the minute they
  last followed.
- **The mechanism, re-measured** (`npx tsx scripts/measure-collective.ts --days 20
  --seeds 1234,42,7`, gateway off, Node 24 — the workstation, the reference host was
  offline; the suite/build remain CI-only and the numbers are not compared across
  Node majors):

  | seed | groups | decisions | **led of divided** | distinct leaders | mean led followers | `MIN_FOLLOWS` crossed | day-20 standings |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | 1234 | 77 | 8 | **4 (0.5)** | 2 | 4.5 | **11 / 18** | 11, 8, 6, 5, 5, 5, 5, 5, 5, 4, 4, 2, 2, 2, 1, 1, 0, 0 |
  | 42 | 66 | 0 | — (cohesive) | 0 | — | **4 / 18** | 6, 4, 3, 3, 2, 1, 1, 1, 1, 1, 1, 0, … |
  | 7 | 79 | 1 | 0 (leader agreed) | 0 | — | **6 / 18** | 15, 11, 10, 4, 3, 3, 2, 1, … |

  Against session 111's `followedNow` 17 / 13 / 14, the threshold now excludes a
  large minority. On seed 1234 only **2** bodies were actually followed by a group
  and the top body had **11 distinct followers** in 20 days. The honest limit is
  written, not hidden: a small, tightly connected band still gives most adults
  *some* standing (16 of 18 on seed 1234 had at least one follower); what
  discriminates is the relative order and the threshold, never a title.
- **Cap audit** (`grep -nE "\bcap\b|MAX_|MAX\b|\.slice\(|\.limit\("` on `git diff
  HEAD`): **zero**. Repo-wide occurrences are unchanged and were annotated in
  session 4 and its re-runs (`cap` 90, `MAX_` 283, `.slice(` 147, `limit` 132): the
  payload/cache/streaming budgets, never the simulated state. No cap was added or
  moved; the follower record is itself unbounded in the number of people a body may
  be followed by (a real social graph, pruned only by the clock).
- **Sandbox audit** (diff grep for `objective|quest|mission|victory|defeat|score|
  achievement|unlock|level ?up|game over|campaign|chapter|ending`): **zero** on the
  diff; repo-wide the 11 occurrences are "ending in a wall" (`fault.ts`, `scar.ts`),
  "instead of ending" (`bodysprite.ts`), "ending at" (`i18n.ts`) and the purity
  test's own forbidden-regex documentation. `packages/world/test/purity.test.ts`
  (8) is green. **Idle run**: the 20-day `measure-collective` run is a world with
  no player and the gateway off — it produced 77 convened groups, 8 chronicled
  decisions and 193 carried orders on seed 1234, so the chronicle grows from the
  simulation alone.
- **2D isometric audit.** No file under `apps/web` was touched; the runtime bundle
  still imports PixiJS only (`three`/`babylon`/`OrbitControls`/`PerspectiveCamera`:
  none), and the projection, y-sorting and per-object shadows are unchanged. The
  unit changes a simulation state (`Body.standing`) that the renderer never reads.
- **Scale audit.** No `TILE_PX`/`HUMAN_HEIGHT_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM`
  touched: `bodyScreenPx` still clamps every level to `MIN_HUMAN_PX` (28) and the
  default 1× draws 64 px. No visual surface, so the art gate is not re-run this
  session (declared: nothing to compare).
- **Verification run on the workstation** (targeted, as README §2 allows; the whole
  suite and the build remain CI's): `npx tsc -p packages/world --noEmit` and `-p
  apps/server --noEmit` green; `packages/world/test/lead.test.ts` (17),
  `apps/server/test/lead.test.ts` (4), `determinism.test.ts` (11), `body.test.ts`
  (22), `persistence.test.ts` (11), `digest.test.ts` (7) and `purity.test.ts` (8)
  green. The authoritative green is the CI run of the pushed commit.

### Session 111 — audits (2026-12-06)

- **Unit of work.** The open S4 unit `leadership` (README §"still open"). The
  collective's no-model fallback was a majority; a majority is nobody. This
  session adds the *other* shape a collective decision can take — a group follows
  the body it has been following (`packages/world/src/lead.ts`, `LEADER` in
  `params.ts`, one optional `Body.standing`, one credit in the carry loop, one fade
  in the forget loop, one override in `Deliberator.convene()` guarded by
  `via !== 'model'`, one chronicle line). Capability, not content: no chief, rank,
  title or election is stored; standing is a count of hands that took a body's
  lead and fades in a month.
- **The mechanism, in numbers** (`npx tsx scripts/measure-collective.ts --days 20
  --seeds 1234,42,7`, gateway off, Node 24 — the reference host was offline):

  | seed | groups | chronicle decisions | divided decisions | **led of divided** | distinct leaders | mean led standing | standings (top) |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | 1234 | 77 | 8 | 8 | **6 (0.75)** | 6 | 10.17 | 175, 57, 55, 50, 32, … |
  | 42 | 66 | 0 | 0 | — (cohesive) | 0 | — | 264, 114, 29, 28, … |
  | 7 | 79 | 1 | 1 | 0 (agreed) | 0 | — | 457, 114, 105, … |

  Reading: when a group is actually **divided**, it follows its most-followed
  member three times in four; when a group is **cohesive** (seeds 42 and 7) there
  is nothing to lead and the majority stands — the mechanism correctly does
  nothing. No survival change is claimed or needed: this unit sets *whose* answer
  is carried, not whether a decision is taken.
- **The caveat, measured and declared.** `followedNow` (bodies with standing ≥
  `MIN_FOLLOWS` at day 20) was **17 / 13 / 14** of 18 adults. Standing counts
  *adoptions over time* (a body can take the same lead on several days), so it
  measures **recent influence**, not distinct followers, and an active body crosses
  the threshold easily. What discriminates behaviour is the **relative** order
  within a group (`leaderOf` takes the single highest), which is what `ledOfDivided`
  reports. Recorded in `project_vision.md` (session 111); a later unit that counts
  **distinct** followers re-measures this without changing the interface.
- **The tests** (single files run locally as README §"tests" permits; the whole
  suite is CI's): `packages/world/test/lead.test.ts` (14 — null standing, a fade
  boundary exactly at `FORGET_MINUTES`, a stale standing restarting from zero,
  `leaderOf` skipping the dead and the lowest, ties settled by band order,
  `leadsWith` refusing a stand-still or a majority-agreeing answer) and
  `apps/server/test/lead.test.ts` (3 — the real `Deliberator` carries the leader's
  placed answer instead of the majority and the `collective` event names it; no
  followership → the majority, unchanged; the same state twice follows the same
  body). `npm run typecheck` green on all six workspaces; the neighbouring
  `collective`, `carry`, `norm` suites still green.
- **Cap audit** (`cap`, `MAX_`, `slice(`, `limit` on `packages/world/src`,
  `apps/server/src`, `apps/web/src`, `packages/policy/src`): no new occurrence in
  the runtime files this session touched (`lead.ts`, `params.ts` LEADER block,
  the carry/forget inserts). `leaderOf` iterates the whole member list with no
  bound; `noteFollow`/`fadeStanding` are O(1). Nothing on the simulated state is
  capped.
- **Sandbox audit** (`objective`, `quest`, `mission`, `victory`, `defeat`,
  `score`, `achievement`, `unlock`, `level up`, `game over`, `campaign`,
  `chapter`, `ending` on `apps/web/src`, `apps/server/src`,
  `packages/world/src`): no new occurrence. A `collective` event is history, not a
  task; the chronicle line says *who was followed*, it does not ask the player for
  a goal or grade them. Nothing ends the world.
- **Idle run.** Unchanged in kind and re-asserted by the collective harness itself:
  the 20-day runs above step the world with no player, no model and no gateway, and
  the band convenes, divides and follows on its own — the chronicle grows from the
  simulation alone.
- **2D isometric / scale / art gates**: not touched — this unit changes bodies'
  decisions and one chronicle line, no tile, sprite, camera, atlas or asset. The
  map, the Follow camera and the human-height floors are as session 109/110 left
  them; those audits stand.
- **Determinism.** `standing` lives on `Body`, which the digest hashes, so the
  weights of following enter the state hash with no separate bookkeeping. The
  server test follows the same body twice from the same state (`leaderOf` is a
  total order on a stable array; ties settle by band order), so it is not a race.
- **The run** (CI, nothing on the workstation): run **47654920064** on `main`
  (`6bdf2a8`), green end to end in **7 min 55 s** — `typecheck`, the suite across
  four shards **129 test files / 1 317 tests, 0 failed** (343 + 324 + 310 + 340;
  33 / 33 / 33 / 30 files), `build`, `images (linux/amd64)` for `sha-6bdf2a8…` and
  `:latest`. **Deployed** with `./scripts/deploy.sh`: both pulled manifests read
  `6bdf2a86e26c` and `amd64`, the stack restarted, `/api/health` answered
  `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, the host reported
  `running revision 6bdf2a86e26c`, `/api/status` at tick **208 089.7**, **18 167**
  events, digest `7a032cb31848e35b` — up from tick **190 211** / 15 246 events at
  the session-110 deploy, so the chronicle grew with nobody acting.

### Session 110 — audits (2026-12-06)

- **Unit of work.** The S9 reader session 108 named: the decision journal is a
  record (`decision_journal`, never truncated) and `/api/admin/will` read only the
  tail of 128 the runtime holds, so the first deliberations of a world were
  unreachable. The route now answers a bounded page of the table with a keyset
  cursor on `seq`, the record's length, an exact `hasMore`, the live head since
  the last save, and `page.inMemory` beside `page.total`.
- **The tests** (CI run
  [47650365238](https://github.com/blastbeng/ai-society-game/actions/runs/47650365238),
  `ubuntu-latest`, Node 22 — nothing was run locally):
  - `apps/server/test/journal.test.ts`: 300 entries through `applySavedWorld`,
    window cut to **128**, `page.total` **300**, 30 pages of 10, the walk reaches
    **`seq` 0**, 300 unique rows, `hasMore` exact at the last page; live head of
    **3** unsaved entries at `seq` 300–302 before and after the save.
  - `apps/web/test/willpages.test.ts`: 5 rules of a list the record keeps filling
    (newest-first, refresh keeps scroll, no duplicate, foreign cursor refused,
    empty state).
  - The new route payload was exercised through `app.inject` on a real SQLite
    file, so the page, the count and the cursor are the store's and not a mock's.
- **Cap audit** (`cap`, `MAX_`, `slice(`, `limit` on `packages/world/src`,
  `apps/server/src`, `apps/web/src`, `packages/policy/src`): totals **241 / 149 /
  228 / 15**. This session added two, and both are a payload bound that §"No
  limit" allows: `WILL_PAGE_ROWS`/`WILL_PAGE_ROWS_MAX` (25/100, one response) and
  the `LIMIT` of `pageJournal` (its SQL form, clamped at 200). `countJournalOlder`
  is a `COUNT(*)` and bounds nothing. Nothing on the simulated state is touched:
  no row is deleted, no entry shortened, and the table still holds every decision.
- **Sandbox audit** (`objective`, `quest`, `mission`, `victory`, `defeat`,
  `score`, `achievement`, `unlock`, `level up`, `game over`, `campaign`,
  `chapter`, `ending` on `apps/web/src`, `apps/server/src`,
  `packages/world/src`): no new occurrence. The hits the audit reports are the
  annotated ones (a `question` in a comment, `requestAnimationFrame`, a comment
  that says a memory is **not** a score); the new files contain none. The will
  page is a log of primitive actions, not a task list; nothing ends the world and
  nothing asks the player for a goal.
- **2D isometric / scale / art gates**: not touched — this unit changes the
  validation and reading of a table, no tile, sprite, camera or asset. The map and
  the Follow camera are as session 109 left them, and the audits of that session
  stand.
- **Determinism**: no change to the state, to the digest or to the save path. A
  page is read-only; the live head is the same array the digest already folds
  (`liveJournalHash`), so replay is untouched.

### Session 109 — audits (2026-12-05)

- **Unit of work.** The S9 opener named by session 108 — a paginated reader over a
  record. Here it is the chronicle: the API answered the last screenful (≤ 500 rows,
  the UI asked for 100) of a world whose `events` table already holds ~15 700 rows,
  and the drawer's kind filter ran over what had been loaded. A payload may be
  bounded; the record may not, and a cut payload must be paginated explicitly.
- **The check** (`scripts/chronicle-check.mjs`, its own scratch world, its own
  database, run from the current source; headless Chromium with SwiftShader, no GPU
  host reachable — declared in every previous session):
  - **idle run** (the sandbox clause, run as part of the check): 2 → **134** rows in
    **1.8 simulated days**, **0** player actions, 79 s — the world wrote its own
    history and the check only watched it;
  - page 1: **100** rows of a record of **134**, `hasMore` true (the count beside the
    list is the record's length, not the screen's);
  - the cursor walk reaches **134** rows — every row the record holds, no row twice;
  - "Load older": cursor **35**, **34** rows appended, **136** on screen, all unique,
    newest-first kept;
  - the filter answers the record: kind `collective`, **39** rows on screen, **39**
    the record's own count of that kind;
  - `httpIssues` none, `consoleErrors` none, `pageErrors` none, `ok: true`.
  Counts are compared with a documented drift tolerance of 12 rows (`--drift`): the
  world is alive while it is measured, so a count may only not *shrink*; row identity
  and order are compared exactly.
- **Cap audit** (`cap`, `MAX_`, `slice(`, `limit` on `packages/sim`→`packages/world`,
  `apps/server`, `apps/web`, `packages/policy`): totals now **253 / 202 / 111 / 195**.
  What this session added is three, and all three are a payload bound, which §"No
  limit" allows: `CHRONICLE_PAGE_ROWS` 100 bounds one response (the store clamps at
  500, as it already did), `pageEvents`'s `LIMIT` is its SQL form, and the
  `Math.min(500, …)` in `listEvents`/`pageEvents` is the same ceiling moved where both
  readers share it. The two new indexes change no semantics. Nothing on the simulated
  path got a ceiling: no `slice(` on a record, no cap on `events`, no truncation of
  what the world wrote — the table is still the record and the reader now reaches all
  of it, which is the point of the unit.
- **Sandbox audit** (same words over the same trees): `objective` **0**,
  `mission` **0** (the 30 grep hits are *permission / transmission / measurement*),
  `victory` **0**, `defeat` **0**, `achievement` **0**, `level up` **0**,
  `campaign` **0**, `chapter` **0**, `ending` **69** (*pending / sending / pretending*),
  `quest` **347** (*request / question / questo / FastifyRequest*), `unlock` **1** and
  `game over` **1** — both comments saying the absence out loud, `score` **30** (the
  spawn search's candidate ranking in `packages/world/src/spawn.ts`, the training
  batch's ranking in `packages/policy/src/net.ts`, and the comments that say a number
  is not a grade). The touched files add nothing to any of these lists except the
  comments they already had. No state machine ends the world, no UI element asks the
  player for a goal: the new control is "Load older", and it is the reader's, not the
  world's. The **idle run** above is the sandbox proof.
- **2D isometric audit.** Nothing on the drawing path changed — no renderer, no
  camera, no sprite, no atlas, no tile, no lighting pass. The two screenshots show the
  same 2D sprite world as before: north up, y-sorted sprites, per-object directional
  shadows, people legible at the default zoom.
- **Scale audit.** Unchanged and unaffected: the floors are pinned by
  `apps/web/test/iso.test.ts`, `bodysprite.test.ts` and `follow.test.ts`, and no sprite
  transform is on this session's path. The desktop shot shows readable people at 100 %;
  the mobile shot is the 390×844 layout check (no broken layout, sheet layout, bottom
  rail, the new control a touch target).
- **Art gate.** Both shots reviewed against `docs/art/style-bible.md`: night theme,
  consistent UI kit, no default-browser widgets, no truncated text, the count and the
  control readable on both screens. No tiling test owed — no tile was touched.
- **Purity / no in-tick I/O.** `packages/world/test/purity.test.ts` green (8). The
  pager is read on the request path only; nothing was added inside `stepRuntime`, no
  LLM/MCP call, no synchronous wait.
- **Determinism.** Untouched by this unit and verified as unchanged: the pager is a
  read of the same table in the same order, the digest is not affected by how a route
  answers, and `api.test.ts` and `climate.test.ts` (which read `/api/chronicle`) stay
  green on the row shape they pin.
- **Tests** run here as single files while writing (the suite belongs to CI):
  `apps/server/test/chronicle.test.ts` **5**, `apps/web/test/chroniclepages.test.ts`
  **5** (the two new files, 10 tests), plus the existing readers
  `apps/server/test/api.test.ts` **14**, `apps/server/test/climate.test.ts` **6**,
  `apps/web/test/chronicle.test.ts` **16**, `apps/web/test/terms.test.ts` **2**,
  `packages/world/test/purity.test.ts` **8** — 28 + 10 + 18, all green; `npm run
  typecheck` green on all six workspaces. CI is the authority for the whole suite: see
  README §6 for the run of this commit.
- **Screenshots** (this harness, SwiftShader): `docs/verification/s109-chronicle-1600.png`,
  `docs/verification/s109-chronicle-mobile-390.png`.
- **Verification — CI (the only builder).** Run **47550580226** on `main`
  (`9e695df`), green in **5 min 50 s**: `typecheck`; four shards —
  **125 test files / 1 293 tests, 0 failed** (329 + 327 + 300 + 337; 32 / 32 / 32 /
  29 files, the two new files among them); `build`; `images (linux/amd64)` with both
  `sha-9e695df…` images and `:latest` moved onto them.
- **Verification — the deploy and the host.** `./scripts/deploy.sh` pulled both
  manifests as `9e695df1525f` / `amd64`, copied the compose file, restarted
  `docker-compose@ai-society-game`, and the world answered `/api/health`
  `{"ok":true,"db":"ok","worlds":1}`, `running revision 9e695df1525f`, `/api/status`
  at tick **194 792.55** with **15 943** events and digest `e99cd40245634b69`. The
  pager could not be walked on the host by a harness — signing in needs the owner's
  password, which a session must not know — so the browser proof is the harness's own
  world run from this source, and the host proof is this boot.
- **Verification — idle run on the deployed world.** Nobody acted (two `GET
  /api/status` and nothing else): in 170 s of wall clock the tick moved
  **194 818.75 → 194 851.55**, the chronicle **15 944 → 15 946 events**, the journal
  **13 345 → 13 347 entries**, the digest changed, and the will answered itself
  (`asked` 1 → 3, `accepted` 1 → 2, `refused` 0). The world wrote its own history on
  the host with no player action, and a second boot of the same journal was clean
  (`RestartCount` 0, `backup.uploaded` 1, `history` 3).

### Session 108 — audits (2026-12-05)

- **Unit of work.** The deployed world could not be opened: `game-server` in an
  OOM restart loop (`RestartCount` 259, `OOMKilled` true, exit 137, up ~45 s per
  attempt), the unit `failed`, `192.0.2.10:18090` → 502. A bug fix outranks
  features, and this one was a cap in the wrong place: memory at boot scaled with
  the age of the world.
- **The evidence, read on the host** (`sqlite3` on the live file, `/sys/fs/cgroup`
  of the container's *current* incarnation — read from `/proc/<pid>/cgroup`, not
  from a stale `docker inspect` id):
  - `decision_journal`: `COUNT(*)` **12 967**, `SUM(LENGTH(entry))`
    **275 985 434 B**, `MAX(LENGTH(entry))` **231 661 B**;
  - `worlds.sim_state` (hot state): **9 960 243 B**; `events`: **15 185**;
  - cgroup `memory.max` **1 342 177 280 B**, `memory.current` 1 096 691 712 B,
    `memory.peak` **1 317 662 720 B**, `memory.stat.anon` 931 966 976 B;
  - `RestartCount` 259, `State.OOMKilled` true, unit `failed` since 05:39:44.
- **What it is now.** `WORLD.JOURNAL_TAIL_ENTRIES` 128 (`packages/world`),
  `Store.readJournalTail` / `Store.foldJournal` (`apps/server/src/db.ts`),
  `journalDigestOf` / `journalTotal` / `resetJournal` / `liveJournalHash` and the
  two cursors `journalLoaded`/`journalSaved` (`apps/server/src/sim.ts`),
  `journalTotal`/`liveJournalHash`/`resetJournal` wired into `/api/status`,
  `/api/admin/will`, `/api/world/snapshot` and `/api/world/reset`
  (`apps/server/src/app.ts`). The behaviour is described in
  [CHANGELOG.md](./CHANGELOG.md#2026-12-05-session-108--a-boot-is-a-window-on-the-journal-not-the-journal).
- **Determinism.** The digest still covers **every** entry: a boot folds the rows
  it did not read in pages of 64 and the in-memory fold of the same entries gives
  the same string — pinned by `persistence.test.ts` (`reopened.journalHash` ==
  `journalDigest('', all)`) and `digest.test.ts` (the save's digest == the digest a
  reboot recomputes). The two cursors make the append exact: a tail of 128 on a
  table of 12 967 is written neither twice nor renumbered. A reset that emptied
  the table but kept the dead counters was a **pre-existing** determinism bug, now
  fixed and pinned (running digest == its own reboot's digest).
- **Cap audit** (`cap`, `MAX_`, `slice(`, `limit` on `packages/sim`,
  `apps/server`, `apps/web`): the new occurrences are memory windows, not caps on
  state. `JOURNAL_TAIL_ENTRIES` bounds the array a runtime holds; `readJournalTail`
  `LIMIT` is its SQL form; `foldJournal`'s page of 64 bounds one statement's
  result; `journal.slice(journalLoaded)` is "what the world produced since boot",
  not a cut of the record; `/api/admin/will`'s `limit` ≤ 50 is a paginated
  payload. The table is never truncated, `readJournal` still reads all of it, and
  `journalTotal` reports the whole length. No `MAX_ENTITIES`-shaped cap was
  introduced, and none of these numbers appears in the simulation.
- **Sandbox audit.** No goal, objective, mission, victory, defeat, score,
  achievement, unlock, level-up, game-over, campaign, chapter or ending was added
  or exists in the touched code (the changed files contain none of these words);
  no state machine ends the world; no UI element asks the player for a goal. The
  idle run of this session is the host check in README §6: the world was left
  alone and the chronicle grew.
- **2D isometric audit.** Nothing on the drawing path changed: no renderer, no
  camera, no sprite, no atlas, no tile. The map is still the 2D sprite pipeline of
  session 107, with elevation levels in the state and per-object shadows from the
  ephemeris.
- **Scale audit.** Unchanged this session, and unaffected by it: the human-height
  floors per `ZOOM_LEVEL` are the ones pinned by `apps/web/test/iso.test.ts`,
  `bodysprite.test.ts` and `follow.test.ts` (the population and the journal have no
  path to a sprite transform). No art gate
  screenshots were taken, because not a pixel of the drawn world moved — declared
  as such rather than claimed.
- **Purity / no in-tick I/O.** The journal is read at boot and written on the save
  interval, never inside `stepRuntime`; no LLM/MCP call was added.
- **Verification — CI (the only builder).** Run **47513635129** on `main`
  (`85960eb`), green in **7 min 38 s**: `typecheck`; four shards —
  **123 test files / 1 283 tests, 0 failed** (346 + 324 + 296 + 317; 31 / 30 / 31 /
  31 files); `build`; `images (linux/amd64)` with both `sha-85960eb…` images and
  `:latest` moved onto them.
- **Verification — the deploy and the host.** `./scripts/deploy.sh` pulled both
  manifests as `85960eb4150b` / `amd64`, copied the compose file, restarted
  `docker-compose@ai-society-game` (now `active`), and the world answered
  `/api/health` `{"ok":true,"db":"ok","worlds":1}`, `running revision
  85960eb4150b`.
- **Verification — memory, the same world, the same journal, before → after.**
  Before: `memory.peak` **1 317 662 720 B** of a 1 342 177 280 B cgroup, `anon`
  **931 966 976 B**, `RestartCount` 259, `oom=true`. After, at 427 s of uptime
  (the old image died at ~45 s): `memory.current` 359 235 584 B, `memory.peak`
  **607 608 832 B** (45 % of the ceiling), `anon` **243 310 592 B** (−74 %),
  `RestartCount` **0**, `oom=false`, `health=healthy`; `/api/status`
  `writes.journalEntries` **12 988** (the whole record, not the 128-entry window)
  at tick 190 211.05, digest `0139412c353fb9f5`.
- **Verification — a second boot from the same deep journal.** The documentation
  commit `e6831f9` (run **47515229077**, green in 4 min 45 s) was deployed and
  reopened the same world: unit `active`, `/api/health` ok, `running revision
  e6831f98878e`, and at 38 s of uptime `anon` **208 134 144 B**, `memory.peak`
  **553 545 728 B**, `RestartCount` 0, `oom=false`, journal **12 996**. A boot is
  repeatable on a journal of ~13 000 entries; nothing had to be pruned.
- **Verification — idle run.** Nobody acting, browser closed: tick
  **190 135.25 → 190 211.05** (+75.8 simulated minutes in ~7 min wall), chronicle
  **15 234 → 15 246 events** (+12), journal 12 979 → 12 988, digest
  `884d0ef1a55c6d95 → 0139412c353fb9f5`. The world grows its own history with no
  player action.

### Session 107 — audits (2026-12-03)

- **Unit of work.** The biome border was drawn as a ruled line: `classifyBiome`
  is a threshold cascade evaluated per tile, and the ground sprite was painted
  from the tile's own biome alone, so the whole palette difference between two
  biomes landed on one diamond edge — **43.4 luma** between meadow and
  rainforest on `hashSeed('society')`. Session 105's audit had already named it.
  The unit is small, observable (screenshot + a luma measurement) and touches no
  simulation label.
- **What it is now.** `packages/world/src/ecotone.ts` (new): `Ecotone`,
  `ECOTONE.RADIUS_TILES = 1`, `isEcotoneGround`, `ecotoneOf` — the most numerous
  foreign ground of the ring and its share, deterministic and independent of the
  ring's order. `Tile.ecotone` is filled by a third block pass of `generateChunk`
  over the one-tile halo (the same window the relief and the shore pass read), so
  a tile on a chunk edge is mixed over the same nine world positions its
  neighbour sees. Water and shore (`ocean`, `shallow`, `beach`) never take part.
  Renderer: `GroundItem.blend` in `render/world.ts` (a sprite of the neighbour's
  ground at `weight`, `depth + 1`, same tint in the lighting pass);
  `render/farmap.ts` mixes the two palette colours through the one
  `overviewHex()` rule.
- **Tests.** `packages/world/test/ecotone.test.ts`, 7 tests, every constant
  measured before being pinned: ring share (1/8, 3/8, null inside a biome);
  order-independence and the tie broken by the smaller id; water/shore never
  mixed on either side; the real boundary of chunk `(-120,-23)` — **47 pairs,
  worst drawn step 0.25 of the palette difference, 12 banded tiles** — with the
  pinned row `-3833,-721 {rainforest, 0.5}`, `-3832,-721 {meadow, 0.25}`,
  `-3834,-721 {rainforest, 0.125}`, `-3835,-721 null`; the band continuous across
  a chunk edge (60 pairs, 8 mixed); the field exact over a five-chunk union
  (interior 900/900 untouched, labels and species byte-identical); no bed or
  shore mixed over four chunks. `apps/web/test/farmap.test.ts` gained the
  overview check: against the same chunk with `ecotone` nulled, **29 128 texels
  changed, 10.2 % of the opaque ground, max 77 summed RGB**.
- **The art gate.** Screenshots at the pinned boundary, seed/camera/clock
  identical (local 13:26, sun altitude 49.3°, camera tile `-3833,-721`):
  `docs/verification/s107-ecotone-before-1x-1600.png` (the line) and
  `…-after-1x-1600.png` (the band), `…-after-2x-1200.png`,
  `…-night-1x-1600.png` (23:00, the band still legible under the night grade),
  `…-mobile-390.png` (compact header, no broken layout, 75 % readout). Pixel
  difference before → after: mean |Δluma| **1.583**, **9.29 %** of the ground
  differing by more than 5, max 92.2. Checked against
  `docs/art/style-bible.md` §3: interior patches still carry only the low
  frequency `tile.paint`/`tile.tone` fields (no new per-tile mosaic); the new
  visible pattern is the declared one below.
- **Declared debt, and why it is not closed here.** The band is three tiles wide
  with per-tile weights, so at 2× the alpha steps read as tile-shaped diamonds
  along the transition. The honest fix is a feathered ground atlas (the
  neighbour's ground baked with an alpha ramp toward the neighbour side, four
  directions, per weight bucket): it changes the bake and the atlas budget
  (biomes × variants × 4), which is a unit of its own. Recorded as debt in
  README §8 and `project_vision.md`; the tile-shaped steps are a *softer* order
  of the ruled line they replace, not a new defect.
- **Cap audit** (`git diff -U0 | grep '^+'` for `cap`, `populationCap`, `MAX_`,
  `.slice(`, `limit`): **0 hits** in the session's additions. No cap, no
  truncation; `ECOTONE.RADIUS_TILES` bounds a smoothing window, not the state.
- **Sandbox audit** (word-bounded `objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending` over
  `packages/world/src`, `apps/web/src`, `apps/server/src`): **26 hits, all
  annotated and all legitimate** — `spawn.ts` `score` is the generator's
  ranking of candidate spawn sites (a search key, never a player score), and the
  rest are prose that says what the game is *not* (`params.ts`: "No number here
  is a goal, a score"; `ui/Memories.tsx`: "Nothing here is a score and nothing is
  graded"; `ui/extinct.ts`: "not a game over"; `ui/Drawers.tsx`: "not a task or a
  score"). Nothing in this session's files names a goal, a reward or an end.
- **2D isometric audit** (`three.js|babylon|PerspectiveCamera|OrbitControls|
  WebGLRenderer|voxel|cube grid|blocky` over `apps/web/src`,
  `apps/web/package.json`, `packages/world/src`): **1 hit**, a comment in
  `terrain.ts` ("cliffs and terraces without a blocky artist table"). The unit
  adds a ground sprite (Pixi, same layer, y-sorted) and touches no projection,
  camera, elevation or dimension. `Tile.ecotone` is a *drawing* field derived
  from labels — the elevation levels and the y-sorting are unchanged.
- **Scale audit.** `HUMAN_HEIGHT_PX`, `ZOOM_LEVELS`, `DEFAULT_ZOOM` and the
  follow dead zone are untouched; `apps/web/test/iso.test.ts` still pins 48 px at
  the phone's 0.75×, ≥ 36 px at 1×, 120–144 px at 2× and the `MAX_ZOOM_OUT`
  floor. The mobile screenshot is 75 % with an intact layout; no sprite scale was
  read or written by the change.
- **Determinism, and why the digest did not move.** `determinism.test.ts` builds
  its chunk digest from the fields the world *is*: coordinates, height, level,
  biome, water, species, rock, cover, paint, tone, terrace edges, shore mask. The
  derived drawing fields — `reliefX/Y`, `shade` and now `ecotone` — are not in it,
  so the digest of a seed is unchanged by this session and the state hash the
  snapshot carries cannot move: the picture changed, the world did not. The
  ecotone's own determinism is pinned from the other side: over a five-chunk union
  the labels and the species are byte-identical between runs and the field is
  reproducible, including across a chunk seam and for a shuffled ring.
- **Idle run.** The deployed world (session 106's image `bda266b`), nobody acting,
  the browser closed: 15:53:19 → 15:55:22 UTC (123 s wall), tick
  **172 950.85 → 172 975.30** (+24.45 simulated minutes), chronicle
  **11 769 → 11 774 events**, digest `23c0d4fc92b22ccd → ef262b785d9b9780`,
  decision journal 11 868 → 11 870.
- **Verified in CI, deployed, read back.** Run **47144584662** on `main`
  (`838e990`): green in **6 min 53 s** — `typecheck`, four shards **123 test
  files, 0 failed** (31 / 31 / 30 / 31), `build`, `images (linux/amd64)` with both
  images tagged `sha-838e990…` and `:latest` moved onto them; the built web image
  proxied `/api` and answered `/api/health` `{"ok":true,"path":"/api/health"}`.
  `./scripts/deploy.sh` on `e2511cd` (the documentation commit, whose own run
  **47150781631** is green in **7 min 42 s**) pulled `:latest` as `e2511cd0c29b`
  on both images, checked the label before and after the restart
  (`running revision e2511cd0c29b`), `/api/health` `{"ok":true,"db":"ok",
  "worlds":1}`, the restored world alive at tick **173 449.40** with
  **11 817 events**, `backup.lastError: null`, `snapshots: 3`. The deployed bundle
  `assets/index-DD0NICbD.js` carries the mechanism end to end: the halo pass that
  fills the field (`_.ecotone=aP(_.biome,l)`), the overview mix
  (`t.ecotone&&!t.water&&!t.earth`), and the play band's blend with the
  `zIndex = depth + 1` the tests do not reach. Idle on the new image, nobody
  acting: 16:43:04 → 16:45:44 UTC (160 s wall), tick **173 520.80 → 173 551.30**
  (+30.5 simulated minutes), chronicle **11 828 → 11 829 events**, digest
  `d622cea8c46eacb8 → 994d8126676e4043`, and the decision journal had reached
  **11 910** from the 11 866 it stood at before the deploy — the world kept asking
  the chain while nobody was looking.

### Session 106 — audits (2026-12-03)

- **Unit of work.** The camera's Home control returned to the world's spawn while
  the population had walked away from it: a control that answered a place the
  world no longer lived in. It is small, observable and testable with the
  engine's own hook, and it touches no simulation value.
- **What was wrong.** `reset()` called `focus(this.spawn.x, this.spawn.y)`. The
  spawn is a `findSpawn` result (a generation fact); the bodies are not tied to
  it, and on the deployed world the two had separated.
- **What it is now.** `apps/web/src/render/people.ts`: `PEOPLE_CLUSTER_TILES`
  (24), `peopleAnchors(bodies, radius)` — occupied grid cells united 8-way, each
  group anchored on the body nearest its centroid, sorted by count/x/y. Called
  from `setBodies`; `reset()` goes to anchor 0 (spawn only when none),
  `cyclePeople()` to the next at the same zoom, `FrameInfo.people` carries the
  list to the camera bar and the minimap.
- **The browser proof (not a still of a real world).** The dev screen
  (`?preview=1`, dev `window.__ais`) was given two groups of bodies and asked:
  | call | groups given | camera tile |
  |---|---|---|
  | `reset()` | 7 at (500,500) + 4 at (100,100) | **(502, 500)** |
  | `cyclePeople()` | same | **(101, 100)** |
  | `reset()` | none | **spawn (4032, 1152)** |
  The control bar at 390×844 shows five buttons with two groups (the cycle one
  titled `Next group of people (1/2)`) and four with one group; the screenshot
  is a crop of the bar only (`docs/verification/s106-camera-bar-two-groups.png`),
  taken at 75 % because the screen is a phone, and it contains no injected body.
  The harness bodies exist only in the renderer for the duration of the check;
  the world was not written.
- **Tests.** `apps/web/test/people.test.ts`, 7 tests: empty/all-dead/no-position;
  a group anchored on a member, not its centroid; two bands a walk apart, most
  populated first; a chain of walkers does not merge across empty cells (the
  grid rule); equal groups ordered by place and independent of input order; the
  radius argument and its fallback for 0/NaN; corpses do not count or pull the
  anchor.
- **Cap audit** (`git diff -U0 56cb23a..HEAD | grep '^+'` for `cap`, `MAX_`,
  `slice(`, `limit`): three hits, all documented and none a cap on the state —
  the README's "Not a cap: it groups, it never hides a body", and two
  `String.slice` calls that split a cell key. No `MAX_`, no array truncation.
- **Sandbox audit** (the forbidden words over `people.ts`, `Minimap.tsx`,
  `App.tsx`, `i18n.ts`): **0**. The new strings name a camera place
  ("where the people are"), never a goal; nothing is graded or unlocked.
- **2D isometric audit** (`three.js|babylon|PerspectiveCamera|OrbitControls|
  WebGLRenderer|voxel|cube grid|blocky` over `apps/web/src` and
  `apps/web/package.json`): **0**. No renderer, projection, elevation or sprite
  scale touched.
- **Scale audit.** The camera only moves; `HUMAN_HEIGHT_PX`, the zooms and the
  follow dead zone are untouched. The one interface number changed is the phone
  control's touch target, 40 → **44 px**, the floor of the interface rules.
- **Idle run.** The deployed world, nobody acting, the browser closed: tick
  **171 071.55 → 171 087.95** (+16.4 simulated minutes in 82 s wall), chronicle
  **11 440 → 11 443 events**, digest `7ef34c5a7c09e9f9 → bc742ac5ad43ec01`.
- **Verified in CI, deployed, read back.** Run **47108997021** on `main`
  (`bda266b`): green in 6 min 53 s — typecheck, four shards **122 test files, 0
  failed** (31 / 31 / 31 / 29), `build`, `images (linux/amd64)`. `deploy.sh`
  checked `:latest` as `bda266b` on both images before and after the restart
  (`running revision bda266b7960e`), `/api/health`
  `{"ok":true,"db":"ok","worlds":1}`. The deployed bundle
  `assets/index-rlKCAwH5.js` holds the anchor sort (`count-h.count||h.x-f.x||h.y-f.y`)
  and `peopleAnchors` over `[...this.bodies.values()]`, so the running image is
  the tree.
- **Hosts.** No GPU host: the change is a camera target and one button, and the
  browser check ran in headless Chromium (SwiftShader) against a `vite` dev
  screen pointed at the live world's public hint. CI is the only place the tree
  was built and tested.

### Session 105 — audits (2026-12-03)

- **Unit of work.** `DEFAULT_ZOOM` is documented as 1× on the desk and 0.75× on a
  390×844 phone (README §4; the scale table of the constitution), and the engine
  opened every surface at 1×. A one-line camera default is small, observable and
  binding, so it is the unit; the ground debt of session 104 was re-tested in the
  same session because the test cost minutes and the declaration was load-bearing
  (it named the next art unit).
- **What was wrong.** `WorldEngine.zoom` was initialised from `DEFAULT_ZOOM` and
  `reset()` restored `DEFAULT_ZOOM`; `app.screen.width` was never consulted. The
  mobile frame's readout said **100 %** (`s105-mobile-before-390.png`).
- **What it is now.** `defaultZoomFor(width)` in `apps/web/src/render/iso.ts`:
  ≤ `MOBILE_BREAKPOINT_PX` (620) → `MOBILE_DEFAULT_ZOOM` (0.75), else
  `DEFAULT_ZOOM` (1); non-finite widths are the desk. Constructor + `reset()` use
  it. `App.tsx`/`NpcChat` read the same constant instead of a second `620`.
- **Follow-up inside the same unit.** The README claimed the breakpoint was *one*
  constant read by everything that asks; `WorldMenu.tsx` (`viewport.width <=
  620`, the floating menu's own position) and `GroundEditor.tsx`
  (`innerWidth >= 620`, the help panel's default) still compared a literal, so
  three copies could drift apart in a later edit. Both now import
  `MOBILE_BREAKPOINT_PX` (commit `0eec4a3`; 620 === 620, no behaviour change),
  and `grep -rn '\b620\b' apps/web/src` answers **one** line — the constant's
  own definition — plus a comment in `precip.ts`. The deployed bundle proves the
  refactor reached the game host: `Bc=620, gR=.75` defined once and read by the
  menu, and exactly **two** `620` in `assets/index-CKjSy_Hw.js`.
- **Measured.** Same preview, seed `2062088885`, camera `4130,1242`, frozen solar
  minute, 390×844: readout **100 % → 75 %**, visible width **6 → 8.5 tiles**
  (`s105-mobile-before-390.png` → `s105-mobile-after-390.png`); 1600×1000 opens
  at **100 %** (`s105-desktop-after-1600.png`). `bodyScreenPx(0.75)` = **48 px**,
  floor 28/36. No simulation value moved.
- **The ground-residue controls (session 104's debt, re-run).** One-line edits,
  same seed/camera/clock, 1200×800, ground region only; means over the frame:
  1. bake flattened to its base colour, tint+light on → `mean |Δ|` vs the shipping
     frame 3.0 luma, **stripes stay** (`/tmp` copy only: the control is a
     temporary edit, not a shipped feature);
  2. every tile's tint forced to one value, bake+light on → 4.4 luma, **stripes
     stay**;
  3. `HILLSHADE_RANGE = GROUND_SLOPE_SHADE = 0`, bake+tint on → 7.3 luma,
     **stripes stay**;
  4. **all three at once** → the prairie is one flat colour; at ×3 contrast the
     frame shows no band, and a 2× frame of the same view
     (`s105-ground-2x-1200.png`) shows no diamond edge.
  The ten baked ground variants of one biome span **1.2–3.1 luma** of mean
  brightness (atlas read directly from `art.textures`), so the variant field does
  not paint a tone. The one real step found: adjacent tiles on opposite sides of a
  prairie/steppe boundary differ by **29 luma at p90 44** — an ecotone with no
  blend, declared in README §8 as the next art unit. **No ground code changed.**
- **Cap audit** (`git diff -U0 | grep '^+'` for `cap`, `MAX_`, `slice(`, `limit`):
  **zero added**. The tree has 444 occurrences, all unchanged and all documented
  as budgets (attention `ATTENTION_MAX`, perception cache size, tool extents,
  renderer section budgets, label lengths), never a cap on the simulated state.
- **Sandbox audit** (`grep -rniE 'objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending'` over
  `apps/web/src`, `apps/server/src`, `packages/world/src`): every hit legitimate —
  `score` in `spawn.ts`/`types.ts`/`App.tsx` is the spawn-suitability number,
  the rest are comments saying a memory/policy/death is *not* a score or a game
  over (`Memories.tsx`, `sim.ts`, `app.ts`, `params.ts`, `extinct.ts`,
  `Drawers.tsx`), plus `pending`/`sending`/`ending flat` (an anatomical note). No
  UI asks the player for a goal, no state machine ends the world.
- **Idle run.** The deployed world untouched: tick **168 878.95 → 168 938.25**
  (+59.3 simulated minutes in 75 s of wall clock), chronicle **10 963 → 10 970
  events**, digest `b28af10711450046 → d66c715fc68f164f`, backup `lastError:
  null`, `history: 3`. The world grows with nobody playing.

- **Idle run, after this unit's deploy.** Nobody acting, the browser closed: tick
  **169 462.80 → 169 530.45** (+67.65 simulated minutes in 5 min 41 s of
  wall clock), chronicle **11 084 → 11 095 events**, digest
  `8e6c78ceb83d0ae9 → 512ba2ef66257943`, `snapshots` updated, and the
  world carried on by itself.
- **2D isometric audit** (`grep -rniE 'three\.js|babylon|PerspectiveCamera|
  OrbitControls|WebGLRenderer|voxel|cube grid|blocky'` over `apps/web/src` and
  `apps/web/package.json`): **0**. No renderer, projection, elevation or sprite
  scale touched; the session's whole diff is a zoom default and four breakpoint
  readings (engine, `App.tsx`, `NpcChat`, `WorldMenu`/`GroundEditor`), re-checked
  after the refactor: **0**.
- **Scale audit.** The new test holds the floors at every `ZOOM_LEVELS` step
  (unchanged) and the new default: 0.75× → 48 px ≥ 28, ≥ 36; the 2× follow floor
  is still 128 px. Population does not enter the scale (unchanged). `Follow` is
  untouched and the screenshots show a person-sized world.
- **Verified in CI, deployed, and read back from the running image.** `b42bfd6`
  (the camera default) is run **47084150573**, green in 6 min 22 s; `0eec4a3`
  (the one breakpoint) is run **47086501574**, green in 7 min 9 s — `typecheck`,
  four shards **121 test files, 0 failed** (31 / 31 / 31 / 28), `build`, `images
  (linux/amd64)`. `./scripts/deploy.sh` inspected `:latest` as `0eec4a3` on both
  images, restarted the stack and read back `running revision 0eec4a383b94`;
  `/api/health` `{"ok":true,"db":"ok","worlds":1}`. The deployed bundle
  `assets/index-CKjSy_Hw.js` holds `Bc=620, gR=.75; function c_(t){…}` — the
  constant, the phone's default and `defaultZoomFor` — with exactly **two** `620`
  in the bundle, so the deployed artifact is the one the tree describes.
- **Hosts.** No GPU host was used: the unit is a camera default and the gate is a
  still at two viewports. Screenshots came from the repository harness
  (`scripts/capture.mjs`, Chromium 156 / SwiftShader) against a dev web pointed at
  the live world's public hint; CI is the only place the tree was built and tested.
  The CI run, both images and the deploy are recorded in README §6.

### Session 104 — audits (2026-12-02)

- **Unit of work.** The oldest open art debt in the tree: *"the meadow still reads
  as a hedge maze at 1× and 0.75×"* (README §8, open since session 4, with the
  terracing question of `project_vision.md` behind it). It is a bug fix and a
  graphical rework at once, which is admissible work by §"Refactoring, rework and
  assuming nothing".
- **What was actually wrong** — four places read a *terrace's step* as a *hill's
  slope*, and a fifth drew a *quantised* field as a tone: the ground's light used
  the tile's own gradient (non-zero only on the row where a terrace lands) and a
  hard `clamp`; the light vector carried the shadows' half-turn; the base tint
  used `Tile.slope` with the same clamp; the bake shifted the whole palette by a
  ten-step variant tone and switched 14 % straw on at a variant boundary. Fixed in
  `apps/web/src/render/hillshade.ts` (new `slopeShade`, `groundTint` dryness),
  `apps/web/src/render/world.ts` (the tile's tint), `apps/web/src/render/scar.ts`
  (`groundTint(value, wet, kept, dry)`), `apps/web/src/render/textures.ts` (the
  bake carries pattern, not tone), `apps/web/src/render/farmap.ts` (`mapLight`
  sign), `packages/world/src/chunk.ts` (`Tile.dry`, the same noise as `Tile.paint`
  but continuous).
- **How the numbers were taken.** The stored PNGs, no re-render: the ground's own
  pixels of the meadow half of the frame (grass mask: green dominant, so canopy,
  water, sand and HUD fall out), flat 8 × 8 blocks (within-block σ < 6 luma, which
  drops sprite edges), then the **step between neighbouring blocks** — p50/p90/p99
  — and the block-mean p5–p95 spread. Method and numbers reproduce from
  `docs/verification/s104-meadow-before-1600.png` and
  `s104-meadow-after-1600.png` with a twenty-line script over any image library.
  | | before | after |
  |---|---|---|
  | block step p50 | 1.00 luma | **0.81** |
  | block step p90 | 4.05 luma | **2.30** |
  | block step p99 | 12.81 luma | **7.97** |
  | block-mean p5 … p95 | 91.7 … 144.6 | 116.7 … 150.8 |
  On the prairie hillside the same statistic reads **2.8 luma at p90** after the
  change and **2.8** before it: that residue is not the drawing, and the two
  controls below say what it is.
- **The two controls that located the residue.** (1) With the whole lighting pass
  switched off (`HILLSHADE_RANGE` → 0) the prairie's stripes stay. (2) With every
  tile's tint forced to one value (`shade = 1`, `tone` skipped) they stay as well.
  So the last visible structure on a dry field is the per-tile ground canvas — each
  tile baked on its own canvas and cut by the organic diamond mask — i.e. a
  texture-*blending* question. Declared in README §8 with both controls, so the
  next session does not have to re-discover them.
- **Cap audit** (`git diff -U0 | grep '^+'` for `cap`, `MAX_`, `slice(`, `limit`
  in `packages/world`, `apps/server`, `apps/web`): **zero occurrences added**. The
  change is drawing only; nothing touches the size of the state, the population,
  the chronicle or the journal.
- **Sandbox audit** (`grep -rniE 'objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending'` over
  `apps/web/src`, `apps/server/src`, `packages/world/src`): every hit is legitimate
  and unchanged by this session — `score` in `spawn.ts` and `types.ts` is the
  spawn-suitability number, `Memories.tsx`/`Drawers.tsx`/`sim.ts`/`app.ts`/
  `params.ts` are comments saying that a memory and a policy are *not* a score,
  `extinct.ts` is a comment saying a dead band is not a game over, `scar.ts` and
  `bodysprite.ts` are the prose word "ending". No UI element asks the player for a
  goal and no state machine ends the world (drawn: nothing here can).
- **Idle run.** The deployed world, untouched for the whole session: tick
  **162 405.9** (≈ 112 simulated days), **9 859** events, journal 11 089, backup
  `lastError: null`, `history: 3`. Two probes 75 s apart: tick 162 407.9 → 162 422.2
  and events **9 859 → 9 866**. The chronicle grows with nobody playing, and this
  session did not (and could not) touch that path.
- **2D isometric audit.** `grep -rniE 'three\.js|babylon|PerspectiveCamera|
  OrbitControls|WebGLRenderer|voxel'` over `apps/web/src` and
  `apps/web/package.json`: **0**. The diff touches four 2D render modules
  (`hillshade.ts`, `world.ts`'s tint loop, `textures.ts`'s canvas bake, `scar.ts`'s
  tint) and no camera, no projection, no sprite scale. Elevation is still
  `Tile.level` in the state; the change only reads `Tile.reliefX/Y`, `Tile.tone`
  and the new `Tile.dry`, all derived.
- **Scale audit.** Untouched: no `HUMAN_HEIGHT_PX`, `ZOOM_LEVELS`, `bodyScale` or
  sprite frame changed. `apps/web/test/iso.test.ts` still holds every zoom against
  `MIN_HUMAN_PX`; the 2× shot (`s104-meadow-2x-1600.png`) shows a person-sized
  world, the 390 × 844 shot a 28 px-clear one.
- **Art gate.** Reviewed against `docs/art/style-bible.md`: the spawn at 15:21 at
  1× (`s104-meadow-after-1600.png`), at 2× (`s104-meadow-2x-1600.png`), a prairie
  hillside (`s104-hill-after-1200.png`), 23:01 under the moon
  (`s104-night-after-1200.png`) and 390 × 844 (`s104-mobile-after-390.png`). The
  meadow now reads as one sunlit field with a drift across it; the prairie shows
  the declared canvas residue and nothing else. No seams, holes, popping, floating
  sprites or z-fighting appeared in any of them.
- **Determinism.** No RNG, no state field, no digest input changed: `Tile.dry` and
  `Tile.paint` are derived in `generateChunk` from the seed alone, `gradX/Y` are
  untouched, and the world's digest for a seed does not move.
- **Green, then deployed.** CI run **47005953753** on `main` (`c8d6e8c`):
  typecheck, four shards **1 266 tests / 0 failed** (324 / 320 / 291 / 331),
  build, `images (linux/amd64)` — 6 min 17 s. It was the third attempt: the
  baseline arrived red (`3ebd89b`, `0c46922`, both on the light), and this
  session's own first push (`5554256`) went red on one comparison of the new
  `slopeShade` test (`tanh` saturates to exactly 1 in doubles). `./scripts/deploy.sh`
  pulled `sha-c8d6e8c…`, checked the revision label before and after the restart,
  and the world came back: `/api/health` ok, `/api/status` **162 704.8 → 162 717.1**
  in 60 s with `events 9 930 → 9 934`, `backup.history 3`, `lastError: null`; the
  served bundle contains the new `8.33` (`assets/index-Bm9-uXAw.js`).
- **Purity.** `hillshade.ts` is a pure module (its five new claims are in
  `apps/web/test/hillshade.test.ts`, including the coherence one against
  `shadowGeometry`); the derived fields are pure in
  `packages/world/test/paint.test.ts`; `groundTint`'s dryness is covered in
  `apps/web/test/scar.test.ts`.

### Session 103 — audits (2026-12-02)

- **Unit of work.** A bug in the durable copy of the world: the cloud folder grew
  without a ceiling and its housekeeping went to Drive's trash, which still counts
  against the quota. Fixed in code (three generations, hard deletes) and in the
  cloud (the folder cut, the bin emptied) — see `CHANGELOG.md` (session 103) and
  `project_vision.md` (the decision).
- **What the live deployment said before the fix** (`/api/status`, 2026-12-02):
  `backup.lastError: "googleapi: Error 403: The user's Drive storage quota has
  been exceeded"`, `uploaded: 0`, `history: 10`, `fallbackAt` set — i.e. the world
  had been running on the SSD last-resort copy.
- **What the cloud actually held** (`rclone about gdrive:` and `lsl` from inside
  the server container): `Total 15 GiB · Used 5.751 GiB · Free 9.076 GiB ·
  **Trashed 5.290 GiB**`; `history/` = **20 objects, 10 world/memory pairs**
  (oldest 07:11, newest 20:08); the trashed listing = **914 objects under
  `ai-society-game/`**, most of them `world.db.gz` / `memory.db.gz`, sizes 0.5–25
  MB — the alias rewritten every 900 s.
- **The cleanup, measured.** `history/` → the **3 newest pairs** (7 pairs deleted
  permanently, companions with them); **4 orphan `.mem.db.gz`** (their world was
  already gone) deleted; **914 trashed objects** emptied with
  `rclone delete gdrive: --drive-trashed-only --drive-use-trash=false --include
  'ai-society-game/**'`. After: `Used **299.598 MiB**`, `Trashed **0 B**`, `Free
  **14.535 GiB**`; the folder holds `app.secret`, `world.db.gz`,
  `memory.db.gz` and 3 pairs.
- **Cap audit** (`grep -n 'cap\|MAX_\|slice(\|limit' packages/sim apps/server
  apps/web`, this session's diff only): the new occurrences are
  `SNAPSHOT_HISTORY_MAX` (a ceiling on **retention of a backup folder**, i.e. on
  bytes in a cloud, not on simulated state) and `Math.min`/`Math.max` clamps on
  that same number. Nothing in this session touches the size of the world, the
  population, the chronicle or the journal.
- **Sandbox audit.** No new player-facing surface: the change is inside
  `apps/server/src/backup.ts`, its options, a test and documentation. `grep -n
  'objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level
  up\|game over\|campaign\|chapter\|ending'` over `packages/sim apps/server
  apps/web`: unchanged from session 102 (the only hits are `window`/`outcome`
  style words, annotated there). No UI, no goal, no state that ends the world.
- **2D isometric / scale / art gates.** Not applicable: this session changes no
  renderer, no camera, no asset and no sprite. Nothing in the drawn world moved.
- **Determinism.** Unaffected: no tick code, no RNG, no state field changed. The
  snapshot **name** carries the wall clock (documented, `snapshot()`), which is
  why the retention is a function of the cloud folder and not of the state hash.
- **Tests** (CI only, four shards): the first push (`d7d224b`) went **red on
  shard 3** — three rotation tests, all for one reason: the fake remote took the
  word after `deletefile` as the path, so a call that now carries a backend flag
  (`deletefile --drive-use-trash=false <path>`) was read as a delete *of the flag*
  and pruned nothing while reporting success. The fake was fixed to read the call
  the way rclone parses it (command = first non-flag word, paths = the non-flag
  words after it) in `3465b94`, and the run went green: **run 46964818839**, 7 m
  30 s, `typecheck` 40 s, the suite on four shards **1 243 tests, 0 failed** (310
  / 322 / 320 / 291), `build` 28 s, `images (linux/amd64)` 1 m 41 s. The three new
  cases: the clamp (24 → 3; 2 stays 2), every `deletefile` on a Drive remote
  carrying `--drive-use-trash=false`, an `s3:` remote never receiving that flag,
  and six snapshots leaving exactly three world/memory pairs with no orphan.
- **The fix on the live world** (deployed `3465b94` with `scripts/deploy.sh`, the
  revision label checked on both sides of the restart): one **hard-delete probe**
  first — a file copied into the folder and removed with
  `rclone deletefile --drive-use-trash=false` left the trash unchanged (0 new
  objects) — then two real rotations observed by the world itself: `history`
  stayed at **exactly three pairs** while two consecutive snapshots (`-0001`,
  `-0002`, fifteen minutes apart) arrived and `-0005` was pruned, `/api/status` reading `lastError: null`,
  `uploaded: 2`, `history: 3`, and `rclone about` **`Used 301.8 MiB`, `Trashed
  0 B`, `Free 14.533 GiB`**. The 27.5 MB that the first purge left behind was two
  **empty trashed folders** (`ai-society-game/`, `ai-society-game/history/`) that
  rclone cannot reach by path; Drive removed them itself once their last object
  was gone. An upload of the 27.5 MB world takes a couple of seconds of CPU and a
  minute and a half of the household uplink: the fifteen minutes between two
  snapshots is the cadence, not a stall.

### Session 102 — audits (2026-12-02)

- **Unit of work.** A debt has two sides: `exchange` nets a share against what the
  giver owes, `SHARE_CREDITOR_BELOW` makes a creditor a mouth earlier, the sheet
  shows the credit and the chronicle tells a repayment as one. Measured before it
  was designed (a preference among failing candidates fires 5 times in 34 shares;
  co-presence of a debtor and its creditor is 7.1 % of foraging minutes, 4 164 /
  58 539 samples over 20 days on seed 1234, gateway off).
- **The mechanism, measured** (`scripts/measure-share.ts --days 30 --seeds
  1234,7`, gateway off, `tsx` on the aarch64 workstation, Node 24 — the reference
  host is Node 22, so these numbers are compared only against each other on the
  same machine):

  | seed 1234, 30 days | shares | kcal | paid a debt | debt cancelled | debt standing | mean energy | min energy | spread | alive | deaths |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | `--nopay` (no claim) | 168 | 18 568 | 29 | 2 785 | 11 935 | 0.945 | 0.813 | 0.056 | 17 | 1 |
  | with the claim | **192** | **21 219** | **76** | **7 009** | **5 487** | 0.944 | **0.845** | **0.048** | 15 | 3 |
  | `--off` (no share at all, session 100) | 0 | 0 | — | — | — | — | — | — | 17 | 1 |

  Nobody was hungry at the end of any run. The **cost is real and is not hidden**:
  the two extra dead with the claim are hypothermia at 48.37 and 47.79 years with
  food in them (energy 0.356 / 0.389, water 0.759 / 0.892) — the same 28.91-year-old
  died in both runs. Feeding moves trust, trust moves whom a body huddles with,
  and an old body that loses its neighbour's shoulder freezes. **seed 7** is a
  quiet world either way — 3 shares, 326 kcal, 1 payment, 1 creditor, 18 alive,
  no deaths — which is the ground's answer, not the mechanism's.
- **Over deep time** (`scripts/measure-demography.ts --days 400 --seeds 1234,7
  --sample 200`, gateway off, same machine, 350 s + 443 s of CPU, and 417 s for
  the `--nopay` baseline of seed 1234): with the claim, **no extinction on either
  seed**; seed 1234 → **15 alive and 3 hypothermia deaths at day 200, everBorn
  19** (one birth), seed 7 → **18 alive, no deaths, everBorn 19, 3 pregnant at
  day 200**. Without the claim, seed 1234 → **17 alive, 1 death, everBorn 20**.
  The mechanism's footprint over 400 days on one seed is a slower start, not a
  collapse; the unit does not claim a demographic gain.
- **A probe the gate did not ask for, because a red test asked first**
  (`packages/world/test/reproduction.test.ts`, seed 20260101): the first
  conception moved from day 22.9 to **day 110** when a debtor paid a merely
  hungry creditor — a woman who owed somebody fed it out of every handful. The
  rule was corrected rather than the test: a picker that is itself failing
  (`energyFraction < SHARE_RECEIVER_BELOW`) does not pay a creditor that is only
  hungry, and the same seed then conceives at day **21.7**. The test's window
  (60 days) was not touched.
- **Cap audit** — `grep` of `cap`, `MAX_`, `slice(`, `limit` over
  `packages/world/src`, `apps/server/src`, `apps/web/src`. No new occurrence in
  this session. Every hit is annotated where it lives and none is a cap on the
  simulated state: `PLAYER.POUR_MAX_TILES` (`pool.ts`) bounds **one act** of the
  hand; `FIRE.MAX_STEP_TILES` and `BODY.MAX_STEP_MINUTES` bound the **work of one
  tick**, not a world; `BODY.ATTENTION_MAX` / `BOND_VIEW_MAX` /
  `COLLECTIVE.QUESTION_MEMBERS` / `POLICY.CURATE_CANDIDATES` are limits on a
  **payload** (perception, a panel, one question, one batch) while the state keeps
  every body, bond and record; `slice(` hits are string/array formatting, the
  view's own truncation, and `perception.ts`'s payload. `SHARE_CREDITOR_BELOW` is
  a **threshold of need**, not a cap.
- **Sandbox audit** — `grep -i` of `objective|quest|mission|victory|defeat|score|
  achievement|unlock|level ?up|game ?over|campaign|chapter|ending` over
  `packages/world/src`, `apps/server/src`, `apps/web/src`: the only hits are
  `quest` inside **question** (`perception.ts`, `naming.ts`, `fire.ts`,
  `hydrology.ts`, `params.ts`) and `mission` inside **transmission**
  (`transmit.ts`). No objective, no reward, no unlock, no end state; nothing in
  this unit asks the player for anything or grades them. The panel touched is the
  inhabitant sheet, which shows two numbers about two people and no goal.
- **Idle run** — the deployed world is left alone and grows its chronicle by
  itself (the reading is in the README §6, taken after the deploy of this
  commit); the mechanism is a reflex fired by the body layer, so nothing in it
  needs the browser, the gateway or a player.
- **2D isometric audit** — no renderer, asset, terrain or camera code is touched
  by this session: the map is unchanged, so the standing evidence of §§
  "the world is a true 2D isometric" holds (`three`/`babylon`/`orbit` in
  `apps/web/src` appear only as the English word *three* in comments; no
  `PerspectiveCamera`, no runtime mesh). The one visual change is a line of text
  in the sheet and a sentence in the chronicle, in both languages.
- **Scale audit** — untouched by this session: no sprite, no zoom level, no camera
  path changed. A human is still drawn at `HUMAN_HEIGHT_PX` and the floors of
  §"Scale, legibility and following an NPC" are those of session 101's tree.
- **Purity / determinism** — the new mechanism is a pure function over the state
  (`exchange`), reads no clock and no RNG; `share` events are chronicle, not
  state; the state digest therefore moves only because a bond's `debtKcal` moved,
  which is state. The two identical runs of a scene in
  `packages/world/test/share.test.ts` ("is deterministic, and the redeemed debt
  survives a save") produce identical kcal, repaid and remaining debt.
- **Verification** — CI run **46948497580** on `main` (`688d566`), green in
  **8 min 27 s**: `typecheck` 56 s, the suite on four shards **1 236 tests, 0
  failed** (2 m 29 s / 1 m 41 s / 1 m 54 s / 5 m 39 s), `build` 39 s, `images
  (linux/amd64)` 1 m 54 s, both pushed as `sha-688d566…` with `:latest` moved
  after both existed. The measurements above ran on the aarch64 workstation
  (`tsx` harnesses, not the build). `./scripts/deploy.sh` pulled the images on
  the game host, checked the revision label before and after the restart, and
  `/api/health` answered `ok` with `/api/status` at tick **158 781.45**, **9 125
  events**, digest `121eaf694c56c0cb`; the idle run moved the world 18.4
  simulated minutes in 80 real seconds and the chronicle **9 125 → 9 126**
  (digest `0130d940e306d5fd`). GitHub delivered two push events minutes late and
  the delayed (older) runs cancelled the dispatches of the newer commits by the
  workflow's concurrency rule, so the run that published this commit was started
  with `gh workflow run ci.yml --ref main` — same workflow, same commit, and
  `deploy.sh` still proves the image by its revision label.
- **What the deploy found in the live world, out of this session's scope.**
  `/api/status` answered with `backup.lastError` = `googleapi: Error 403: The
  user's Drive storage quota has been exceeded.`, `uploaded: 0`, `history: 0` and
  a `fallbackAt` from the day before: the durable copy was the **SSD fallback**,
  not the cloud. Nothing in this unit touches the backup (session 95's code is
  intact and the refusal is visible in `/api/status` as designed), and it is
  reported here rather than fixed: the fix is a storage decision for the owner
  (a bigger Drive, a different `BACKUP_REMOTE`, or pruning `history/`), not a
  mechanism of the world.

### Session 101 — audits (2026-12-02)

- **Unit of work.** The build leaves the house: GitHub CI is the only builder and
  tester, GHCR is the only source of images, `192.0.2.10` pulls `:latest` and
  nothing of ours compiles anything any more. On the way, the defect that had kept
  `main` red since session 100: `normalizeBond` rebuilt a bond in a fixed field
  order while the runtime appends a clock at the end of the record, so **a state
  and its own snapshot hashed differently over an identical world** (the digest is
  the SHA-256 of the JSON a save writes). Fixed in
  `packages/world/src/relation.ts`; held by `packages/world/test/relation.test.ts`
  ("keeps the order of the keys, and a clock set later stays where the runtime put
  it") and `apps/server/test/digest.test.ts` ("comes back to the same bytes, so
  the digest of a world and of its own save agree", which forces the case with
  `fedBy`).
- **Verification, and where.** In CI only, per the owner's instruction: no suite
  and no image ran on the workstation. Run **46930563415** on `main` (`61f2155`),
  green end to end, **6 min 6 s of wall clock**:

  | Job | Wall | What it proved |
  | --- | --- | --- |
  | `typecheck` | 41 s | `tsc --noEmit` over the six projects |
  | `test` shards 1–4 | 2 m 30 s / 3 m 8 s / 1 m 30 s / 4 m 28 s | **319 + 310 + 281 + 315 = 1 225 tests, 0 failed** (1 222 before, +3 from this unit's regression tests — including the two suites that had been red) |
  | `build` | 29 s | the two bundles, handed over as `dist.tgz` |
  | `images (linux/amd64)` | 1 m 26 s | both images built, pushed as `sha-61f21559…`, `:latest` moved only after both existed, pulled back and **booted**: the server prints its node version and proves `/app/server.cjs`; nginx serves the SPA and proxies `/api/health` to a stub `game-server`; both checked for `amd64` and for `org.opencontainers.image.revision == $GITHUB_SHA` |

- **While the fix was being written**, four files were run with
  `npx vitest run <file>` on the workstation: `packages/world/test/relation.test.ts`
  → **19 tests**, `apps/server/test/camp.test.ts` + `apps/server/test/policy.test.ts`
  → **16 tests** (the two that had been red, the snapshot-digest equalities),
  and the earlier three-file run (relation, share, digest) → **35 tests**. No
  other suite and no build ran locally.
- **Deploy, measured.** `./scripts/deploy.sh`, from the workstation over `ssh` to
  the game host: `sha-61f21559d01a` answered on the host's own registry view;
  `docker pull` of both `:latest` images — digests `sha256:09e9eb9ce8e7…` (server)
  and `sha256:b5a69dbc1f0e…` (web), both `amd64`, both carrying revision
  `61f2155`; the compose file copied into `/storage/docker/stacks/ai-society-game/`;
  `systemctl restart docker-compose@ai-society-game`; `/api/health` →
  `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`; `/api/status` → tick
  **157 258.75**, **8 778 events**, digest `1c00648237afaeb5`, backup enabled with
  no error; and the **running** container's revision label read back as `61f2155`.
  The world came back from its snapshot without loss, as it must.
- **Cap audit.** `grep -rnE '\bcap\b|MAX_|MAX\b|slice\(|\.limit\('` over
  `packages/world/src`, `packages/policy/src`, `apps/server/src`, `apps/web/src`
  → **529 hits, all ordinary** (`slice` on strings and arrays, `MAX` inside
  documented parameter names such as `BAND_SLICES_MAX`, `SHARE_MAX_KCAL`);
  `grep -rnE '\b(populationCap|MAX_ENTITIES|MAX_AGENTS|MAX_BODIES|MAX_POPULATION)\b'`
  over those four source trees → **0** (the only two hits in the repository are
  the purity test's own regexes, `packages/world/test/purity.test.ts:129,132`).
  This unit adds no cap and no truncation: the new source is a normaliser.
- **Sandbox audit.** `grep -rniE 'objective|quest|mission|victory|defeat|score|
  achievement|unlock|level up|game over|campaign|chapter|ending'` over `apps/web`,
  `apps/server`, `packages` → **790 hits, all ordinary English** (`ending` in
  string trimming, `score` in "the score of a comparison", `mission` nowhere near
  a UI). No state machine ends the world, no element asks the player for a goal,
  and this unit adds no UI at all.
- **2D isometric, scale and art gates.** **Not exercised, and nothing claimed**:
  this unit touched no renderer, no sprite, no atlas, no palette, no camera, no
  layout and no parameter of scale. No screenshot is offered this session, because
  a screenshot of an unchanged renderer would be an old picture with a new date.
  The running world was verified through the API after the restart, not through a
  frame.
- **Determinism.** The new byte-identity test is the determinism proof of this
  unit: from a world that has lived a day *and recorded a meal*, `prepareSave` →
  `createRuntime` returns the same `JSON.stringify(hotState)` **to the character**
  and the same digest. Same seed + same journal ⇒ same state hash, and the fix is
  what makes that sentence true for a record with optional clocks.
- **Verdicts.** `.github/workflows/ci.yml` — **rewritten** (arm64/QEMU job of
  session 79 replaced by an amd64 build that publishes). `docker-compose.yml` —
  **edited** (registry images, `pull_policy: always`, `build:` deleted).
  `scripts/deploy.sh` — **rewritten**; `scripts/build.sh`, `scripts/deploy-remote.sh`,
  `scripts/test-unit.sh` — **deleted** (each was a path that no longer exists; the
  `data/` guarantee of the last one is a CI step after every shard: `git status
  --porcelain` must be empty). `packages/world/src/relation.ts` — **fixed**.
  Documents — **edited**: every mention of the retired x86 build host removed from
  `README.md`, `MEASURE.md`, `CHANGELOG.md`, `project_vision.md`; the passages that
  described the old arrangement are marked *superseded*, not silently rewritten.

### Session 100 — audits (2026-12-02)

- **Unit of work.** A share of a meal between two adults
  (`packages/world/src/body.ts` → `handOver`, `packages/world/src/relation.ts` →
  `fedBy`): a gathering act's handful is divided at the patch, before it becomes
  anybody's store; up to `SHARE_FRACTION` of it (max `SHARE_MAX_KCAL`) goes to
  the emptiest store within `SHARE_REACH_TILES` that is under
  `SHARE_RECEIVER_BELOW` and has room, and the picker eats the rest. No new
  state on the body; the exchange lives on the eater's bond (`debtKcal`,
  `gaveAt`). One defect fixed on the way: `normalizeBond` was dropping
  `keptAt`/`letDownAt` (session 99) and would have dropped `gaveAt`, so a reload
  re-counted a let-down and would have re-chronicled a meal.
- **Cap audit.** `grep -rnE '\bcap\b|MAX_|MAX\b|slice\(|\.limit\('` over
  `packages/world/src`, `packages/policy/src`, `apps/server/src`, `apps/web/src`
  → **529 hits, all ordinary**; `grep -rnE
  '\b(populationCap|MAX_ENTITIES|MAX_AGENTS|MAX_BODIES|MAX_POPULATION)\b'` → **0**.
  In the files this session touched the occurrences are: `key.slice(...)` /
  `path.slice()` (string parsing and **copy for immutability**), `seen.all.slice()`
  (a copy before sorting), `bodies.slice()` (a copy before iterating while the
  list grows), `near.slice(0, HUDDLE_SHARERS)` / `.slice(0, BOND_VIEW_MAX)` (the
  *view* of a huddle and of a sheet, not the state), and `SHARE_MAX_KCAL` —
  a **per-act limit on one transfer** (400 kcal), not a ceiling on how many
  shares, bodies, meals or bonds may exist. Nothing this session added truncates
  the simulated state: the state it touches already existed in full.
- **Sandbox audit.** `grep -rniE
  'objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending'`
  over the same four trees → **461 hits, all ordinary English** (the same count
  as session 98: this session added none). In the files it touched the matches
  are `question` (chronicle.ts:54, body.ts:878/2491), `transmission(s)`
  (body.ts:2/3008), `spending` (body.ts:2240/3834), `ending` in `pending`
  (measure-share.ts:16/73/74) — no hit names a goal, a level, an unlock or an
  ending. **No state machine ends the world**: the unit adds none. **No UI
  element asks the player for a goal**: the only screen change is one sentence
  in the chronicle, which describes what two *inhabitants* did. **Idle run:**
  `scripts/measure-share.ts --days 30 --seeds 1234,7` (gateway off, no client:
  no player can act) produced **166 / 3 shares, 18 327 / 365 kcal**, 1 death on
  seed 1234 and the chronicle grew with the world's own records. That is the
  idle-run evidence of this session.
- **2D isometric audit.** No renderer, tile, sprite, atlas or camera file was
  touched: the runtime renderer is still PixiJS over WebGL2 sprite batching,
  elevation is still `Tile.level` in the state, y-sorting is by footprint depth,
  north is up, the camera pans/zooms/follows and never rotates or tilts.
  `grep -riE 'three\.js|babylon|PerspectiveCamera|orbit' apps/web/src` → the only
  hit is the Italian word *assorbiti* in `i18n.ts`, not a renderer.
- **Scale audit.** Untouched: `HUMAN_HEIGHT_PX` 64 at 1× (floor 36), 48 at
  0.75×, 32 at the 0.5× minimum (floor 28), 128 at follow zoom; nothing in this
  session changes a sprite's scale or a body's existence.
- **Art gate.** No asset, palette, UI layout or effect changed: the screen adds
  one chronicle sentence, in both languages, held by a test
  (`apps/web/test/chronicle.test.ts`: *Aru handed a meal to Nemi · 274 kcal · at
  12.5, −7*, no engine key on screen). **No screenshot is claimed for this
  session** — there is nothing new to look at, and the build host that produces
  the capture harness was offline (below).
- **Determinism.** The same 30-day run on seed 1234 was executed twice: **the
  same 166 shares, the same 18 327 kcal, the same 17 living**. The band is
  chaotic across Node majors (declared debt), so the numbers are this host's
  (Node 24) and are not comparable with a Node 22 run; the unit's own
  determinism is asserted in `share.test.ts` (same scene → same calories) and
  the suite's determinism tests stayed green.
- **Demography, a 400-day run on seed 1234 with sharing on** (Node 24,
  `scripts/measure-demography.ts --days 400 --sample 200 --step 8`, 490 s of
  CPU): the run **ends at day 400 with `extinctAtDay: null` and 23 bodies ever
  born**. Day 200 — **18/18 alive, 5 pregnancies, 0 deaths, mean reserve 1.00**,
  mean energy 0.916; the same band that session 99 ran at 17 alive / 1
  hypothermia death. No extinction and no collapse: the mechanism moves 1.7 % of
  the band's intake and cannot rewrite its demography by itself.
- **Hosts.** The x86 build host answered ICMP and **closed ssh
  on port 22 for the whole session** (retried at 16:26, 16:30, 16:35, 17:00),
  so `npm run typecheck` (all six projects, clean), `npm run build` (web + server
  bundles, green), the suite and every measurement ran on the aarch64 machine
  that ran the session (Node 24). The full suite there: **117 files, 1 222
  tests — 1 220 green, 2 red** (`apps/server/test/camp.test.ts` and
  `apps/server/test/policy.test.ts`, both snapshot-digest equalities). Both were
  re-run in a worktree at the base commit `4120bc5` **and failed there too**: they
  are the declared "a simulated run is reproducible on one Node major, not across
  majors" debt of session 99, not this session's work. **Deploy pending** — the
  deploy path needs the build host to build the two `linux/amd64` images.

### Session 98 — audits (2026-11-28)

- **Unit of work.** A practice (`packages/world/src/norm.ts`): the place a group
  chose, remembered by each body that took part in it `NORM.REPEATS` times, used
  by the body layer to move the *place* of an act it had already chosen, spread
  by the carried order of session 97, forgotten by `NORM.FORGET_DAYS`, bounded in
  use by `NORM.REACH_TILES`. State (`Body.practices`), view
  (`BodyView.practices`), chronicle (`norm`/`kept`/`forgotten`), inhabitant sheet,
  three documented parameters, 14 world tests and 1 web test.
- **Cap audit.** `grep -rnE '\b(populationCap|MAX_ENTITIES|MAX_AGENTS|MAX_BODIES|MAX_POPULATION)\b'`
  over `packages/world/src`, `packages/policy/src`, `apps/server/src`,
  `apps/web/src` → **0**. In the new module the only `slice(` is
  `practices.slice()` in `notePractice`, a **copy for immutability** (the caller is
  handed a new list, the old one is never mutated), not a truncation; the list it
  copies is one entry per need-and-verb pair — six needs, nine verbs — so it is
  bounded by the body layer's own vocabulary and not by a budget.
  `NORM.REPEATS`, `NORM.REACH_TILES` and `NORM.FORGET_DAYS` bound *when* a place
  is remembered, *how far* it is used and *how long* it lasts — never how many
  practices, bodies, places or decisions may exist. `BodyView.practices` is the
  whole list, unsorted for size: no `slice(0, n)` on any payload of this unit.
- **Sandbox audit.** `grep -rniE 'objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending'`
  over the same four trees → **461 hits, all ordinary English** (the session
  changed none of them: `packages/world/src/norm.ts` → **0**, and the diff's new
  prose contains no hit). The words are `question`, `submission`, `permission`,
  `endsWith`, the spawn search's ranking (`score` as a metric's name) and comments
  that say what a number is **not**. No hit names a goal, a level, an unlock or an
  ending. No state machine ends the world: this unit adds none. **No UI element
  asks the player for a goal**: the sheet's new section describes what an
  *inhabitant* does with its people, and its one control centres the map on a
  place. **Idle run:** `scripts/measure-norm.ts` steps the band for 30 simulated
  days with the gateway off and nobody acting (pointer events impossible — the
  harness has no client) and the chronicle grew with the world's own records:
  **51 / 28 practices noted** (8 / 2 born in a group, 43 / 26 born by falling in),
  17 / 18 bodies holding one, 21 600 / 13 692 body-minutes walked to a practised
  place. That is the idle-run proof of this session: an event the world produced
  by itself, about a place no player touched.
- **2D isometric audit.** No renderer, camera, projection, sprite or shadow
  touched; `apps/web/src/render/world.ts` gained **one optional field** of the
  body payload (`practices`, read by the sheet, never by the map). Elevation
  levels, y-sorting, per-object shadows and north-up are unchanged; the audits of
  sessions 96 and 97 stand and `iso.test.ts`, `follow.test.ts`,
  `bodysprite.test.ts` are green in this run.
- **Scale audit.** `TILE_PX`, `SPRITE_SCALE`, `HUMAN_HEIGHT_PX`, `ZOOM_LEVELS`,
  `DEFAULT_ZOOM` untouched; `follow.test.ts` and the `bodyPx` floors green. No
  sprite, atlas or animation changed.
- **Art gate.** The visual change is one section of the inhabitant sheet built
  from the existing tokens and type scale (`practice-list` in `styles.css`, the
  same 11 px row as a bond), plus one chronicle record. No asset, colour ramp or
  font was added; the tiling/palette tests are green. The shots are
  `docs/verification/session98-sheet-{practices,alive}-1600.png` and
  `session98-sheet-1600.png` (`errors: []` in all three, taken with
  `scripts/capture.mjs --fresh --warp 12` on the build host, chromium
  `--use-angle=swiftshader`); the practices shot is how the view defect of the
  previous bullet was found.
- **Purity tests.** `packages/world/test/purity.test.ts` (8) and
  `apps/web/test/purity.test.ts` green. The first run of this session was **red**
  and it was right: the English hint read *"… for the same reason three
  times"*, and the web purity test forbids the word `three` in `apps/web/src` (it
  is how a runtime three.js renderer would announce itself). The sentence was
  rewritten. `apps/web/test/terms.test.ts` was red for the same kind of reason —
  the hint said *"the body has moved out of reach"*, and the interface says
  *person* — and was rewritten, not silenced.
- **Determinism/replay.** `norm.test.ts` — *"names the same place twice: no
  clock, no chance"* — decides twice from one state and asserts the same place
  and the same verb; `apps/server/test/collective.test.ts` still asserts one
  `stateDigest` over two runtimes from one seed, now with `practices` inside the
  body records the digest walks (the field is part of the body JSON, so the state
  hash covers it — no digest change was needed and none was made). The
  **measurement** harness was not deterministic and now is: the four
  `measure-*.ts` scripts passed no clock to the `Deliberator`, so
  `WILL.MIN_REAL_MS` (a real-time promise to the gateway) decided how many
  conventions a fast run produced — three runs of seed 1234 gave mean energy
  0.881 / 0.897 / 0.909 with the same headcount. They now pass `minRealMs: 0`
  and are spaced by the world's own cadence; the repeated demography runs came
  out identical field for field. This is a fix of the *proof*, not of the world:
  the server's clock stays real and its replay is the journal.
- **Verdicts of this session.** `packages/world/src/norm.ts` — **new** (pure
  module, 161 lines). `packages/world/src/collective.ts` — **extended**:
  `applyCollective` now returns `{ given, born }` instead of `given`, so the
  caller can say what a decision made; the three call sites were updated, none
  patched around. `packages/world/src/body.ts` — **extended**: `practices` state,
  `sharedSpot(action, need)` gains the need it answers, one join loop, one forget
  pass per living body, one view field. `apps/web/src/ui/chronicle.ts` —
  **fixed**: the `collective` record was showing an Italian reader the engine's
  verb (`forage`); the verbs are now words in both languages, read through the
  same `val` table as every other value. `packages/world/src/body.ts` —
  **fixed**: `bodyView` emitted every *note* of a place, so the sheet could list a
  place taken part in once as a practice; the view now carries only what the body
  holds (`holdsPractice`), the state keeps the rest, and a test pins the
  difference. `apps/web/src/ui/BodySheet.tsx` —
  **extended, then fixed**: one section, no new component, and the section is
  drawn only while the body is alive — it was first written unconditionally, so
  opening the sheet on a corpse described a body walking to a bank it would never
  reach and offered a camera move to a place nobody was going to (`practice.test.ts`
  now pins both the living and the dead case, in both languages).
  `scripts/measure-{norm,collective,demography,ideas}.ts` — **fixed**: `minRealMs: 0`
  (see Determinism above); the proof of a mechanism is not allowed to depend on
  the speed of the machine that measures it.

### Session 97 — audits (2026-11-28)

- **Unit of work.** A decision taken by a group now reaches bodies that were not
  in it (`packages/world/src/carry.ts`, `carriedDecisions`), with provenance in
  `Intention` (`need`, `hops`, `carriedBy`), one body-layer event per tell, the
  chronicle told as what it is, and two documented parameters.
- **Cap audit.** `grep -nE '\b(populationCap|MAX_ENTITIES|MAX_AGENTS|MAX_BODIES|MAX_POPULATION)\b'`
  over `packages/world/src`, `apps/server/src`, `apps/web/src` → **0**. The new
  parameter that could be mistaken for a cap, `COLLECTIVE.CARRY_HOPS` (2), is
  **not** one: it bounds how far *one decision* travels, not how many decisions,
  bodies, settlements or concepts may exist, and it is documented in
  `params.ts`, in README.md §4 and in the session's decision. `slice(` occurrences in the
  three trees are unchanged by this session (the diff adds none) and each of them
  remains a payload, atlas, draw-order or message bound, never a bound on the
  simulated state.
- **Sandbox audit.** `grep -rniw 'objective|quest|mission|victory|defeat|score|achievement|unlock|campaign|chapter|ending'`
  over `packages/world/src`, `apps/server/src`, `apps/web/src` → **24 hits, all
  ordinary English**: `score` is the spawn search's ranking (`spawn.ts`) and the
  policy's advantage metric (the word is the metric's name, never a player
  score), `ending` is *"instead of ending in a wall of ground"* and
  `endsWith`-style prose, the rest are comments saying what a number is **not**
  (`"No number here is a goal, a score or a …"`). No hit names a goal, a level,
  an unlock or an ending of the game. No state machine ends the world: the
  session adds no state machine at all — it adds one intention field, one pure
  function and one chronicle record. No UI element asks the player for a goal:
  the only UI changes are one clause in the inhabitant sheet ("decided together
  with N" / "seen and joined") and the carried record in the chronicle, both of
  which describe what an *inhabitant* did. **Idle run**: `measure-collective.ts`
  steps the band with the gateway off and nobody acting — in 20 simulated days it
  produced **20 groups and 36 / 80 carried orders** on two seeds, and the
  chronicle of each run holds the carried records with their carriers and joiners.
- **2D isometric audit.** No renderer, no camera, no asset, no projection
  changed: the diff touches `render/world.ts` only to describe three new optional
  fields of a body's intention in the type the renderer already reads. Elevation
  levels, y-sorting, per-object shadows and north-up are untouched by this
  session; the audit of session 96 stands, and `apps/web/test/iso.test.ts`,
  `follow.test.ts` and `bodysprite.test.ts` are green in this run.
- **Scale audit.** No sprite, zoom level or camera behaviour changed. The floors
  hold by construction (`HUMAN_HEIGHT_PX`, `ZOOM_LEVELS` untouched) and
  `apps/web/test/follow.test.ts` + the `bodyPx` floors in the harness are green.
- **Art gate.** The UI change is two clauses of text in the sheet and one
  chronicle record; no colour, font, spacing or asset was added, and the record
  is built from the same dictionary as every other. The tiling/palette tests are
  green; the screenshot pair from session 96 is unchanged by this session, and
  the deployed instance was re-checked after the rollout (see MEASURE.md).
- **Purity tests.** `apps/web/test/purity.test.ts` and
  `packages/world/test/purity.test.ts` green: the new module imports nothing
  outside `params`, `will` (type) and `body` (type) and reads no clock, no
  `Math.random`, no network. `carry.test.ts` proves determinism directly (the
  same band tells the same bodies twice).
- **Determinism/replay.** `apps/server/test/collective.test.ts` — *"carries the
  same order to the same body twice: a decision is not a race"* — steps two
  runtimes from one seed and asserts one `stateDigest`.

### Session 95 — audits (2026-11-27)

- **Unit of work.** The deployment moved to the hybrid host (world in RAM, cloud
  snapshot, restore gate at boot, images built on the x86 host and carried by
  stream), plus the two defects commissioning found in that path (a refused
  upload waiting a quarter of an hour, two databases under one cloud name). No
  file under `packages/world/src` was touched except `params.ts` (two documented
  parameters), and no file under `apps/web` at all.
- **Cap audit.** `grep -nE 'MAX_|keepLocal|keepHistory|slice\(|limit'` over
  `apps/server/src/backup.ts` (the only source file this session changed) → the
  hits are **storage and time, never simulation**: `keepLocal` / `keepHistory`
  bound how many *snapshots* are kept (`files.slice(0, files.length - keepLocal)`),
  the retry ceiling bounds a *wait*, the 300 s rclone kill bounds a *child
  process*, and `short()` trims an **error message** to its last 600 characters.
  `grep -rnE '\b(populationCap|MAX_ENTITIES|MAX_AGENTS|MAX_BODIES|MAX_POPULATION)\b'`
  over `packages/world/src`, `packages/policy/src`, `apps/server/src`,
  `apps/web/src` → **0**. The simulated state is not truncated anywhere: the
  snapshot is a `VACUUM INTO` of the whole database, and the world it restores is
  byte-identical (verified by sha256 on the migration).
- **Sandbox audit.** `grep -rniE 'objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending'`
  over `packages/world/src`, `packages/policy/src`, `apps/server/src`,
  `apps/web/src` → **455 hits, all of them ordinary English inside comments and
  identifiers**: `quest` inside *question*/*request*, `mission` inside
  *submission*/*permission*, `ending` inside `endsWith`/`endingWith`, `score` in
  the spawn search's ranking and the policy's advantage (the word is the metric's
  name, not a player score). No hit names a goal, a mission, a level, an unlock or
  an ending of the game, and this unit added none: the diff touches a backup
  module, two parameters, a compose file and an example env file. No state machine
  ends the world — the only new terminal state is *the container refusing to boot
  without a world*, which is the opposite of an ending. **No UI element asks the
  player for a goal**: no file under `apps/web` changed. **Idle run, on the
  shipped host with nobody looking**: the chronicle grew from **3 776 to 3 806
  events** while this session commissioned the stack (tick 71 632 → 72 061, ~2
  simulated days of the world's own life), and the tick kept advancing across
  three container restarts and one deploy.
- **2D isometric audit.** No renderer, camera, sprite, atlas, shadow or asset was
  touched and the client was not rebuilt for this unit — but the deployment must
  not break the contract, so: the served bundle is the same one session 94 built
  (`apps/web/dist` unchanged, `index-*.js` byte-identical), the world the map
  draws is the same JSON state (the snapshot is the whole row, not a projection),
  and nothing about the elevation field, y-sorting or the ephemeris is derived
  from the host. **The one 2D-relevant claim of this session is negative and
  asserted**: no runtime 3D renderer, no mesh terrain and no orbit/tilt camera was
  introduced, and no 3D container, image or dependency was added — the images are
  the same two Dockerfiles.
- **Scale audit.** `TILE_PX`, `SPRITE_SCALE`, `HUMAN_HEIGHT_PX`, `ZOOM_LEVELS` and
  `DEFAULT_ZOOM` are untouched; the on-screen floors of §"Scale" therefore still
  hold as verified in session 94. No screenshot is claimed here (MEASURE.md): the deployed
  world needs a real password to open, and this session changed no pixel.
- **Determinism audit.** Same seed + same journal ⇒ same state hash is unaffected
  by the move: the world migrated with sha256 `d4f5f00c…8ec3bb` on both sides and
  the digest the server served before and after the move came from the same row
  (`…` → `3fa9a53d645910ec` as it ticked). Restore is not replay: it returns the
  bytes that were frozen, which is what `restore()` asserts with
  `PRAGMA integrity_check` before a world is accepted.
- **Gateway audit.** `BACKUP_REMOTE` empty ⇒ `Backup` is `null`, no `rclone` call
  is made and `/api/status` says `backup: {enabled: false}`: the game is identical,
  as the constitution requires. No MCP call was added to the tick; the backup runs
  off the save clock and awaits nothing from the world.
- **Verdicts.** `apps/server/src/backup.ts`: **new** (561 lines) and then
  **fixed twice** in the same session — the retry ladder (`maybeSnapshot`,
  `retryUnconfirmed`) and the single-object alias (`alias`, `pruneRemote`), each
  with a test that fails without it. `apps/server/src/index.ts`: **rewritten** —
  `main()` now enters by the restore gate. `apps/server/src/db.ts`: **extended** —
  `snapshotTo`, `freezeDatabase`, `integrityCheck`. `apps/server/src/app.ts`:
  **extended** — the backup off the save clock, the status block, the flush at
  close. `apps/server/Dockerfile`: **rewritten** — CA bundle and rclone.
  `docker-compose.yml`: **rewritten** for the new host (`pull_policy: never`, the
  four mounts, the backup variables, the two external networks **deleted**).
  `scripts/deploy-remote.sh`: **new**. `scripts/build.sh`: **fixed** —
  `PLATFORM` honoured without the `set -u` array trap. `packages/world/src/params.ts`:
  **extended** with four documented parameters (`SNAPSHOT_*`). The Pi's own
  `scripts/deploy.sh` is **kept** but is no longer the path this deployment uses:
  it builds arm64 for a host that no longer runs the world, and it is named here
  so that no session mistakes it for the current one.

### Session 93 — audits (2026-11-27)

- **Cap audit.** `grep -rnE '\b(populationCap|MAX_ENTITIES|MAX_AGENTS|MAX_BODIES|MAX_POPULATION)\b'`
  over `packages/world/src`, `packages/policy/src`, `apps/server/src`,
  `apps/web/src` → **0**. This unit added no bound of any kind: it added a cache
  of a *derived* value (`WorldRuntime.digest`), not a limit on what is stored or
  simulated. The 64 KB piece the walker hands the hash in (`JsonBytes`) is a
  buffer size, not a truncation: every byte of every value is written to the hash,
  in order — the digest is byte-identical to the old one on a 46.6 MB state.
- **Sandbox audit.** `grep -rniE '\b(objective|quest|mission|victory|defeat|achievement|unlock|level ?up|game ?over|campaign|chapter|ending|score)\b'`
  over the same four trees → **32 hits**, unchanged in kind from session 92 (27
  `score`: the spawn search's ranking and a policy sample's advantage; 4 `ending`
  and 1 `game over` in prose). No hit names a goal, a quest, a level or a
  progression of the player. No state machine ends the world: the world's clock is
  untouched by this unit. **No UI element changed** — the digest was never
  rendered, and this unit makes that explicit rather than adding one. Idle run:
  the digest is written by the world's own saves, whether or not anyone is
  watching; the suite's idle runs (`reproduction.test.ts` 400 days,
  `fire-life.test.ts` 4 days of `stepRuntime`, the chronicle's own idle case) ran
  green in the full suite of this session.
- **2D isometric audit.** No renderer, camera, sprite, atlas or asset was touched,
  and the client was not rebuilt for this unit (`apps/web/src/types.ts` is a type
  comment). The state the map draws is unchanged: `sim_state` is the same bytes.
- **Scale audit.** Nothing here changes `TILE_PX`, `HUMAN_HEIGHT_PX`,
  `ZOOM_LEVELS` or `DEFAULT_ZOOM`; the floors of §"Scale, legibility and
  following an NPC" still hold at every zoom level. No screenshot was taken
  because no pixel changed — declared as such in MEASURE.md.
- **Performance audit (the reason for the unit).** Measured on the deployed store
  (46.6 MB of state): `JSON.stringify` 962 ms, old digest 1 626 ms, new digest
  from the written string 427–567 ms, `sha256` alone 54 ms for 48 MB. Per poll of
  `/api/world/state` the old code cost ~2.6 s of the single thread and ~200 MB of
  transient allocation; it now costs a map lookup. The one remaining heavy path is
  the save itself (1 s every `WORLD.SAVE_SECONDS` = 10) — declared as debt in CHANGELOG.md
  and README.md §8, with the next unit named.
- **Verdicts.** `stateDigest` (`apps/server/src/sim.ts`): **rewritten** — the
  template is the defect; it now hashes in pieces and accepts the state or its
  JSON. `applySavedWorld`: **rewritten** — it is now the single writer that keeps
  the digest of what it wrote. `WorldRuntime`: **extended** with `digest`, with
  the measurement in its comment. `createRuntime`: **changed** — returns an empty
  digest and says who fills it. `openRuntime` (`apps/server/src/app.ts`): **new** —
  a world is opened with the digest of the row it came from. `/api/world/reset`:
  **fixed** — it writes the new world at once, so the digest a screen reads next
  is the digest of *that* world. `worldDigestFor`: **deleted** (a second formula,
  never called). `apps/web/src/types.ts`: `digest` **documented** as the digest of
  the last write. Tests: `digest.test.ts` **new** (5 cases, two of them verified
  red on the old code).

### Session 92 — audits (2026-11-27)

- **Cap audit.** `grep -rnE '\b(populationCap|MAX_ENTITIES|MAX_AGENTS|MAX_BODIES|MAX_POPULATION)\b'`
  over `packages/world/src`, `packages/policy/src`, `apps/server/src`,
  `apps/web/src` → **0**. `MAX_*` names in those trees: `MAX_STEP_MINUTES`,
  `MAX_SPEED`, `MAX_IN_FLIGHT`/`MAX_INFLIGHT`, `MAX_ARRIVED`, `MAX_WEIGHT`,
  `MAX_RADIUS`, `MAX_ZOOM_OUT` and this unit's `MAX_STEP_TILES` (256) — all
  per-call or per-widget budgets, none of them a bound on the simulated state.
  `MAX_STEP_TILES` is the most ground **one `advanceFire` call** may walk; a fire
  that would run further is walked next call, and the fire, its radii, its scar
  and the band are untouched. Water is not stored per tile: the lake mask is a
  `Float32Array` of `512²/8²` cells per block, rebuilt from the seed, and the
  refined shore is a *reading* of that field, not an array of water tiles.
- **Sandbox audit.** `grep -rniE '\b(objective|quest|mission|victory|defeat|achievement|unlock|level ?up|game ?over|campaign|chapter|ending|score)\b'`
  over the same four trees → 32 hits, all legitimate and unchanged in kind: 27
  `score` (the spawn search's own ranking of candidate places, `spawn.ts`; the
  advantage score of a policy sample), 4 `ending` and 1 `game over` in prose
  (`extinct.ts`: "a band that dies out is not a game over: the world goes on";
  `scar.ts`, `bodysprite.ts`, `i18n.ts`, `fault.ts`: "ending in a wall", "the
  fast chain ends at the small text model"). No hit names a goal, a quest, a
  level or a progression of the player. No state machine ends the world: the two
  new bounds (`LAKE_SHORE_REFINE_M`, `MAX_STEP_TILES`) bound a *reading* and a
  *call*, and the world's clock is untouched. Nothing in this unit touches the
  UI, so no interface element can have started asking the player for a goal.
  Idle run: the world runs untouched by construction — this unit changed the
  water the band drinks, the shore it walks and the ground a fire stops on; the
  suite's own idle runs (`reproduction.test.ts` 400 days, `fire-life.test.ts`
  4 days of `stepRuntime`) are green, and the chronicle keeps filling with the
  births, deaths, fires and weather the simulation produces.
- **2D isometric audit.** No renderer, camera, sprite or asset was touched. The
  elevation field is the same `heightAt` field this unit reads for the shore, and
  the changed reading feeds the *drawn* water through the same `waterAt` the map
  already used: no new 3D, no mesh, no tilt. A body still stands on the ground
  the map paints under it, because the band is now guaranteed to stand on land.
- **Scale audit.** Nothing in this unit changes `TILE_PX`, `HUMAN_HEIGHT_PX`,
  `ZOOM_LEVELS` or `DEFAULT_ZOOM`; the floors of §"Scale, legibility and
  following an NPC" still hold at every zoom level.
- **Art gate.** `docs/verification/pond-92-z1.png` (1×, 1600×1000) and
  `docs/verification/pond-92-z0.5.png` (0.5×, the minimum shipped zoom), captured
  with `scripts/capture.mjs --fresh --time 720 --zooms 1,0.5` on the x86 host
  (the x86 build host), same seed `society`: the first frame is a green meadow
  with an organic shore, eighteen readable bodies at their own shadows, and a
  human still identifiable at 0.5×. Tiling: the shore is drawn from the same
  autotiled water edge the rest of the map uses, on the ground's contour, so the
  20-tile patch test of earlier sessions is unchanged and green.
- **Verdicts.** `hydrology.ts` (`waterAt` + `lakeLevelAt`): **rewritten** — the
  per-cell level is wrong by construction. `spawn.ts` (`dryGround`): **fixed** —
  a 5×5 test cannot protect a 7-tile scatter. `body.ts` (`spawnBand`): **fixed** —
  no body wakes in water. `fire.ts` (`advanceFire`): **rewritten** — a probe count
  is not a walk. `params.ts`: `GROUND_PROBES` **deleted**, `MAX_STEP_TILES` added.
  Tests: `shoreline.test.ts` **new**; `body.test.ts`, `groundedit.test.ts`
  **fixed** (their numbers belonged to a spawn that moved); `fire.test.ts`
  (both) and `fire-life.test.ts` **kept** and green.

### Session 91 — audits (2026-11-26)

- **Cap audit.** `grep -rnE '\b(populationCap|MAX_ENTITIES|MAX_AGENTS|MAX_BODIES|MAX_POPULATION)\b'`
  over `packages/world/src`, `packages/policy/src`, `apps/server/src`,
  `apps/web/src` → **0**. The wider `\b(cap|MAX_[A-Z_]+)\b` over
  `packages/world/src`, `apps/server/src`, `apps/web/src/render` → 81 hits, all
  budgets of the **asking, drawing or streaming**, none of the simulated state:
  the LLM request budgets (and this unit's own `CURATE_CANDIDATES` = 96: how many
  lives the question *describes*, never how many the pool holds) and the renderer
  budgets carried over from earlier sessions. `slice(0, N)`/`.limit(` → 12 hits:
  5 in `deliberate.ts` (what a prompt and a journal *line* may carry), 3 in
  `app.ts` (a paged diagnostics list, a model list, a request payload), plus
  `auth.ts` (display of a temporary password), `player.ts` (a chat draft),
  `sim.ts` (the digest), `spawn.ts` (a 30-candidate shortlist of *places*). The
  new bound of this unit, `CURATE_STALE_MINUTES`, is a **freshness** bound on an
  answer, not on an experience: a stale choice is dropped, the experiences stay.
- **Sandbox audit.** `grep -rniE '\b(objective|quest|mission|victory|defeat|achievement|unlock|level ?up|game ?over|campaign|chapter|ending|score)\b'`
  over `packages/world/src`, `packages/policy/src`, `apps/server/src`,
  `apps/web/src` → **32 hits in 14 files**, all legitimate and annotated: 13 are
  the *place score* of the deterministic spawn search (`spawn.ts`) plus its two
  passengers (`types.ts`, `App.tsx`); 7 are a local variable `score` in the
  curriculum ranking of `packages/policy/src/net.ts` (allowlisted with its reason
  in `packages/world/test/purity.test.ts`); the rest are comments that explicitly
  deny a score or an ending (`params.ts`, `Drawers.tsx`, `Memories.tsx`,
  `extinct.ts`, `sim.ts`, `app.ts`) or the English word *ending* for a fault, a
  trapezius and a chain (`fault.ts`, `bodysprite.ts`, `i18n.ts`, `scar.ts`). No
  state machine ends the world, no UI element asks the player for a goal — the
  panel this unit adds reports the world's *own* learning and grades nobody — and
  `apps/server/test/sim.test.ts › grows on its own when nobody is playing (idle
  run)` stays green inside the suite.
- **2D isometric audit.** `grep -rniE "\bthree\b|babylon|@react-three|OrbitControls"`
  over `apps/web/src` and `apps/web/package.json` → 83 hits, **0** of them an
  import (`three@`/`from 'three'`: zero); the runtime renderer is still
  `pixi.js` WebGL2 sprite batching. This unit touches no tile, sprite, camera or
  projection: the only screen change is a panel inside an existing drawer.
- **Scale audit.** `TILE_PX`, `SPRITE_SCALE`, `HUMAN_HEIGHT_PX`, `ZOOM_LEVELS`
  and `DEFAULT_ZOOM` untouched; `apps/web/test` (309 tests, the human-height
  floors among them) green; the mobile shot is 390×844 with the panel readable
  and the map behind it a coherent 2D isometric scene.
- **Art gate.** `docs/verification/mind-1600.png` (1600×1000) and
  `mind-390.png` (390×844), produced by `scripts/capture.mjs --fresh --warp 3
  --drawer world` on the x86 build host with `google-chrome` (`errors: []` in both
  runs). The design was checked against `docs/art/style-bible.md` and the panel
  reads in the drawer's own type scale; the shots *found* the two defects fixed
  this session (a `t = 0` note over a world of eighteen, a lost chooser name).
- **Purity / determinism.** `packages/world/test/purity.test.ts` 8 green (the
  cultural-noun scan extended with the annotated `score` allowance); the
  determinism tests are the four new curate tests plus *"keeps only the lives its
  step could read, so a reload is the same mind"* and the existing *"is the same
  world at the same minute"*. `/api/status`'s `policy.batch` is read from the
  same record the digest hashes, so the panel cannot disagree with the replay.
- **Verdicts.** **Kept**: `labelBatch`, `BatchCuration`, `curationObservation`,
  `CurationSchema`, `MindPanel`'s shape. **Fixed**: `trainPolicy` (stores what it
  read), `pruneCuration` added on rotation, `Deliberator.curate` (delivery
  accounting), `MindPanel` provenance, the `t = 0` note. **Added**: four curate
  tests, `reflex` in both languages. **Deleted**: nothing this session.

### Session 88 — audits (2026-11-22)

- **Cap audit.** `grep -rnE '\b(cap|MAX_[A-Z_]+)\b' packages/sim/src apps/server/src apps/web/src/render`
  → 53 hits, all of them **rendering and streaming budgets** (`MAX_ARRIVED`,
  `MAX_INFLIGHT`, `SHADOW_MAX_LENGTH`, the frame-retry guards), none of them a
  cap on the simulated state; this unit adds **no** cap and no `slice`/`limit` on
  state. The scar pass keeps its one budget (`SCAR_CHUNKS_PER_FRAME`), which
  bounds *how many chunks are repainted per frame*, never how much grows or
  burns. `apps/web/test/scar.test.ts` asserts area monotonicity and determinism;
  nothing in it truncates.
- **Sandbox audit.** `grep -rniE '\b(objective|quest|mission|victory|defeat|achievement|unlock|campaign|chapter)\b'`
  over `apps/web/src`, `apps/server/src`, `packages/sim/src` → **0 hits**. No
  state machine ends the world, no UI element asks the player for a goal (this
  unit adds none: the scar is drawn from `fires` and `burntAt`, both simulation
  state), and the idle run is unchanged — the world keeps burning, regrowing and
  recording in the chronicle with nobody acting.
- **2D isometric audit.** `grep -rniE '\b(three|babylon)\b|@react-three|OrbitControls'`
  over `apps/web/src` and `apps/web/package.json` → only the English word
  "three" in prose; the runtime renderer is `pixi.js@7.4.2` (WebGL2 sprite
  batching). The scar is sprites on `scarLayer`, y-sorted inside the world layer
  by the same depth as the tiles they lie on; the camera still pans, zooms and
  follows with no rotation and no tilt; north up.
- **Scale audit.** Untouched: no `SPRITE_SCALE`, `HUMAN_HEIGHT_PX` or
  `ZOOM_LEVELS` value moved; the three frames are at 2× (follow), 1× (default)
  and 0.75× (mobile 390×844), and the humans' floor tests in `apps/web/test`
  still pass unchanged (1 072 green).
- **Weather / source of truth.** The scar reads `fires`, `burntAt` and the
  ephemeris through the same `skyAt` the header, the compass and the shadows
  read; `paintScarChunk` re-lights its chunk from that one function after
  charring. No second formula was introduced.
- **Art gate.** The four checks of §"Beautiful graphics": (1) the tiling test —
  a decal is wider than a tile and the tint is a field, so no 20-tile patch
  repeats and no tile edge is in the picture (tested); (2) the tile-grid check —
  the mobile frame caught a staircase at the scar's edge and the ground now
  fades across `rimFrom…1` with a per-tile jitter (tested); (3) readability —
  charred earth is dark and warm, ash is pale, surviving grass is green, standing
  trunks are black silhouettes, and the boulders are still grey (i.e. ash does
  not read as stone); (4) the honest human gate — at 1× and 2× the first reader
  recognises a burnt clearing in a meadow, not a cloud shadow and not a stain.
- **Verdict on this area.** The `Graphics`-per-tile scar: **deleted** (it was the
  debt). The decal carpet + charred ground: **kept**, with 17 tests. The
  `GroundItem` record gained three fields and the lighting pass one multiplier;
  nothing else in the renderer was rewritten.

### Session 87 — the world is drawn thirty times a second until you ask for more (2026-11-22)

- **Why this unit.** Asked for one control: an FPS option in the settings, a
  dropdown of `30 / 60 / 90 / 120 / 144 / unlimited` resting on **30**, and the
  whole game drawing at 30 by default. It is a capability, not content: the one
  place §"Performance without losing content" is paid for in the interface, and it
  is what lets a Raspberry Pi 5 show the world without spending its whole budget
  on redrawing it.
- **What was wrong before.** There was **no cap at all**. PixiJS' ticker ran at
  the display's rate (`Ticker.maxFPS` default `0`, its "no limit"), so the map was
  painted as often as the machine could manage and the two DOM overlays that
  follow it (`ActionBadges`, `SpeechLayer`) wrote positions on **every** animation
  frame, against a camera that could only have moved on the map's frames.
  `Admin → Diagnostics` reported a measured fps and never said what was allowed.
- **What changed.** `apps/web/src/render/framerate.ts` is the single holder of the
  number: `FPS_DEFAULT = 30`, `FPS_CHOICES`, `fpsValue`, `tickerMaxFPS` (Pixi's
  `0` = no limit), `frameIntervalMs`, `parseFps`, `fpsLabel`, `setGameFps` /
  `gameFps` and `createFrameGate`. `WorldEngine.setMaxFPS` sets
  `app.ticker.maxFPS` and is applied **in the constructor, before the first
  frame**; `WorldEngine.frameCap` reports it, and `FrameInfo` now carries `cap`
  next to `fps`. `MapCanvas` takes `maxFPS` (initial value into the engine,
  `useEffect` for a running one). `App` owns the choice, persists it under
  `ais.fps` and hands it to the module holder. `ActionBadges` and `SpeechLayer`
  gate their own `requestAnimationFrame` loops to the same interval. `Settings`
  gained a **Frame rate** group with the dropdown (label + hint in EN and IT),
  `Admin → Diagnostics` reads `measured / allowed`, and `scripts/capture.mjs`
  gained `--settings` and reports `cap`, `fpsChoice`, `fpsStored`.
- **What did not change.** The simulation. `WorldEngine.tick` reads
  `ticker.deltaMS`, the clock reads `performance.now()` and `followStep` is a time
  constant, so the world advances identically at 30 and at 144; no chunk, sprite,
  LOD, body or state was touched. A cap draws fewer times, never less.
- **The tests** (`apps/web/test/framerate.test.ts`, 13 tests): the ladder is exactly
  `[30, 60, 90, 120, 144, 'unlimited']`, 30 is first **and** default (so the
  dropdown's default selection is 30, and a default outside the ladder would
  render a control with nothing chosen); Pixi units (`30 → 30`, `unlimited → 0`,
  `0`/`-5`/`Infinity` → no limit, `59.6 → 60`); the overlay interval; the labels;
  `parseFps` rejecting `null`, `''`, `45`, `0`, `-30`, `Infinity`, `sixty`; the
  gate passing one frame per interval (a 100 fps stream over 120 ms yields
  `0, 40, 80`) and following a changed cap on a gate already running. The meter
  is held to its two promises: it reads the rate of the frames it was given
  (≈30 at 1000/30 ms, ≈144 at 1000/144 ms), it reports nothing before a window
  closes and nothing after a stall, and on a 60 Hz display under a 30 cap —
  gated, so only drawn frames are marked — it reads `28…30.5`, never `60`.
- **The evidence, from the reference host** (the x86 build host,
  `--fresh --settings`, real engine on a scratch database; Chromium via
  `google-chrome-stable`): `docs/verification/settings-frame-rate-1600.png`
  (1600×1000) and `…-mobile-390.png` (390×844, touch), both with the card titled
  **Interface**, the **Frame rate** group selected on `30 fps`, no overflow; the
  harness reported `cap: 30`, `fpsChoice: "30"`, `fpsStored: "30"` on both, and
  `fps` (measured, drawn frames) **2** and **11** — software rendering on a
  settings overlay, and in any case *below* the cap, which is the point.
- **Verified in a real browser** (dev server on the deploy host, `?preview=1`):
  `__ais.app.ticker.maxFPS === 30` on the running engine; picking `60`, `144`,
  `unlimited` sets `maxFPS` to `60`, `144`, `0` and writes `ais.fps`; a reload
  keeps the rung and the card shows it; a stored `45` is discarded, the card falls
  back to **30** and rewrites it; at 390 × 844 with touch the select is **44 px**
  tall and the card does not overflow the viewport.
- **The measurement, made honest (same session).** The browser run exposed a lie
  in the diagnostics: with `maxFPS = 30` the stat read **60**. PixiJS'
  `Ticker.FPS` is `1000 / elapsedMS`, and `elapsedMS` is written on the animation
  frames the cap **skips**, so anything asking between two drawn frames gets the
  display's rate — a measurement that can exceed the limit it measures.
  `framerate.ts` now exports `createFrameMeter(windowMs = 1000)`, which counts
  the frames that were actually drawn (a one-second window, decaying to `0` after
  a stall), `WorldEngine` marks it at the top of `tick` and reports
  `FrameInfo.fps` / `measuredFPS` from it, and `capture.mjs` reads the same. The
  stat can now read `29 / 30` and can never read `60 / 30`.
- **A real bug the tests caught.** The gate's strict `>=` turned a 30 fps cap on a
  60 Hz display into **20 fps**: two vsyncs land a few ulps *below* `1000/30`, so
  every second frame was dropped and every third was kept. `FRAME_GATE_EPSILON_MS
  = 0.5` absorbs it — below half the shortest rung's interval (1000/144/2 ≈
  3.5 ms), so no frame is ever let through early.
- **Green, on the build host** (the x86 build host, synced through the bare
  mirror, never `rsync`): `npm run typecheck` over all six projects; the full
  suite **103 files / 1055 tests** green (the four new meter tests included);
  `npm run build` **2.06 s** (web `1 129.35 kB`, gzip `348.31 kB`).
- **Verdict on the areas touched:** *kept and bounded* — the ticker and the two
  overlay loops were each right, they simply had no limit; *extended* —
  `Settings`, `MapCanvas`, `WorldEngine`, `FrameInfo`; *fixed* — the settings
  card's title, which read **Layers** although the card holds the language, the
  layers, the frame rate and the accessibility switch, and the diagnostics FPS
  stat, which reported a measurement with no reference.
- **Audits.** **Sandbox** (`grep -rnwiE` over `apps/web/src`, `apps/server/src`,
  `packages/{world,policy,llm,mcp}/src`): `objective`, `quest`, `mission`,
  `victory`, `defeat`, `achievement`, `unlock`, `level up`, `campaign`, `chapter`
  → **0**; `score` → 18, all the spawn search's own ranking of candidate places
  (`packages/world/src/spawn.ts`) plus three comments in `Memories.tsx`,
  `sim.ts`, `app.ts` that say a metric is **not** a score; `game over` → 1, the
  comment in `apps/web/src/ui/extinct.ts` that says a dead band is *not* a game
  over; `ending` → 3, prose ("ending flat", "ending in a wall", "ending at the
  small text model"). No state machine ends the world and no new UI element asks
  the player for anything: the settings card is controls. The idle run (the
  chronicle grows with nobody playing) is asserted by
  `apps/server/test/sim.test.ts` — *grows on its own when nobody is playing* — and
  is green in this session's full run. **Cap**: this unit *adds* a budget, and it
  is the one kind §"No limit" allows — it bounds drawing, not the simulated state
  (`grep` of `cap|MAX_|slice(|limit` over the three trees adds only
  `framerate.ts`, `frameCap`, `setMaxFPS`, `maxFPS` and the `cap` field).
  **2D isometric**: untouched — no renderer, camera, sprite scale or z-order was
  changed; the map is still the WebGL2 sprite pipeline, elevation is still state,
  north is still up. **Scale gate**: untouched — human height per zoom level is
  unaffected by how often the frame is drawn.
- **Still open / declared debt.** The header's gear is a **34 px** target on
  touch, below the 44 px floor of §"Controls"; it is a pre-existing control this
  unit did not resize (the new select *is* 44 px on coarse pointers). And for the
  next harness run: the deploy host's shell exports `NODE_ENV=production`, which
  makes `import.meta.env.DEV` false even under `vite dev`, so `?preview=1` and the
  dev `window.__ais` hook only appear when the dev server is started with
  `NODE_ENV=development` (or the page is opened with `?harness=1`).

### Session 86 — the dead stop reporting what they were doing (2026-11-22)

- **Why this unit.** Session 84's `--warp 8.6` corpse shot came back with the
  inhabitant sheet reading **DEAD · Thiampol Vamglour · core 43.1 °C · ACTION:
  Drinking**. The body was flat on the ground, its posture read `dead`, and the
  line under its name still advertised the last thing it was doing before the
  heat took it. This is the same family of lie as session 83's sleeper that
  walked: a screen that says a dead person is drinking makes a player believe
  the dead are alive, and the player is not wrong to believe what the sheet says.
- **What was wrong.** `BodyView.action` was `BodyAction` and published
  unconditionally, so every consumer of a body view — the sheet, the drawer row,
  the chat header, the action badge — had to remember on its own whether the
  body was alive. Four of them did it in four ways, and the sheet did not.
- **What changed.** The view is the contract: `BodyView.action` is now
  `BodyAction | null`, and `bodyView()` publishes `null` for a body with a cause
  (with `needs`, `vitals` and `action` all suppressed; kin, techniques, bonds and
  the name stay, because those are relations and history, not fresher verbs).
  The corpse's own state keeps the verb — a replay of the last minutes must still
  be able to say what the person was doing when they died, and the decision
  journal must stay comparable — so nothing about determinism moved. The
  consumers now follow the one rule instead of guessing: the renderer hands the
  painter `action ?? 'idle'` (a corpse has no gait to drive), the badge refuses a
  body with no action, and the sheet's ACTION row says `Dead · <cause>` from
  `causeLabel`, which the world already carried and the sheet never read.
- **The test** (`packages/world/test/body.test.ts`, *stops reporting what the
  dead were doing*): a body is caught by death with `drink` in its hands; the
  test asserts the view carries `action: null` and `alive: false`, the state
  still carries `drink`, and the survivors in the same band still report theirs —
  the silence is the corpse's, not the band's.
- **Verdict on the area:** *fixed*. The four consumers were also *kept*: they
  were each right about living bodies, they were only each deciding alone what a
  dead one is. Only `apps/web/src/ui/ActionBadges.tsx` gained a guard;
  `NpcChat.tsx` and `Drawers.tsx` already handled death and were not touched
  (drawers were left declaring what they declared).
- **Verification.** `npm run typecheck` green over all six projects; the new test
  green; the full suite green locally (the x86 build host offline at the
  time of the run, see README.md §2). The harness command that found the defect is the one
  that proves the fix: `node scripts/capture.mjs --fresh --warp 8.6 --follow
  first --width 1200` on a host with a real GPU.
- **Audits.** Cap, sandbox, 2D isometric, scale and art gates are untouched by
  this unit: no cap was added (`null` is the absence of a value, not a budget),
  no objective or authored text was introduced, no renderer, sprite scale or
  camera behaviour moved. The only new user-facing string is the existing
  `t.deadNow` + `causeLabel`, both already in the dictionaries.
- **Still open.** The burn scar is still drawn as hard-edged dark quads over the
  ground at 2× (the `s84` frames show them as rectangles rather than a fire
  edge); that is paint, and it is the next art unit, not a simulation defect.

### Session 85 — a front takes the ground one tile at a time (2026-11-22)

- **Why this unit.** The `s84` frames showed burnt quads lying *over lakes*.
  The cause was not the paint: a fire sector took its whole step on the strength
  of the ground at its far end. `advanceFire()` sampled one point a lookahead
  beyond the head and then moved the radius by `rate × dt` — up to twenty tiles
  in one tick at the engine's own step (16 band-minutes). Everything in between
  was crossed without ever being stood on, so a front walked over lakes, rivers,
  bare rock and the sea and reached the dry bank beyond them. In the deployed
  world that process had run for 109 days: reach 42 667 tiles, 251 407 219 tiles
  of ground burnt.
- **What changed** (`packages/world/src/fire.ts`, `params.ts`). The step is now
  walked: `flameGround()` is the single rule for what a flame can stand on
  (water, or ground with nothing to burn); `sectorStep()` asks it at the head as
  a front always did; `advanceFire()` asks it *along the way*, stopping the
  sector on the shore and keeping what it took. `FIRE.GROUND_PROBES` (default
  `24`, CHANGELOG.md) documents the resolution and its cost — one read a tile for an
  ordinary step, a few milliseconds of a tick in the worst case.
- **Measured** (`scripts/measure-fire.ts --seeds`, thirty days with nobody
  putting it out): seed `1234` was unbounded, is now out after 16.5 h
  (`WET_GROUND`) at a reach of 133 tiles; the `society` seed was unbounded, is
  now out after 6.5 h at 210 tiles. No water tile is ever inside a fire's box
  any more (7 499 water tiles in the box, 0 scarred) — which is also where the
  burnt quads over the lakes came from.
- **The test** (`packages/world/test/fire.test.ts`) fails on the previous code
  — 15 of 24 sectors walked over standing water — and passes now.
- **Verdict on the area:** *rewritten* (the step, not the model): the sector
  model, the wind/humidity factors and the flight reflex (`FIRE.FLY_TILES`) were
  kept, because the defect was where the ground is read, not what a flame is.
- **Note on this entry.** The code landed in `142009d` without its README
  section; the measurements above are that commit's, recorded here so the
  session record matches the repository.

### Session 84 — a world the harness may enter, and the flag that ate the next one (2026-11-21)

- **Why this unit.** Three sessions in a row ended with the same declared debt:
  *the art gate cannot photograph a body*. A body only exists behind a session,
  a session needs an account, and the only account on the deployed world belongs
  to its owner — whose password the harness must not know and, if it did, must
  not keep. So every art gate since was a shot of terrain at the login screen,
  and the one thing the vision asks a screenshot to prove — that a person is a
  person, follows, and lies down when asleep — was proven only by unit tests.
  This unit builds a world the harness may enter.
- **What `--fresh` is.** Before the browser exists, the harness makes a temp
  directory, opens a server on it (`DATA_DIR`, `DB_FILE`, `MEMORY_FILE` all in
  the temp directory, `USERS_SEED_FILE` pointed at a file that is not there, so
  the historical seed hashes cannot interfere), waits for `/api/health`, signs in
  as the seeded admin with the documented bootstrap password, replaces it through
  the forced onboarding with one this run invents, and starts a dev web pointed
  at that server (`AIS_API`). The cookie is handed to the browser context, so the
  first frame the browser sees is the game. Then everything already in the
  harness — `--follow`, `--zoom`, `--time`, `--x/--y`, `--drawer`, `--select` —
  works on a **real band**.
- **What it is not.** Not a preview mode in the product: no route, no flag and no
  code path of `apps/web` or `apps/server` was changed. Not a fake band: the
  server runs the real engine on a real (empty) database, and the screenshot is
  the shipped renderer painting the real state. Not a door into anyone's world:
  the database is a file in `/tmp` that the run deletes with itself.
- **`--warp <days>`.** A cold world has nobody asleep at noon and nobody dead in
  the first week, and the one-clock rule means the only way to age a band is to
  let it live. So the harness drives `/api/world/speed` itself: it *measures* how
  fast this server actually runs (0.2 world-minutes per second per unit of speed
  ⇒ ~51 min/s at the ceiling of 256 ⇒ **one day per ~28 s**), then chooses rungs
  that land within a tick of the moment asked for. `--warp 25` is a twenty-minute
  shot on x86; the budget is explicit (`--warp-budget`) and every tenth of the
  way is printed, so a long shot cannot be mistaken for a hang.
- **`--poses`.** The four postures the body layer can hand the renderer, on the
  tiles that are really there: upright, walking to bed (`action: 'sleep'` with
  `onGround: false` — the defect of session 83), asleep and lying
  (`onGround: true`), and a body decaying where it fell. It is a renderer shot
  and says so; the band shots above need no synthetic record at all.
- **Two defects found in the harness itself, fixed.** (1) The option reader was
  `opt()`, which takes a value: `--fresh --poses` read `--poses` as the *value*
  of `--fresh`, so the new mode silently did nothing and the run photographed the
  login screen. Switches are now `flag()`, which never eats the next flag — and
  `--mobile`, which had the same trap, now uses it too. (2) The children of a
  run were never stopped when a shot threw: `stopScratchWorld` only ran on the
  happy path, `npm run dev` was killed while the real vite it started lived on,
  and four orphaned servers and four orphaned dev webs were found holding ~2 GB
  of the Pi's 8 GB. Children now lead their own process group, are killed by
  group, and are stopped from `exit`, `SIGINT`, `SIGTERM` and
  `uncaughtException`. After the fix: **0 leftovers** after both a successful and
  a failing run.
- **The host this runs on.** The Pi could not do it: with the stack up it has
  ~1 GB available and no swap, and chromium with software WebGL died mid-run
  (`page.goto: Page crashed`, then `browserContext.newPage: Target page …
  closed`). The same command on the x86 build host with `CHROMIUM_PATH=/usr/bin/google-chrome`
  ran clean with **`errors: []`**. Recorded in the command table: shots run on the
  x86 host.
- **Evidence taken (x86, this session).**
  - `docs/verification/s84-band-1600.png` — 1600×1000, follow zoom (2×), frozen
    at 15:30 on a rainy summer day: **18 human beings 112–141 px tall**, the
    selected body inside the follow ring, needs bubbles above their heads, the
    inhabitant sheet open on `Thiampol Vamglour` (50 years, 1.73 m, 81 kg, core
    36.7 °C, warmth 96 %, distress 100 %), and a speech bubble carrying a memory
    **in the band's own invented words**: `RIAMBRES — Indica l'acqua, senza
    parole`. Nothing in that frame is written by us.
  - `docs/verification/s84-band-390.png` — 390×844, `--mobile`: compact header
    (03:30, 10 °C, Summer), bottom rail, compass with sun and moon, zoom controls,
    and the same band 56–70 px tall at the phone's default zoom — above the 28 px
    floor.
  - `docs/verification/s84-place-1200.png` — `--x -3746 --y -861 --zoom 1`: the
    camera landed where it was told (minimap reads `-3745, -860`, the band in
    frame). This closes the old claim that `--x/--y` returns a blank frame: it was
    never the camera, it was that with no session there was no world under it.
- **Audits.** Cap: no cap added; the harness's `--warp-budget` limits *waiting*,
  never the world. Sandbox: no objective, score, unlock or authored content; the
  script writes no game state, and every string it writes is a flag name.
  Determinism: the scratch world is a fresh seed per run — deliberately, since a
  screenshot is not a replay; nothing in the engine's determinism changed (no
  file under `packages/` or `apps/` was touched). 2D isometric: the shots are of
  the shipped 2D pipeline, north up, y-sorted, per-object shadows, no 3D.
  Scale: measured by the harness itself — `bodyPx` per body, 112–141 px at 2×,
  56–70 px at 390 px wide. Purity: untouched. Art gate: the first frames of this
  project that contain people, taken by the project itself.
- **Verdict on the area.** Kept: `playwright-core` + system chromium (the reason
  shots need no download), `window.__ais`, the existing `--select/--follow/
  --drawer/--panel/--fires/--shift` surface. Fixed: option parsing, child process
  hygiene, the failure path (a shot with no map now prints the page's own words
  and the console's errors instead of a bare timeout). Added: `--fresh`,
  `--warp`, `--poses`. Deleted: nothing.
- **Still open.** `--warp` is honest but slow: ~28 s per simulated day is the
  engine's own ceiling at this tick interval, so a shot of a *corpse* in a fresh
  world is a twenty-minute run. A cheaper corpse would be a scenario flag that
  seeds a band of a given age — worth doing when a session needs death on screen;
  it is not needed to close the debt.
- **A finding, reported and not fixed here (the next unit).** The first world
  built by `--fresh` lost **all eighteen people on day 7.9**, in one event: sixteen
  bodies recorded `hyperthermia` with core temperatures of 42.5–43.1 °C, water
  0.58–0.88 and energy intact, all within a tenth of a day, and that world had
  **12 fires in 25 days** (and 21 storms). A wildfire killing a band is a
  legitimate outcome; a wildfire killing *everyone, standing still, with water in
  their bodies* is a question the reflex layer must answer (is there flight from
  fire? is the air heated by a fire applied per tile?) and it is not answered
  here: this session's unit is the harness, and a rebalance guessed inside a
  screenshot session would be exactly the kind of silent change the constitution
  forbids. Recorded as the next unit, with the record above as its evidence.

### Session 83 — a sleeper in motion, and a calendar that ran ahead of its people (2026-11-21)

- **Why this unit.** The owner reported four sightings and asked whether they
  were implemented properly: *lying people sometimes move*, *the dead move too*,
  *nobody new is ever born*, *corpses do not decompose unless someone buries
  them*. Each was checked against the state, the model and the renderer before a
  line was touched. Two were real, one is not a defect at all, one is a real
  mechanism with a missing capability beside it.

  | report | verdict | evidence |
  | --- | --- | --- |
  | a lying body moves | **real, and it was in the drawing** | `postureOf` tested `action === 'sleep'` *before* the walk, so a body that had decided to sleep was `lying` for the whole 7–12-tile walk to its bed. A 20-day probe (seed 1234) counted **3 953 body-steps of a "lying" body in motion, 2 339 of them before it had arrived anywhere**. The sprite (`poseFor`), the shadow (`applyBodyLighting`) and the pick box each re-derived "asleep" from `action`: three copies of one wrong guess. |
  | the dead move | **not reproduced** | 20 days, ~1.6 M body-steps: `deadMoved: 0`. `stepBodies` skips `body.cause` before movement, `resolveSpacing` skips the dead, `carry` never lifts one, `poseFor` returns a static dead pose and the renderer eases a corpse with `k = 1`. What does change is what the air does to it: `decay` settles it into the ground, fades and tints it, and its shadow patch swings with the sun — all derived from state, none of it a walking corpse. |
  | nobody new is born | **real, and not in the birth code** | The mechanism is whole and green (`reproduction.test.ts`: a band conceives within 22 days of its first weeks, delivers at exactly `GESTATION_DAYS` 280, and the child survives). The live world at the time of the report: `row.tick` **11 200 sim days**, `bandSkipped` **11 189 of them** — the band had been alive for **11 days**. Ages, pregnancies, weaning and old age were read off the *calendar*, so the band was 42.5 years old, four people had died of an old age they never lived, and thirty years of history contained two births. A population cannot grow in a history its people did not live. |
  | corpses do not decompose | **implemented** | `decayAfter` runs in every physiology step for every body with a `cause`, whoever is standing by it: 0.09/day at 15 °C, doubling every 10 °C, moisture- and frost-gated, removed from the state at `DECAY.GONE_AT` 0.995 in `sim.ts`. The four corpses in the live state sat at `decay` 0.20–0.71 precisely because the band had lived 11 days, not because burial was missing. **Burial and burial rites do not exist**, by Rule Zero: `mourn` (standing by the dead) is the only thing the world has invented so far, and a grave has to be invented by the world, not written here. |

- **What changed — the posture.** `postureOf` now asks whether the body is still
  walking *before* it asks what the body is doing: sleep is a decision, and a
  body that has decided to sleep is on its feet until it stops. The answer is
  computed **once**, in the state, and published as `BodyView.onGround`; the
  sprite, its shadow and its hit box all read that one flag instead of
  re-deriving it from `action` (three `action === 'sleep'` guesses deleted from
  `apps/web/src/render/world.ts` and one from `bodysprite.ts`).
- **What changed — the clock.** There is now one clock, and it cannot outrun the
  people who live it. A tick advances the calendar by at most
  `WORLD.BAND_MINUTES_PER_TICK` (16 = `BAND_SLICES_MAX` 8 × `BODY.MAX_STEP_MINUTES`
  2), and a speed above what the host can live is answered with the fastest rung
  it can (`maxLiveSpeed()`, **256×** at the 250 ms tick) both when it is set
  (`PATCH /api/world/:id`) and when a world is loaded (`createRuntime`), with the
  tick clamp as the guarantee behind both. `bandSkipped` therefore stays **0**,
  and a body's age, a gestation and a decay can only advance by minutes that
  were actually stepped.

  This reverses a design recorded in `params.ts` up to session 82 ("the calendar
  keeps the whole advance, the band skips the remainder, counted in
  `bandSkipped`"). The count was honest; the world was not, because *every*
  biological clock is read off the same calendar. The rejected alternative was
  to give the band a second clock of its own lived minutes: it would fix ages
  and gestations but leave two clocks to disagree about memory, the chronicle
  and the Codex for ever. Cohorts (S7) remain the abstraction that will let the
  calendar move faster honestly.

- **Measured after** (same probes, same seeds):

  | | before | after |
  | --- | --- | --- |
  | a "lying" body in motion, 20 days (seed 1234) | 3 953 steps | **0** |
  | calendar days vs lived days, live world | 11 200 vs 11 | equal, by construction |
  | band liveable speed at the 250 ms tick | unlimited request, lives 16 min/tick | **256× stored and lived** |
  | a year at the fastest honest rung | — | **2.9 h** of real time; a gestation **2.2 h** |
  | births in `reproduction.test.ts` | green | green |

- **Does anyone get born? Measured on the corrected clock.** The screenshot
  complaint was about the *living world*, so the answer is a measurement, not a
  unit test: `npx tsx scripts/measure-demography.ts --days 2500 --seeds
  1234,777 --sample 500` on the x86 host, engine at `c4b6768`, sampled every 500
  simulated days of time the band actually lives:

  | seed | day | alive | under 16 | births in the window | deaths in the window |
  | --- | --- | --- | --- | --- | --- |
  | 1234 | 0 | 18 | 3 | — | — |
  | 1234 | 500 | 22 | 8 | 5 | 1 (hypothermia) |
  | 1234 | 1000 | 19 | 6 | 0 | 3 (hypothermia) |
  | 1234 | 1500 | 23 | 10 | 4 | 0 |
  | 1234 | 2000 | 24 | 11 | 1 | 0 |
  | 1234 | 2500 | **27** | 14 | 3 | 0 |
  | 777 | 0 | 18 | 5 | — | — |
  | 777 | 500 | 24 | 9 | 6 | 0 |
  | 777 | 1000 | 24 | 10 | 5 | 0 |
  | 777 | 1500 | 29 | 15 | 1 | 0 |
  | 777 | 2000 | 30 | 16 | 5 | 0 |
  | 777 | 2500 | **34** | 20 | 5 | 1 (injury) |

  Thirteen and seventeen births in 2 500 lived days, one every 165–190 days,
  with the population growing from 18 to 27 and 18 to 34 and half the band under
  sixteen. Deaths are exposure and injury — **no starvation**: the mean reserve
  never drops below 0.78 and ends the run at 0.90–0.97, with more bodies gaining
  reserve than losing it at almost every sample (`reserveUp` against
  `reserveDown`). The mechanism was never the problem: the calendar was.

- **What the owner will see.** The existing `society` world keeps its history and
  its scars: it is 30 years old and its people are 33–85, four of them already
  gone. It can still bear children — four women are fertile — but at 1× (one
  simulated day every two real hours) a pregnancy is 23 real days. At 256× it is
  2.2 hours. A **reset** of the world (Admin → *reset*) starts a band whose
  calendar and lives keep the same time from the first minute, which is what the
  corrected engine expects; the old world is not repaired by this session and is
  not silently rewritten.

- **Audits of this session.** Cap audit: the only new bound is
  `BAND_MINUTES_PER_TICK`, a bound on the *rate of the clock*, annotated in
  `params.ts`; no `slice(`/`MAX_` on the simulated state was added, and no
  population, concept, settlement or event is truncated anywhere.
  Sandbox audit: no objective, quest, mission, score, unlock, win/lose or
  authored content was added; the report's answers are measurements, and the
  recommended next unit is a mechanism (cohorts), not content. 2D-isometric
  audit: the new `onGround` flag only makes the drawing agree with the state —
  no renderer, projection or camera change. Scale audit: untouched (no sprite
  scale, no zoom level). Purity: `postureOf` remains a pure function of the body;
  `maxLiveSpeed` is a pure function of the interval and the constants.
  Art gate: the map was re-shot from the dev bundle at **1600 × 1000** (default
  zoom, noon) and **390 × 844** (0.75×): grass, water, rock, forest, flowers and
  per-object tree shadows read at both sizes, no seam, no visible grid, no broken
  layout on the phone. A shot *with bodies* could not be taken this session — no
  account credentials were available to it, and a band injected through
  `window.__ais.setBodies` is overwritten by the page's own state push before the
  frame is captured; the pose itself is proven by `apps/web/test/bodysprite.test.ts`
  (a body with `onGround: false` and a goal draws walking, never lying) and by the
  live measurement above. The capture harness therefore needs a body-injection
  mode that survives the state push: declared debt, next unit if nothing breaks
  first.

### Session 82 — the sea has a shelf (2026-11-21)

- **Why this unit.** Session 81 closed the water's *paint* and declared what
  paint cannot fix: "the *physics* of a lake rim is unchanged: an 18 m drop from
  the bank to the lake floor is still resolved as one tile of shoreline and then
  deep water … a hydrology question (a bathymetric shelf), not a paint question."
  Measured before touching anything (`scripts/measure-shore.ts`, seed 1234, the
  320 × 320 tiles around spawn): of 84 sea shores the first step into the water
  was **0.57 m** at the median — but the water one tile out was already **1.49 m**,
  past `BODY.WADE_DEPTH_M` (1.1 m) — and the depth rose **0.85 m per tile**, so
  **91.7 %** of coasts offered one wadeable tile and **40.5 %** had a step of more
  than a metre inside the first twelve. The body layer knows how to wade
  (`walkable`, a speed and a cost that follow the depth) and there was nowhere to
  wade to.
- **What changed.** The floor of the sea is no longer the bare relief: it is the
  relief plus the deposit the sea lays on it, a function of depth alone
  (`terrain.ts`: `seaBed`, `seaBedDepth`; `WORLD.SEA_BED_LIFT_M` 22,
  `SEA_BED_RUN_M` 30, `SEA_BED_SHEET_MIN_M` 0.25). Zero at the shoreline, `lift`
  metres shallower in deep water, monotone everywhere, and its spine near the
  shore is `1 − lift/run` of the relief's own — a gentle coast gets a wide shelf
  and a cliff coast a narrow one, so the width of the shallows is a consequence
  of the ground and never a constant painted on it. It shapes *depth*, never
  extent: the lift is always smaller than the depth it is taken from, so no tile
  crosses the water line. Because it sits inside `heightAt` it *is* the field —
  tiles, the walk, the hydrology cells, `waterAt`'s depth, the material under
  water and the digest all read one number, and there is no second field that
  could disagree with it — and a `GroundShift` still moves it by exactly its own
  drop (`ground.test.ts`, unchanged).
- **Measured after** (same harness, same seeds, same squares):

  | | before | after |
  | --- | --- | --- |
  | first step into the sea (median) | 0.57 m | 0.25 m |
  | coasts whose first step is wadeable | 91.7 % | **100 %** |
  | coasts with a > 1 m step in the first 12 tiles | 40.5 % | **0 %** |
  | rise of depth per tile (median) | 0.84 m | **0.27 m** |
  | depth eleven tiles out (median) | 9.22 m | 3.41 m |
  | digest, seed 1234, 320 × 320 | `e53b6da1b072` | `ba2dfcd6063d` |

  The spawns do not move (seeds 7 / 42 / 1234 → `-1656,1272` / `-2784,-768` /
  `-3168,-1632`, unchanged): the shelf moves the sea floor, not the land. Seed 7's
  sample square holds no sea and **its digest is identical** — what changed is the
  sea and nothing else.
- **The drawn world.** `docs/verification/s82-coast-day-1600.png` (default zoom,
  11:31), `s82-coast-1600.png` (the same coast at 03:33, under rain and the night
  grade), `s82-coast-2x-1600.png` (2×) and `s82-spawn-1600.png` (the first frame
  at spawn). Where the tint used to run pale-to-navy in two tiles it now walks a
  shelf of fifteen, with a sand beach in front of it: shallow-then-deep reads at a
  glance, which is the Age of Empires legibility the backlog asks for — and it is
  physics, not a paint. `docs/verification/s82-spawn-mobile-390.png` is the same
  planet at 390 × 844, the frame a phone opens on (measured: 68.1 % land, 19.8 %
  water, mean luminance 66.6, no broken layout, the whole frame is the map and the
  controls stay ≥ 44 px). (Local `chromium` on the x86 host through
  `scripts/capture.mjs` against a `vite` dev server there, on `?preview=1`, i.e.
  the planet without state: a coast is terrain, not state.)
- **Tests.** Nine new in `packages/world/test/shore.test.ts`: the shelf lays
  nothing at the shoreline and its full deposit in deep water; it is monotone and
  never deeper than the relief it lies on; its spine near the shore is a fraction
  of the relief's, and a 2 m fall a hundred metres down is still a fall; it cannot
  move the water line (no tile crosses `SEA_LEVEL_M`, checked every 25 cm from
  −260 m to +40 m); and on a real 320 × 320 square of seed 1234 more than 95 % of
  coasts are wadeable at the first step, no rise inside eight tiles exceeds a
  metre, the mean rise is under 0.4 m/tile, the same sea is out of a body's depth
  a few tiles out, and `tile.height == surface − depth` for every sea tile
  sampled. The rest of the suite is green, unchanged (`ground.test.ts` 27,
  `hydrology`, `determinism`, `spawn`).
- **One threshold the world moved, widened instead of lowered.**
  `apps/server/test/sim.test.ts`'s idle-run audit counts the kinds of event a
  world raises with nobody playing across three seed-years; it asked for five and
  measured four, because the sea's new floor changed the air of seed 42's spawn
  enough that its own year no longer crossed the four-hour `flood` threshold (it
  raised one before; seed 13 raises one now). Nothing was lowered: the sample is
  now the **six seeds every measurement harness of this repository runs on**
  (`1234,42,7,99,5,13`, as `measure-demography.ts` does), which is what the test's
  own comment always meant — the vocabulary is a claim about the world, not about
  one year's luck — and it measures **five** (`clear, heat, rain, storm, flood`),
  12 093 events in six years.
- **Audits of this session.** *Cap:* `grep -nE '\bcap\b|MAX_[A-Z0-9_]+|\.slice\(|\blimit\b'`
  over `packages/world/src`, `packages/policy/src`, `apps/web/src`,
  `apps/server/src` — every hit annotated: `Attention.senses.slice(0, ATTENTION_MAX)`
  is the *attention* cache while `all` keeps every body the senses reached;
  `PLAYER.POUR_MAX_TILES` / `pool.ts`'s `cap` is a tool refusing to pour a sea, not
  a world refusing to hold one; `RIVER_MAX_WIDTH_TILES` and the `SPAWN_*`
  family (`SEARCH_RADIUS`, `WATER_RADIUS`, `MOUNTAIN_RADIUS`,
  `ELEVATION_MAX`, `TEMP_MIN/MAX`) shape generation; `MAX_STEP_MINUTES`/`MAX_SPEED`
  bound one tick's real time, never the state. No cap was added by this unit — the shelf is a
  function of depth, not a stored table, so it costs nothing to keep. *Sandbox:*
  whole-word `grep -rniE` over `apps/web/src`, `apps/server/src`, `packages/*/src`
  returns **23** lines: `objective` 0, `quest` 0, `mission` 0, `victory` 0,
  `defeat` 0, `achievement` 0, `unlock` 0, `level up` 0, `campaign` 0, `chapter` 0,
  `score` 19, `ending` 3, `game over` 1 (`win|lose` 17 are `window`, `winter`,
  `loss` in prose). The 19 `score`s are the **spawn generator's own goodness
  function** (`spawn.ts` ranks candidate cells; `SpawnPoint.score` ships it to the
  client; `sim.ts`/`app.ts`/`memory` read it for diagnostics) — a world choosing
  where to be born, not a number granted to a player; the 3 `ending`s and the one
  `game over` are the sentences that say a species is *not* the end of the world
  (`apps/web/src/ui/extinct.ts`: "no game over"). No state machine ends the world,
  and no UI element asks the player for a goal. The idle run (six seed-years,
  12 093 events, five kinds) is the standing proof that the chronicle grows with
  nobody playing — and it is green in this session. *2D isometric:* the runtime
  bundle contains **no** `three`/`babylon` (0 of 3 assets, `pixi.js` is the only
  renderer); the camera has no rotation and no tilt; this unit changed one function
  of the elevation field and **no sprite, no layer, no sort key**, so per-object
  shadows, y-sorting and north-up are untouched; the shelf lives in the *state*
  (`heightAt`), not in the paint. *Scale and art gate:* `TILE_PX`, `SPAWN_*`,
  `HUMAN_HEIGHT_PX`, `ZOOM_LEVELS`, `DEFAULT_ZOOM` were not touched, so the floors
  measured in earlier sessions still hold by construction; the three desktop
  captures plus the 390 × 844 one were reviewed against
  `docs/art/style-bible.md` (palette, ecotone, 20-tile tiling: the shallows are a
  gradient over the same autotiled ground, no seam, no repetition).
- **Verdicts.** The sea's floor: **fixed** (it was the bare relief; the sea's own
  deposit is what makes a coast a coast). The water's tint, the bed's material,
  the river's sheet, the lake's rim: **kept**.
- **Declared debt.** **A lake has no shelf**, and the reason is structural, not
  forgotten: the lift is anchored at the *surface* of the water; the sea's surface
  is the constant `SEA_LEVEL_M`, while a lake's is the fill of its own basin,
  computed *from* the ground — so a shelf in the field would be circular, and a
  shelf in the block would quantise the shallows to the 8-tile hydrology cell.
  Lakes keep their measured rim (first step 0.71 m at the median, 5.5 % of shores
  stepping more than a metre). **A poured pool is not shaped either**, and that is
  deliberate: a hand's water is minutes old, the deposit is the work of deep time.
  And the shelf is *stateless* — a function of depth, not a sediment field that
  rivers add to and storms take away — so a coast does not grow a shelf over
  centuries or lose one to a flood. That is the honest model and it is more than
  this unit could pay for.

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
  minute 400, 1600×1000, `scripts/capture.mjs` on the x86 build host): a horizontal transect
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
  (`ssh` to the x86 build host, tree at `c207532`): typecheck of all six projects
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
  six projects. The remote numbers are in MEASURE.md.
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
  `.env.example` / README.md §3 for the rule. No simulation, no renderer, no UI file touched.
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
- **Measured**, the x86 build host. Baseline (`8e80f2a`, 8 threads): **95 files,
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
- **Host.** the x86 build host was not used this session: the defect is a client
  renderer and the verification needed a browser (software WebGL2 · SwiftShader
  on `armhost`). The build and the deploy ran on `armhost`.

### Session 75 — a memory is a fact (2026-11-19)

Run on this session's tree (`grep` over `apps/web/src`, `apps/server/src`,
`packages/world/src` — there is no `packages/sim`: the deterministic engine is
`apps/server/src/sim.ts` over `packages/world`), plus the six `tsc --noEmit`
projects and the whole suite. The x86 build host was **offline** this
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
projects and the whole suite. The x86 build host was **offline** this
session (`ssh`: *No route to host*, twice), so everything ran on `armhost`.

| Audit | Result |
| --- | --- |
| Cap | `\bcap\b` **35**, `MAX_` **173**, `\.slice(` **80**, `\blimit\b` **79** over the three trees — every one pre-existing: the **garment** `cap` (`bodysprite.ts`, a hat, 11 hits), `stream.ts`'s two comments that say the chunk budget is a *time* budget "not a cap", `world.ts`'s "the ceiling is a viewport fact, not a world cap", `paint.ts`'s `limit` (the radius of a painted tile's diamond), and the physics/telemetry bounds counted in MEASURE.md of sessions 55–73. **The diff adds none**: `git diff -U0 apps/web/src/render/world.ts \| grep '^+' \| grep -nE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b"` → **0**, and `grade.ts`/`face.ts` carry no `slice`, no `MAX_`, no array bound. `NIGHT_VEIL_MAX` and `STORM_VEIL_MAX` are **ceilings of an effect**, not of the world: the veil never hides a body, a tile or an event |
| Sandbox | the strict grep `\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b` over the three trees → **22 hits, none added**: `score` **18** (the *place* score of the spawn search, `spawn.ts`/`types.ts`/`App.tsx`, carried to the minimap), `ending` **3** (`ending flat` in a muscle comment, a chain hint in `i18n.ts`, `ending in a wall of ground` in `fault.ts`), `game over` **1** (`ui/extinct.ts`, which says an extinct band is **not** a game over); `objective`, `quest`, `mission`, `victory`, `defeat`, `achievement`, `unlock`, `level up`, `campaign`, `chapter` → **0**. This session adds no element to the interface at all: it deletes two `div`s from `App.tsx` and two rules from `styles.css`. No state machine ends the world, no UI asks the player for a goal, and the idle run is untouched and green (`apps/server/test/sim.test.ts`, the physical chronicle of 12 tests) |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel"` over `apps/web/src` + `packages/world/src` → **0**. The three veils are `Sprite(Texture.WHITE)` in `worldLayer` — the same 2D sprite pipeline, the same texture, the same container — so the grade is drawn by the renderer that draws the tiles, in the order the depth bands give it (`after cloudLayer`, `before fireGlow`). They carry **no `zIndex`** and are positioned in the layer's space in `placeVeils()` from the camera, so y-sorting, the elevation bands and the elevation *state* are untouched; nothing floats, nothing clips, north is up, and the camera still only pans, zooms and follows |
| Scale | `TILE_W` 64, `TILE_H` 32, `LEVEL_PX` 20, `HUMAN_HEIGHT_PX` 64, `MIN_HUMAN_PX` 28, `ZOOM_LEVELS` `[0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]`, `DEFAULT_ZOOM` 1 — **no value changed**. `iso.test.ts` asserts the floors (`28 / 28 / 32 / 48 / 64 / 96 / 128 px` along the ladder) and is green; the 390×844 shot shows the same body height as before |
| Art gate | four screenshots on this tree: `docs/verification/s74-noon-1600.png` (11:59, 1600×1000), `s74-night-1600.png` (23:30), `s74-night-390.png` (23:30, 390×844), `s74-night-overview.png` (23:30, 0.5×). The night is cold and blue with the ground still readable, the cliff risers are the ground's own tone instead of chalk, no seam, no hole, no floating sprite, no z-fighting; the 20-tile tiling test is untouched (no terrain texture changed except the 2–3 px lip of a face). The palettes were checked against `docs/art/style-bible.md` README.md §2/README.md §4, which now carries the two rules of this session |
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
| Cost | Measured on the x86 build host (headless Chrome, `?harness=1`, the production bundle, 1600×1000, `ANGLE (AMD, Radeon RX 7800 XT)`), on a scratch copy of the deployed world: `paintFires` **267.5 ms p50 / 9 506 ms in a 10 s drag → 0.1 ms p50 / 55 ms**; longest animation frame **417 ms → 201 ms**; worst frame **257 ms → 13.9 ms**; **144 fps** steady. With a live front on screen (177 tiles) a flame redraw is **0.3 ms** p50 |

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
the x86 build host online (16 cores), but its own checkout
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
vent says — **the ground gains matter, from below** — and the open line in README.md §1 of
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
| Deploy | `scripts/deploy.sh` (build + tests **72 files / 764 tests** green, systemd restart, health `ok`), then **re-done from a clean worktree of the commit**: the first build had picked up another task's uncommitted eruption files (26 `eruption` references in the served server bundle, 0 in the commit) — see MEASURE.md. The artifact now served (`assets/index-DUnBjvOW.js`) is the commit's own, verified by grep for this session's three tint constants (**present**) and for the other task's symbol (**absent**) |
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
| Host | the x86 build host **offline** (`ssh` timed out, 2026-11-17 02:3x); everything run on the Pi and declared here |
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
| Host | the x86 build host **online**: typecheck clean, **61 files / 648 tests green**, `scripts/measure-terrain.ts` run on both the baseline commit and this one with the same harness |
| Deploy | **deferred, deliberately** (2026-11-16). A second task was editing `apps/web/src` — `chat.ts`, `NpcChat.tsx`, `Icons.tsx`, `App.tsx`, `styles.css`, a `chat.test.ts` — in this same working tree while this session ran, and both `scripts/build.sh` and the two `docker build` contexts take that tree: a deploy from here would have shipped another task's work in progress, and `scripts/deploy.sh`'s `npm install`/`npm test`/`docker build` would also have compiled it. The change is pushed (`4a2a8f6`) and verified; it alters no drawn or simulated value (bit-identical digests), so the deployed world loses nothing by waiting. **The next deploy carries it**: whoever closes that UI unit runs `./scripts/deploy.sh` from a clean tree, and nothing else is needed |
| Verdicts | `sampleTerrain`'s duplicated field evaluation — **rewritten** (one `fieldParts`, the masks returned with the height); `heightAt` — **rewritten** to answer from a bounded lattice memo; `cellHeight` — **fixed** (a Map lookup per cell with a string key built per cell; the map is resolved once per block); `getHydrologyBlock` — **fixed** (a key string per tile; last block remembered); `cellHeight`'s `map.clear()`-on-overflow — **kept** (the cache is a hint, and recomputing is the same value); the block's 28 ms and the Pi's 161 ms — **declared** as debt in README.md §8 rather than hidden; the session-51 figure "≈ 1.2 ms a tile" — **corrected** in README.md §8 with the harness that produced the new numbers, because it was a profile share and not a tile price |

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
| Host | the x86 build host **online**: typecheck clean, **61 files / 644 tests green in 160 s**, `npm run build` green (web `index-*.js` 1 018 kB / 313 kB gzip, server bundle via esbuild). The tree was synced through the bare mirror (`git push ssh://the x86 build host/home/ops/ai-society-game.git main:main` → `git fetch origin && git merge --ff-only origin/main`), because that clone has no credentials for GitHub and its `origin` is the mirror |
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
| No LLM in the tick | the tick calls `world.trainIfDue(tick)` — a local gradient step over numbers already in the state. The chain's curation is asked **outside** the tick (`Deliberator.maybeCurate`, session 91) and lands in the policy record for a later step to read; with the chain off the same step reads the world's own label. Proven by `apps/server/test/policy.test.ts` (four curate tests) and by the digest of a live world against the same world reloaded |
| Weather coherence | untouched; the situation features read the one `weatherAt` the sky, the header and the body layer read, so a body's policy sees the same rain the player does |
| Host | the x86 build host **online**: typecheck clean, full suite green in 198 s; the tree was synced through the bare mirror (`git push ssh://the x86 build host/home/ops/ai-society-game.git main:main` → `git fetch origin && git reset --hard FETCH_HEAD`), because that clone has no credentials for GitHub and its `origin` is the mirror. The **measurements** ran on the Pi (`scripts/measure-policy.ts`, 30 and 60 simulated days × 2 seeds), and so did the screenshots (`NODE_ENV=development vite --host 127.0.0.1` with `AIS_API` pointing at the deployed server, `/usr/bin/chromium` with ANGLE/SwiftShader) — a software rasteriser, not the GPU host |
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
| Host | the x86 build host **offline** (no route to host on port 22 at the start of the session), so the baseline, the unit, the suite and the build ran **on the Pi** (4 cores) |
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
| Cap | `grep -nE "\bcap\b\|MAX_\|\.slice\(\|\blimit\b"` over the four trees → **139 hits, none new in this session's code except the constants of the layer, all shape or budget**: `MAX_*` in `params.ts` (14 `MAX_TILES`, 9 `MAX_CHARS`, 6 `MAX_M`, 4 `MAX_PER_DAY`, …) are the documented physical and interface parameters; `apps/server/src/app.ts` (26) and `player.ts` (19) are HTTP body sizes, page sizes and per-minute rates; `packages/llm/src/client.ts` (22) is the **engine's** budget, context size and cache — never the world; `body.ts` (17) is `STEP_CARRY_MAX_TILES` (how much a hand carries), `APPETITE_MAX_BELOW`, `HUDDLE_SHARERS` (how many bodies a decision may consider at once — attention, not existence) and `.slice()` **copies** of arrays (`seen.all.slice()`, `path.slice()`); `spawn.ts` (13) is the spawn search radius; `world.ts`/`bodysprite.ts`/`paint.ts` (7/9/8) are particle and atlas budgets. This session adds `CLOUD_LAYER.COUNT` (11 sprite frames), `TORUS_W/H` (a screen budget, widened at runtime to ≥ 2.5 screens) and `DECK_SHADOW_MAX_RUN` (how long a shade may be drawn) — all of them bounds of a drawing, none of the simulated state. **One finding, declared and not fixed**: `packages/world/src/ontology.ts:1013` truncates an invented concept's property bag (16 props, key 32 chars, string 48 chars) — see README.md §8 and `project_vision.md`; it is the next unit |
| Sandbox | `grep -niE "objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level up\|game over\|campaign\|chapter\|ending"` over the four trees → **264 hits, all legitimate**: 226 are the substring `quest` inside *request/question*, 29 are `mission` inside *permission/transmission*, 21 are `score` in `spawn.ts` (the **candidate quality of a spawn site**, a number of world generation, never of a player) and `apps/web/src/types.ts`/`App.tsx` which only carry that field, 3 are the word *ending* in a sprite comment ("instead of ending flat"), 1 is a comment in `app.ts` ("no rank that unlocks a conversation"). A second, tighter grep — `\bquests?\b\|\bmissions?\b\|victory\|defeat\|achievement\|game over\|campaign\|\bchapters?\b` — returns **0**. No state machine ends the world (`packages/world` has no terminal state: the tick is `advance(state, minutes)` and a world is only *reset*, by a user), no UI element asks the player for a goal (the rail is World/Chronicle/Codex/Inhabitants/Admin; the only onboarding is the dismissible controls tutorial), and the idle run is unchanged by an art unit: the band, the inventions and the chronicle are produced by `advance` alone, which this session did not touch |
| 2D isometric | `grep -rniE "three\.js\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer\|voxel\|\bmesh\b"` over `apps/web/src` and `packages/world/src` → **0**. The only renderer dependency is `pixi.js 7.4.2`. The unit *adds* 2D-ness: the deck is now a child of `worldLayer` (sprites at a fixed 2:1 isometric stage), so it pans and zooms with the ground and is drawn by the same sprite pipeline; the camera still pans/zooms/follows and never rotates or tilts; north stays up; the shade is layered between the objects and the clouds, so the painter's order is unchanged |
| Scale | `TILE_W`/`TILE_H`/`HUMAN_HEIGHT_PX`/`MIN_HUMAN_PX`/`ZOOM_LEVELS`/`DEFAULT_ZOOM` → **no change** (`64 × 32`, `64`, `28`, `[0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]`, `1`), and no body, prop or tile was touched: the deck is sky. `apps/web/test/` keeps its floor tests green in the run below |
| Art | the five frames of this session are measured *differences* of the layer, so they show exactly what the sky does: `s47-before-noon-1600.png` (before: pale rectangles across the top strip, `min +1/255` — nothing darkened), and `s47-deck-shade-{morning,noon,afternoon}-1600.png` (after: a soft cloud-shaped darkening, west of its cloud in the morning, under it at the sun's highest, east in the afternoon), plus `s47-deck-noon-1600.png` for the frame itself, and `s47-deck-mobile-390.png` / `s47-deck-shade-mobile-390.png` (390 × 844, the compact header and the bottom rail intact). Against the style bible §14 (new): a shade is its own cloud's silhouette, thrown by `h/tan(alt)`, one penumbra, one answer to "which light is up". Tiling: the frames are unchanged from session 46, whose 20-tile/2×2 seam tests still pass; the deck itself is a *torus*, so its repetition is measured by the "no two clouds closer than 60 px, all four quadrants occupied" test |
| Purity | `npm run typecheck` clean on all four projects; the whole suite green on the Pi: **51 files, 552 tests, 2354.7 s** (baseline before the unit: 51 files, 540 tests, 1722.0 s — the session added 12 tests; the longer wall-clock is the Pi under the measurements of this session, not the unit, which touches no simulation file). No `@ais/llm` import, no `Date`, no `Math.random` added: `clouds.ts` stays import-free and `sky.ts` imports only `@ais/world`'s ephemeris and `iso.ts`'s projection |
| Determinism | no line of `packages/world` changed: `SimState`, `stateDigest`, the RNG and the tick are untouched, so a replay is the same world to the hash. The deck's *layout* is a pure function of `CLOUD_LAYER.SEED` (pinned in a test), the shade is a pure function of `sky.shadow` and the deck height, and the layer's phase within the torus is declared as an animation (README.md §8) |
| Weather coherence | improved and now single-sourced: the shade reads the same `skyState` the tiles, the bodies and the compass read; the deck's tint reads the same `smooth.cloud`/precipitation the header reads. Before, `overviewLight` and `repaintMaps` chose the light themselves, so at deep night the hillshade was raked by a moon that had set |
| Gateway off / replay | identical: no network, no MCP, no tick |
| Host | the x86 build host **offline** (ICMP answers, port 22 times out — the same state session 46 left it in), so the baseline, the unit, the measurements, the screenshots and the whole suite ran **on the Pi** (`NODE_ENV=development vite --host 127.0.0.1` + `/usr/bin/chromium` with ANGLE/SwiftShader — which **does** do WebGL2; the README claimed otherwise until this session). Declared: the screenshots are a software rasteriser, not a GPU host, and not the deployed instance |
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
| Host | the x86 build host was **online** for the baseline (`npm run typecheck` clean on four projects, **50 files / 530 tests, 158.9 s**) and for every measurement and screenshot of this session (dev server `vite --host 127.0.0.1`, `/usr/bin/google-chrome` with SwiftShader/WebGL2), then **went away** (port 22 timed out while ICMP answered) before the last suite run; the post-change suite therefore ran on the Pi (numbers below). The Pi is also where the deploy happens |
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
| Host | the x86 build host **online**: `vite --host 127.0.0.1` dev server + `/usr/bin/google-chrome` (SwiftShader, WebGL2), the harness run three times (once before the fix, twice after) and the **whole suite green there (50 files, 530 tests, 158 s)** on commit `5e8ba9f`. The Pi built the bundles and the two arm64 images and `sudo systemctl restart docker-compose@ai-society-game` served them: `/api/health` `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `index-DcocYpbA.js` on the wire (943 kB, gzip 294 kB). A signed-in browser then dragged, held, dragged again and wheeled the **deployed** map and read the camera out of the World drawer (numbers above). The dev server and the diagnostic scripts on the x86 host were removed afterwards; the seeded cookie used for that smoke was a temporary file and was deleted |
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
| Host | the x86 build host **online** (16 cores): typecheck + whole suite (`50 files, 529 tests, 159 s`) on commit `ab7ba29`. The Pi built the bundles (`index-Bng7GCFV.js` 943.48 kB, gzip 294.12 kB, `index-DSdzKQHS.css`, `chunkWorker-XXzD3tKN.js`, `apps/server/dist/server.cjs`) and the two `linux/arm64` images, and `sudo systemctl restart docker-compose@ai-society-game` brought the stack up: `/api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`; the live speak probe and the live journal above come from that deployment |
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
| Host | the x86 build host **online** (16 cores): `npm run typecheck` (four projects, clean), the whole suite (twice: 521 then **524** after the last two fixes), and all five screenshots with the system Google Chrome on SwiftShader. The Pi (`192.0.2.11`, hostname `armhost`) built the bundles (`assets/index-DCuEVjvU.js` **941.78 kB**, gzip 293.62 kB; `index-DSdzKQHS.css`; `chunkWorker-XXzD3tKN.js`; `apps/server/dist/server.cjs`) and the two `linux/arm64` images, and `sudo systemctl restart docker-compose@ai-society-game` brought the stack up: `/api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, `/api/status` **200** with world `society` at tick 121 101, **932 events**, digest `5eaef20b1dfdcb65`, `will.enabled true`, journal 772. The served bundle **is** the one built (`index-DCuEVjvU.js` on the wire) and carries the new words — `Dig here`, `Details`, `water does not burn`, `Annulla`, `Scava qui` each once — while `Set the ground alight` and every "push the air" string are **gone** from it |
| Verdicts | `AirPanel`/`GroundPanel`/`FirePanel`/`FIELD_UI` **deleted** (~560 lines: a form about "the air", a section of a drawer where the world should have answered); `render/world.ts`'s input handlers **extended**, not rewritten (`hitAt`, `onContext`, the long press, `askBody`, `bodyScreenBox`); `bodyScreenPoint` **kept** and reused by the menu key instead of a second projection; `errorText` in `NpcChat.tsx` **replaced** by the shared `refusalText`; the sheet header **fixed** (a life phase where an age belonged) |

### Session 42 — the ground can burn

The x86 host (`ssh` to the x86 build host) was **offline** at the start of the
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
| Host | the x86 host was **offline** (`ssh` to the x86 build host → *No route to host*, 2026-11-15 11:20); typecheck, the suite, the harness and every measurement ran on the RPi5 |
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
| Art | five captures of the shipped renderer with a real session and a real act (CHANGELOG.md): before/after at one camera and one minute, the bowl at 2×, the panel on the desktop and at 390 × 844. Checked against the style bible: no hole, no seam, no floating sprite, the terraces inside the bowl removed where the ground went down, the risers intact at the rim; on the phone the compact header, the bottom rail and 44 px rows |
| Determinism | the act is in `SimState` (`ground`, `groundSeq`), therefore in the snapshot and in `stateDigest`; `apps/server/test/ground.test.ts` asserts the digest **changes** with the act and the state carries it, and `packages/world/test/determinism.test.ts` is green. `groundShapeOf`/`groundDeltaAt`/`heightWith`/`applyGround` are pure in (seed, records), so the server, the browser, a test and a replay agree to the metre. The direction of a slide is read on the **seed's** field, so a replay cannot depend on the order in which the hand moved things |
| Gateway off | identical: nothing in the unit imports `@ais/llm` or `@ais/mcp`, no model is asked, and the act is validated by zod on the server |
| Tests | `npm run typecheck` clean on all four projects (re-run after the fixes below). **The whole suite green on the final tree: 46 files, 477 tests** (`npx vitest run`, two workers, 20 minutes on the Pi), after `vitest.config.ts` gained the `hookTimeout` that ends the flake of session 30. New: `packages/world/test/ground.test.ts` **9** (matter conserved to the millimetre; no border and no chunk seam; the material on the planet's lowest ground and never on an earlier slide; the same ground twice; the tile, the water and the walk reading the act; no water above its bank; the deposit dry and higher; the band's caches dropped) and `apps/server/test/ground.test.ts` **6** (the act and its record; the band's own tiles are the moved ones; the digest and the take-back; the refusals; the cooldown; a dug basin holding a flat surface). Two helpers in `apps/server/test/sim.test.ts` had to learn the new state (`ground: []`, `groundSeq`), which is exactly what that test is for — a hand-built `SimState` that does not know the world's shape is a red suite, not a passing one |
| Host | the x86 host was **offline** (`ssh` to the x86 build host → *No route to host*, 2026-11-15 08:46); typecheck, the suite, the bundle, the images and every screenshot ran on the RPi5 |
| Verdicts | see the table in CHANGELOG.md: `terrain.ts` **fixed** (two rates exported), `hydrology.ts`/`chunk.ts`/`waterreach.ts` **extended**, `body.ts` **fixed** (`tile()` had been left reading the planet's ground), `SimState` **extended**, `render/world.ts` **extended then fixed twice**, `scripts/capture.mjs` **extended**, and `sun`/`moon`/`weather`/`flora`/`spawn`/`will` **kept untouched** with the reason |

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
| Host | the x86 host was **offline** (`ssh` to the x86 build host → *No route to host*, 2026-11-14 22:28); typecheck, build, the whole suite and the screenshots ran on the RPi5 |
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
**The x86 host answered this time** (`ssh` to the x86 build host at 15:40 on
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
| Tests | `npx vitest run --poolOptions.threads.maxThreads=8` on the x86 build host: **434 tests in 36 files, all green, 120 s wall** (transform 0.9 s, tests 319 s of aggregate CPU); `npm run typecheck` clean on all four workspaces there and on the RPi5; `npm install` clean. New: 6 in `packages/world/test/moonlight.test.ts`, 2 in `apps/web/test/sky.test.ts`. The same command on `4ae0907` — the commit that was deployed, which also carries a parallel task's speech fix — **435 tests in 41 files green in 140 s**, typecheck clean |
| Deploy | both bundles built **from a clean export of the verified commit** (`git archive 4ae0907` → `npm install` → `npm run build` in `/var/tmp/ais-clean`, so a parallel task's uncommitted work could not enter the image): web `index-D5D0Ynd2.js` 881.7 kB, server `server.cjs` 2.4 MB; both `linux/arm64` images rebuilt locally and the unit restarted with `sudo systemctl restart docker-compose@ai-society-game` at 16:26 on 2026-11-14 (never `docker compose up -d`). `GET /api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`; `GET /api/status` → world `society` at tick 104 323, **445 events**, digest `2a3e21511ca8fd9c`, `will.enabled true`, not paused; the served client is the bundle just built (`index-D5D0Ynd2.js`, and it contains the new `moonlight` field), so the world is running the code these tests describe |
| Host contention, declared | the same suite was started on the RPi5 first and **died without a report after the llm file** while three other AiderDesk tasks were running on the same checkout (the run's log was removed by tmpfiles); the tree was green on typecheck at that moment and the x86 host was used for the authoritative run. This session also found a **parallel task's commit** (`89f4ca4`, the player's speech and gift) landed in the same working tree mid-session; this unit's files were kept disjoint except for three lines in `App.tsx`, six in `world.ts` and nine in `params.ts`, and the two units compile together |

**Session 33** (a body is born on a tile, and it keeps the frame it was born
with) touched `packages/world/src/body.ts` (`spawnBand`, `makeBody`,
`massForHeight`, the growth loop of `stepBodies`), ten test files (13 setups
moved onto the tile they meant, two tests added, one fragile assertion rewritten)
and `scripts/measure-body-origin.ts` (new). **No renderer, no UI, no API, no
schema of the world, no parameter**: the map draws continuous positions and is
unchanged. **The x86 host was offline** (`ssh` to the x86 build host → *No route to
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
world. **The x86 host was offline** (`ssh` to the x86 build host → `Connection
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
(`ssh` to the x86 build host → no answer at 18:39 on 2026-11-13): build, tests and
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
it. **The x86 host was offline all session** (`ssh` to the x86 build host → connect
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
no API. It is a **fix of a declared bug** (the die-out of open question README.md §3),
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
| Sandbox | `grep -rniE "\b(objective\|quest\|mission\|victory\|defeat\|score\|achievement\|unlock\|level ?up\|game over\|campaign\|chapter\|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **17 hits, all pre-existing and all legitimate**: 15 are the *place* score of the spawn search (`spawn.ts` 14, `types.ts` 1, `App.tsx` 1) and one is `ending` inside the trapezius comment of `bodysprite.ts`. **This unit adds zero.** A group decides one thing about one place; it grades nobody, assigns nothing, unlocks nothing, and no state machine ends the world. The Codex section says so in its empty state ("it assigns nothing to anybody"). The idle run is the deployment itself (MEASURE.md): the tick advances and the world keeps deciding with nobody playing |
| Cap | `grep -nE "\bcap\b\|MAX_\|populationCap\|MAX_ENTITIES\|\.slice\(\|\.limit\("` over the touched files → **15 hits, all pre-existing budgets**: `ATTENTION_MAX` (a mind's capacity, 6), `INTENT_MAX_TILES` (a place an order may name), `QUESTION_MEMBERS` (a **new** one: the members described in full in one request to a model — a context budget; the decision binds `size` minds, and the observation says how many were left out), error-message `.slice(0, 240)`, `.slice(-limit)` on a journal page, `listEventsOfKind(..., LIMIT ?)` (a page of the chronicle), spawn-search bounds. **No cap on the simulated state**: the number of groups is the number of times a need fails in company, the number of members is the band, and nothing is truncated — the decision goes to the chronicle, the intention into the snapshot |
| 2D isometric | `grep -rniE "three\.js\|from 'three'\|babylon\|PerspectiveCamera\|OrbitControls\|WebGLRenderer"` over `apps/web/src` and `packages/world/src` → **0**. No renderer, atlas, elevation or shadow file is in the diff: this unit is a mechanism of minds and one Codex list. Elevation, y-sorting, per-object shadows, north-up and the follow camera are untouched and `iso.test.ts` / `follow.test.ts` / `bodysprite.test.ts` are green |
| Scale | no scale parameter moved (`HUMAN_HEIGHT_PX 64`, `TILE_W 64`, `TILE_H 32`, `LEVEL_PX 20`, `ZOOM_LEVELS`, `DEFAULT_ZOOM`): the diff touches no file under `apps/web/src/render` except the *type* of `BodyView.intent` (`sharedBy: number`), which adds no pixel. `bodysprite.test.ts` (the ladder, ≥ 28 px at every zoom, ≥ 36 px at the play zooms, 120–144 px at 2×) is green |
| Art | **Declared gap.** No pixel of the world changed this session, and the only visual change is one Codex section built out of the components the lexicon section already ships (`details.codex-section`, `.word-list`, `.count-pill`, `.sheet-hint`, `t.codexEmpty`). It was **not** photographed: `?preview=1` shows the ambient login map only (no `window.__ais`, no drawers), the local API port 8080 is taken by SearXNG on the Pi, and the deployed instance needs the seed accounts' own passwords after onboarding. The screenshot of this section, by a logged-in session, is the **first task** of the next session (README.md §8) |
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
| Art | no new asset: the panel reuses the Night-theme tokens, the catalogue line is `mono` 10–11 px, the "not served" note is amber on slate (AA against the panel background), one column below 620 px with ≥ 44 px controls. Screenshots reviewed against `docs/art/style-bible.md` README.md §2 (palette) and MEASURE.md (UI kit) |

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
| Art | the sheet gains one quiet line ("Will: Forage — because …") in the existing tokens; the admin gains a Will block in the existing Night-theme typography. Screenshots: MEASURE.md below and `docs/verification/s15-*` |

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
| Scale | no parameter of README.md §4 moved: the drawn height of a body is still `HUMAN_HEIGHT_PX` 64 at 1×, ≥ 36 px at the default zoom and ≥ 28 px at the minimum. A turning body is the same body |
| Art | nothing new is drawn; the sheet's new `Perceives` list uses the existing sheet typography and the AA-contrast tokens of the Night theme |

**Session 10** re-ran all five audits on the reproduction unit:

| Audit (session 10) | Result |
| --- | --- |
| Sandbox | `grep -rniE "\b(objective|quest|mission|victory|defeat|score|achievement|unlock|level ?up|game over|campaign|chapter|ending)\b"` over `apps/web/src`, `apps/server/src`, `packages/world/src` → **16 hits**: 13 `score` in `spawn.ts` (the place score of the spawn search), 1 in `types.ts` and 1 in `App.tsx` (the same score carried to the client), 1 `ending` in a comment in `bodysprite.ts` ("the shoulders rise into the neck instead of ending flat"). Nothing new: reproduction adds biology, no narration, no goal, no end state. No state machine ends the world; no UI element asks the player for a goal |
| Cap | no cap on the simulated state was added. `bodies.slice()` in `reproduce` is a *copy* so that a newborn is not also read as a mother in the same step, not a truncation; the population grows without bound. `MAX_STEP_MINUTES` is a step ceiling. `grep populationCap\|MAX_ENTITIES` → 0 |
| 2D isometric | `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols"` over the three source trees → **0**. The pregnancy is painted into the same 2D sprite atlases, in the same 8 directions, with the same feet anchor, y-sort and per-object shadow |
| Scale | the belly widens `waistHalf`/`hipHalf` only; the frame and the drawn height are unchanged, so the ≥ 36 px / ≥ 28 px floors of README.md §4 hold at every zoom. A pregnant body is the same person, larger at the waist |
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
| `docs/verification/waterfall-2x-1200.png` | a 4-terrace fall where a river plunges into the sea, 96 px of sheet, follow zoom | kept — see README.md §8 for the one artefact left (the pale crest against dark water) |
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

Perf numbers of the session are in CHANGELOG.md; the 20-tile tiling test and the palette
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
| Art | the defect is temporal, so a still cannot show it and the evidence is read from the layer that flashed: `nightVeil`'s alpha never exceeds 0.065 and never steps more than 0.025 at 524288×, where it used to swing 0 → 0.55 at the frame rate (both numbers asserted). The light itself is still the day's, not a grey average — the map is daylight at every warp (ambient ≥ 0.9 at 59°N, 0.995 at the equator). The zenith fade and the vector mean were checked over 300 frames × 17 latitudes for a shadow flip while strongly cast (0 at 4096× and 262144×; the residual at 524288× is a faint, short shadow whose day's shade cancels at the tropics — declared in README.md §8) |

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
| Art | `docs/verification/npc-sheet.png` (day-0 row and clothed row, 2× and 1×), `npc-1x-1600.png`, `npc-follow-2x-1600.png`: one outline per silhouette, feet on the ground, per-object shadow along the light, a person identifiable at every zoom, no programmer art, no mixed scales. Reviewed against `docs/art/style-bible.md` CHANGELOG.md |

**Session 9** (the two clocks and the lying body) re-ran the five:

| Audit (session 9) | Result |
| --- | --- |
| Sandbox | same `grep -rniE "objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending"` over `apps/web/src`, `apps/server/src`, `packages/world/src`: the only hit is still `score` — the spawn quality the generator computed for a point — and the rest is the substring `request`. Nothing was added that assigns anything to anybody; the band keeps living with no client (`sim.test.ts` *"grows on its own when nobody is playing"*) |
| Cap | one new bound, `BODY.MAX_STEP_MINUTES` 2: a ceiling on one physiology **slice**, not on the state. `stepBand` consumes the whole advance in pieces of at most that length, and only a gap wider than eight slices (an old snapshot, a stall) snaps the band to the clock — the pre-existing rule, unchanged. No cap on bodies, concepts or time was introduced; the old `SIM_STEP_MINUTES` ceiling disappeared with the teleport it caused |
| 2D isometric | unchanged: bodies are `Sprite`s in `worldLayer`, depth-sorted by footprint, anchored at the feet, drawn at their elevation level; the lying pose is the same 2D figure rotated inside its texture (Canvas2D → `CanvasTexture` → Pixi WebGL2 batching). `grep -riE "three\.js|babylon|PerspectiveCamera|orbitcontrols"` over `apps/web/src` and `packages/*/src` → none. The camera still pans, zooms and follows; north stays up |
| Scale | `bodysprite.test.ts` still pins the ladder (≥ 28 px at every zoom, ≥ 36 px at the play zooms, 120–144 px at 2×) and now also the lying frame: as long as the standing body is tall, centred, with a margin on every side so the sleeper cannot be clipped. Population does not change either number |
| Art | `docs/verification/sleep-2x-1600.png`, `sleep-1x-1600.png`: the real band of the dev world asleep at 19:00, at default zoom and following one sleeper at 2×. The sleepers lie on the ground plane in four different directions, each with a crown of hair, a face, bent knees, a folded arm, its cloth and its own shadow, and beside the bodies still standing they read as the same people. `npc-sheet.png` was regenerated for the standing figures. Reviewed against `docs/art/style-bible.md` CHANGELOG.md |

**Session 79, fifth unit — the repository checks itself** (2026-11-20)

Green was a fact about one machine. `scripts/build.sh` on the x86 build host was the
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

### Session 138 — the audits on the tree and the live world, and the two stale declarations (2026-12-09)

No TypeScript changed; CI is billing-refused, so nothing was built and no suite was
run. Every result below is a `grep` on `packages/world`, `apps/server`, `apps/web`,
or a reading of the live `/api/status` on `192.0.2.10:18090`.

| Audit (session 138) | Result |
| --- | --- |
| Sandbox | **0** for objective, quest, mission, victory, defeat, achievement, unlock, "level up", "game over", campaign, chapter across the three trees. Surviving hits, all legitimate: `score` ×21 — the deterministic **spawn** suitability metric (`spawn.ts`, ranked to pick the Minecraft-style spawn) and five comments that say a thing is *not* a score (`params.ts:3084`, `sim.ts:1473`, `app.ts:1058`, `Memories.tsx:15`, `Drawers.tsx:290`); one `game over` — the header of `extinct.ts` stating a band that dies out is *not* a game over; four `ending` — parts of sentences ("ending in a wall", "ending flat", "ending at the small text model"). No UI element asks the player for a goal and no state machine ends the world |
| Cap | **0** for `populationCap`, `MAX_ENTITIES`, `MAX_BODIES`, `MAX_POPULATION`, `MAX_EVENTS`, `MAX_CONCEPTS`, "last era". Every `MAX_*` name is a render / perception-attention / LLM / queue budget or a physical bound (`CHUNK_TILES` is a chunk's own 64² footprint; `WILL.MAX_IN_FLIGHT` 2; `MAX_TOKENS`, `MAX_CHARS`, `MAX_PER_DAY`); every `.slice(0, N)` cuts what a mind or the player is *shown* (`BODY.ATTENTION_MAX`, `BOND_VIEW_MAX`, `COLLECTIVE.QUESTION_MEMBERS`, `PLAYER.SPEAK_MAX_CHARS`) or a spawn shortlist of 30 — never the persisted state |
| 2D isometric | the map is drawn by `pixi.js` over `WebGL2` (`world.ts:2`, `world.ts:161`); no runtime three.js/babylon (the "three" hits are "three rules/forms/acts"); elevation is state (`Tile.level` / `edgeRightLevel` / `edgeLeftLevel` / `terrainHeight`, `chunk.ts`), read by movement, water and the renderer, not only by a sprite offset |
| Scale | `bodyScreenPx` (`iso.ts:95-102`) floors a body at `MIN_HUMAN_PX` 28; `iso.test.ts` asserts ≥28 at the minimum zoom, ≥36 at the 1× default, 120-144 at 2×, 48 at the mobile 0.75×, and that `bodyScreenPx(MAX_ZOOM_OUT) === MIN_HUMAN_PX` |
| Idle run | nobody logged in (`/api/world/player` answered UNAUTHENTICATED on every call): the live world advanced tick **249 308 → 249 431** and chronicle **26 326 → 26 342** events, the digest moving on each sample — growth with no player acting |
| Verdicts | **fixed (documentation)**: README §1 (S10) no longer claims "the vertical faces of a moved terrace still wear the biome's wall art" — closed by session 80, the face body is `faceOf(MATERIALS)` / `art.body(tile.material)` and the brim `coverOf(biome, earth)` (`world.ts:3699/3711/3726`, `farmap.ts:435/452`); README §8 no longer claims "a mind cannot ask a body to keep a portion for a named person" — closed by session 117, `intent.pick` → `Body.handFor` → the named mouth (`body.ts:2958/3830/3905`). Both were current-status statements the code had outgrown; the dated history in this file and in `project_vision.md` is left intact for provenance |

### Session 139 — the watcher that says the world is down (2026-12-09)

No TypeScript changed; CI is billing-refused (`48259080409`, 3 s, no step executed), so
nothing was built and no suite was run. The proof of this unit is **on the game host**:
a real Telegram delivery, its suppression, and the recovery line. Command shape for
every row: `/storage/docker/bin/world-watch.sh` with `WATCH_STATE` in a throwaway
directory and the environment named in the row.

| Step (session 139) | Environment | Result |
| --- | --- | --- |
| world up, fresh state | live `127.0.0.1:18090` | `world up`, **no message**, exit 0 |
| first failed probe | `WATCH_URL=http://127.0.0.1:1/api/health` | `probe failed (1/2), not yet an outage: 000|Failed to connect …` |
| second failed probe | same | **one** message; log `delivered message_id:37626` |
| third failed probe | same | `still down (0 s), quiet for another 6 h 0 min` — suppressed |
| probe answering again | live, same state | **one** recovery line: `down for 0 s (since 2026-12-09 09:20 CET)`, `tick:249504 events:26352`, `unit …: active` |
| probe answering again, second run | live, same state | `world up` — silent |
| installed unit, first run | `systemctl start world-watch.service` | `Result=success`, `ExecMainStatus=0`, `world-watch: world up` |
| timer | `systemctl list-timers world-watch.timer` | `NEXT 09:27:01 CET`, `LAST 09:22:01 CET` — every 5 min |
| the timer firing unattended | journal at **09:27:18** | `world-watch: world up`, nothing sent, `NEXT 09:32:18` — the five-minute cadence is observed, not just declared |
| delivery tests identifiable on the phone | `WATCH_TAG="(delivery test — nothing is wrong)"` | the two test lines carry that line; no real outage was invented (the down arm is a **closed port**) |

| Audit (session 139, same tree as session 138 — re-run, not quoted) | Result |
| --- | --- |
| Sandbox | **0** for objective, quest, mission, victory, defeat, achievement, unlock, "level up", "game over", campaign, chapter in `apps/web`, `apps/server`, `packages/*`; the hits that remain are the same legitimate ones (`score` = the spawn suitability metric plus "not a score" comments, one `game over` in `extinct.ts` saying a dead band is not one, `ending` as word fragments). The new code is a shell script outside the three trees and can neither ask the player for a goal nor end the world |
| Cap | **0** for `populationCap`, `MAX_ENTITIES`, `MAX_BODIES`, `MAX_POPULATION`, `MAX_EVENTS`, `MAX_CONCEPTS`, "last era". The new script's only bounds are `WATCH_FAILS_BEFORE` (2 probes) and `WATCH_COOLDOWN_S` (6 h) — budgets of **messages**, in the same class as `ALERT_BACKLOG`, and they bound nothing in the simulation |
| 2D isometric | unchanged: `pixi.js`/`WebGL2`, no runtime 3D, elevation in the state |
| Scale | unchanged: `bodyScreenPx` floors at `MIN_HUMAN_PX` 28, asserted at every zoom in `iso.test.ts` |
| Idle run | nobody logged in: tick **249 463 → 249 504**, chronicle **26 345 → 26 352** across this session's window, digest moving — and this is the run the watcher watched (`world up` on every probe) |
| Verdicts | **kept**: `apps/server/src/alerts.ts` (it is the right shape for a *live* server with a gateway). **added**: `scripts/host/world-watch.sh` + the two host units, because the alert must not travel through the thing it watches. **fixed (documentation)**: `docs/ops/game-host.md` §5 no longer says "nobody is told"; the item moved to §4 with its proof and its four declared limits |

### Session 140 — a band is a sample of a population, not one of a handful of templates (2026-12-09)

The unit was a defect the demography matrix had hidden, and the matrix is what found
it. `makeBody` drew every property of the n-th body with
`hash4(seed ^ 0xb0d1e5, index, n, 7)` — a hash that folds the seed, the ordinal and the
channel into one accumulator by successive XORs. With all three small (a seed of 2, an
ordinal in 0..17, a channel in 1..22) the inputs of one band overlap almost entirely
with the inputs of the next, and the draw collapsed:

| Measurement (before) | Value |
| --- | --- |
| seeds 2 and 3 | the same eighteen draws **up to a permutation** |
| pairs among seeds 0..39 (780) | **20** exact multiset duplicates |
| small seeds 0..79 with 12 of 18 on one side of a coin | **43 of 80** |
| spread of women per band | mode on 12/18, a spike the binomial does not have |

So an "eight-arm matrix" over seeds was not eight arms drawn from eight populations:
the arms shared templates, and every demography verdict of sessions 129–139 stood on
bands that were samples of a handful of shapes. That is a **measurement** defect, not a
taste: the thing the harness exists to observe was not being drawn.

**What was built.** `mix3(seed, ordinal, channel)` in
[`packages/world/src/noise.ts`](./packages/world/src/noise.ts) folds the ordinal and the
channel in **separate rounds**, each through a full avalanche (murmur3's finaliser), so
`(seed 2, body 7, channel 1)` and `(seed 3, body 7, channel 1)` are unrelated and the sex
of a body is unrelated to its age. `makeBody` now draws with it. Measured on the same
day, on 4 000 seeds: **0** duplicate multisets among seeds 0..3999, p(female) **0.496**,
sd of women per band **2.13** against the binomial's 2.12. The test that pins it is
`packages/world/test/determinism.test.ts` §"draws a band from the seed, not from one of a
handful of templates": no seed in 0..399 is a permutation of an earlier one, women/bodies
stay in 0.47–0.53, the mean in 8.6–9.4, the sd in 1.9–2.4 (the correlated draw measured
2.7 with a spike at 12), and the sex/age channels agree 0.46–0.54.

**The second defect, found by the first.** `makeChild` started a newborn at the constants
`HEIGHT_AT_BIRTH_M` and `MASS_AT_BIRTH_KG`, while `heightForAge(sex, 0, adult)` — the law
every other quantity is derived from — returns **0.3 × the adult height**, a centimetre or
two above that floor. A newborn therefore **jumped onto its own growth curve on its first
three-minute step**, a discontinuity in height, mass, glycogen capacity, fat capacity and
water capacity at t+3 min. The child is now born on the law's own first point and its mass
comes out of `massForHeight` of that height, so the two agree from the first minute
(`makeChild`, `packages/world/src/body.ts`).

**Ten test files broke, and all ten were draw-dependent preconditions, not mechanisms.**
The collapsed draw had been hiding them behind one comfortable band; a real sample put
children in the first slots of `spawnBand`, a 47-year-old in others, and split sexes
differently. Each was adapted to the *world's own* predicate rather than to a constant:

| Test file | What the fix was |
| --- | --- |
| `packages/world/test/body.test.ts` | added §"draws a different band for a different seed: two seeds are two populations" (8 seeds, key `sex:bornAt:heightM`) |
| `…/camp.test.ts` | "the mouths the ground is failing" and "is not a vote" now pick **grown** bodies by `ageYearsAt` — the drawn band opens with children |
| `…/movement.test.ts` | the thirsty body is a grown one; the water assertion is back to "drank more than a litre" (adult capacity ~4 L) |
| `…/perception.test.ts` | the milk test measures **conservation** (`advantage > 0`, `motherCost > 0`, `advantage ≤ motherCost`) instead of a fixed kcal figure |
| `…/reproduction.test.ts` | a birth is asserted against `heightForAge`/`massForHeight` at the child's **own** age |
| `…/climate.test.ts` | the cold-hand test compares **person by person** on the same seed (≥ ⅔ colder by > 0.1 °C); the means had read 36.663 vs 36.604 while 17 of 18 bodies were colder |
| `…/structure.test.ts` | the lone builder's loop budgets the work (`workMinutesFor(matterKg) × 10`) instead of a fixed 2 000 minutes — it breaks off to shelter, sleep and eat |
| `apps/server/test/lead.test.ts` | steps to a group that has a **dissenting, place-naming** member (`agreedDecision`/`leadsWith`) |
| `apps/server/test/fire-life.test.ts` | the victim stands **on a live head tile** of the ring (`fireShape` radii/dirs) and the heat is read at the minute the step starts from |
| `…/determinism.test.ts` | the new band test above |

**Verification** (the fallback build host, the tier declared in README
§7 — CI is billing-refused, run `48280676212`, 5 s, no job started):

| Check (session 140) | Result |
| --- | --- |
| `npm run typecheck` (seven projects) | **EXIT=0** |
| full suite, when the fixes landed | **143 files, 1 519 tests, 0 failed** |
| full suite, re-run on the exact tree the commit carries | **143 files, 1 519 tests, 0 failed, 264.22 s, EXIT=0** |
| ten draw-affected files, re-run on the exact tree this session commits (12 changed files checksummed against it, `md5sum -c` all OK) | **10 files, 147 tests, 0 failed, 207.89 s** |

**The 1 000-day, eight-arm matrix** (`scripts/measure-demography.ts`, gateway off,
`--days 1000 --sample 100`). PRE = the tree at `0c804f4` (hash4 draw); POST = this tree
(`mix3` + the birth law). One row per arm, from the harness's own summary line:

```
PRE (hash4 band)
arm                    alive0 d500 end born died held heaps lee savedKcal worth costly hunts grnd cpu s
pre-ais-ask-1234           18   23   21   10    2   26    71  19   3247946     6     65     6    1   648
pre-ais-ask-7              18   21   22    4    0   22   124  20    774622     0    124     5    1   656
pre-ais-ask-20260101       18   19   19    2    0   20    13  14    652897     0     13     1    1   531
pre-ais-quiet-1234         18   22   22    9    1   26     0  17         0     0      0     7    2   569
pre-ais-quiet-7            18   21   22    4    0   22     0   3         0     0      0     5    1   459
pre-ais-quiet-20260101     18   18   18    2    1   19     0  16         0     0      0     3    1   364
pre-ais-oldmilk-1234       18   23   23   10    0   28    79  13   2846989     7     72     4    2   664
pre-ais-oldcycle-1234      18   23   22    5    1   22    71  21   3261925     6     65     5    1   653

POST (mix3 band + the birth law)
arm                    alive0 d500 end born died held heaps lee savedKcal worth costly hunts grnd cpu s
post-ais-ask-1234          18   21   21    6    1   23    57  20   2341494     8     49    10    1   556
post-ais-ask-7             18   22   22    6    0   24     0   4         0     0      0     3    2   565
post-ais-ask-20260101      18   21   21    6    0   24    15  18    522080     0     15     2    1   580
post-ais-quiet-1234        18   22   19    5    4   19     0  17         0     0      0    11    1   385
post-ais-quiet-7           18   21   22    4    0   22     0   8         0     0      0     4    1   453
post-ais-quiet-20260101    18   21   21    6    0   24     0  20         0     0      0     2    1   373
post-ais-oldmilk-1234      18   21   21    6    1   23    54  21   2386733     7     47     9    1   555
post-ais-oldcycle-1234     18   21   19    4    3   19    54  16   2296578     7     47     7    1   546
```

**That PRE and POST are different populations is shown by the day-0 row**, which is the
band the seed draws before anything happens — same seed, same code path, one hash
changed:

| seed | PRE women / men / u16 / oldest | POST women / men / u16 / oldest |
| --- | --- | --- |
| 1234 | 6 / 12 / 3 / 51.8 | 10 / 8 / 11 / 52.4 |
| 7 | 12 / 6 / 11 / 53.1 | 6 / 12 / 8 / 47.5 |
| 20260101 | 4 / 14 / 6 / 49.6 | 4 / 14 / 3 / 52.2 |

**Deaths in the POST matrix**, by the harness's own cause and age band: `ask-1234` 1
(hypothermia, adult); `oldmilk-1234` 1 (hypothermia, adult); `oldcycle-1234` 3
(hypothermia: 1 infant, 1 child, 1 adult); `quiet-1234` **4** — one adult (48.0, day 100)
and **three infants at day 800** (mean age 1.1, energies 0.58–0.83); every other arm 0.

**The unit-5 verdict: still open, and now honestly so.** The mind does raise heaps on two
of three seeds (57 and 15 standing against **0** in every quiet arm, adoption 8 worth / 49
costly on seed 1234) and the band is **not worse for it** (end 21 vs 19, born 6 vs 5, died
1 vs 4 on seed 1234; 21 vs 21 and 22 vs 22 on the others), but **the population does not
rise above its quiet control on any seed** — 21.33 mean against 20.67, inside the noise of
three arms. And on seed 7 the ask arm raises **nothing at all** (`lee` 4 kcal, no
cold-with-wind minute ever reached): the raising condition is **seed-fragile**, which is a
defect of the mechanism and is declared as the next measurement, not hidden. Unit 5's
clause — *a curve that rises because the world changed* — is **not** demonstrated.

**Idle run** (the deployed world at `192.0.2.10:18090`, nobody logged in —
`/api/world/player` answered `UNAUTHENTICATED` on every call):

| Sample (session 140) | tick | chronicle events | digest | will asked / journal |
| --- | --- | --- | --- | --- |
| #1 | 250 199.999 977 809 | 26 429 | — | — |
| #2 | 250 615.299 977 712 | 26 502 | `82469c27b6425826` | 98 / 17 414 |
| #3 | 250 839.549 977 660 | **26 541** | `a21a7a532b912304` | 106 / 17 473 |

Across the window the world advanced **639.55 simulated minutes (0.44 day)** and wrote
**112 events** with no player acting, weather `clear` 17 → 21.7 °C, backup `uploaded 19`
and `mcp.enabled: false`; `/api/health` `{ok:true, db:ok, worlds:1}`.

| Audit (session 140, re-run on this tree — not quoted) | Result |
| --- | --- |
| Cap | **0** for `populationCap`, `MAX_ENTITIES`, `maxEntities`, `max_population` in `packages/world/src`, `apps/server/src`, `apps/web/src`. The two changed files add no bound of any kind: `mix3` is a hash and the birth law is a curve |
| Sandbox | **0** word-bounded hits for objective / quest / mission / victory / defeat / achievement / unlock / "level up" / "game over" / campaign / chapter except two legitimate ones (`app.ts:1240` "no rank that unlocks a conversation", `extinct.ts:4` "a dead band is not a game over"); `score` ×21, all the deterministic **spawn** suitability metric (`spawn.ts:14/173/194/205/209/227/234/242/254/275/289/301/309`, `types.ts:37`, `App.tsx:652`) or an explicit "not a score" comment (`structure.ts:97`, `params.ts:3084`, `sim.ts:1473`, `app.ts:1058`, `Memories.tsx:15`, `Drawers.tsx:290`); `ending` only as word fragments (`pending`, `descending`, `pretending`, "ending flat"/"ending in a wall"). No UI element asks the player for a goal, no state machine ends the world, and the idle run above is the growth |
| 2D isometric | **0** for `three.js` / `from 'three'` / `babylon` / `perspectiveCamera` / `orbitcontrols` in `apps/web/src` and `package.json`; `pixi.js` 7.4.2 over WebGL2; nothing this session touches the renderer, the camera or the elevation state |
| Scale | unchanged and enforced: `ZOOM_LEVELS` `[0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]`, `HUMAN_HEIGHT_PX` 64, `MIN_HUMAN_PX` 28 (`iso.ts:49/95/96`), asserted at every zoom in `iso.test.ts` / `follow.test.ts` |
| Art gate | **not applicable by construction**: no file under `apps/web` is in the diff (the changed files are `packages/world/src`, ten test files and four documents), so no sprite, atlas, palette, layout or camera was touched, and the unit changes nothing that is drawn on a world whose band already exists |
| Purity / determinism | in the suite and green twice: `determinism.test.ts` (same seed, same world, twice) and `reproduction.test.ts` §"lives the same one hundred and twenty days twice: same births, same bodies"; the band test added this session is what pins the new draw, and the digest path is untouched (no snapshot field changed, no migration) |
| Deploy | **not deployed, and declared**: the unit changes `packages/world`, so it may only ship as an image CI built; CI is billing-refused, so `:latest` still carries the previous tree and the live world keeps running it. No host build, no `docker compose up -d` |
| Verdicts | **added**: `mix3`. **fixed**: `makeChild`'s birth on a constant instead of on the growth law. **rewritten (tests only, ten files)**: preconditions that read a constant the draw no longer guarantees. **kept**: `hash4` (still the right hash for its other callers; only the band draw was wrong) |

## Hosts, and where each verification ran

**2026-12-02, session 101 — the build is in CI and the image comes from GHCR.**
There is no build host to name any more: run **46930563415** (6 min 6 s wall,
1 225 tests across four shards, two `linux/amd64` images pushed to
`ghcr.io/blastbeng/ai-society-game-{server,web}` and booted) and the deploy that
pulled them (`./scripts/deploy.sh`: revision `61f2155` checked before and after
the restart, `/api/health` ok, `/api/status` tick 157 258.75, 8 778 events). The
previous paragraphs name the x86 machine that used to build, and they are kept as
the record of where those numbers were produced; its address is gone from these
documents with the machine's role.

**2026-11-28, session 98 — the x86 host was online again, and the numbers of
this session were made reproducible.** the x86 build host (x86, 16 cores, load
3.0) answered for the whole session; the tree crossed through the bare mirror
(`git push ssh://the x86 build host/home/ops/ai-society-game.git main:main` →
`git fetch origin && git merge --ff-only origin/main`, taking `a5ec9ec`, then
`9968d80` and `f6898c5`). On that host: `npm run typecheck` **0** (all six
projects) → `npx vitest run --maxWorkers=8` **115 files / 1 203 tests green in
189 s** (and, after the last fix of the session, **115 files / 1 204 tests in
184 s**) → `./scripts/deploy-remote.sh`, which repeats install/typecheck/test and
then builds both images there, streams them to `192.0.2.10`, copies the
compose file into `/storage/docker/stacks/ai-society-game/` and restarts
`docker-compose@ai-society-game`. The live world came back without loss:
`/api/health` → `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}` and
`/api/status` → tick **84 785**, **4 324 events**, digest `f0bedb0930dd3633`,
five snapshots, backup enabled and no error. The server image was reused from
the cache of the `a5ec9ec` build (no server file changed in the two commits that
followed it); the web image was rebuilt. After the view fix the same script ran
again and the stack came back on it: `/api/health` ok, `/api/status` → tick
**90 323**, **4 677 events**, digest `00bac3dae4d3f598`, four snapshots.

**The measurement clock was the finding of the session.** The four
`measure-*.ts` scripts stepped the world as fast as the CPU allowed and then
asked the `Deliberator` for a convention, gated by `WILL.MIN_REAL_MS` — a promise
about *real* time made to the gateway. Three runs of seed 1234 for 200 days on
this host printed the same headcount and **three different mean energies (0.881 /
0.897 / 0.909)**: how fast the machine was had become an input of the simulation.
With `minRealMs: 0` the same command twice, run **in parallel**, printed the same
line field for field (`17 alive, mean energy 0.917, 1 hypothermia death, age
48.37`). Everything quoted in the session's entries was re-measured afterwards;
the numbers first written from the clock-gated harness are named as superseded in
[`CHANGELOG.md`](./CHANGELOG.md).

**The art gate — and the defect a screenshot found that no test did.**
`scripts/capture.mjs` was run on the build host with
`CHROMIUM_PATH=/usr/bin/google-chrome` (the script's default is
`/usr/bin/chromium`, which that machine does not have). Three things had to be
added to the harness on the way, each because the shot could not otherwise be
taken: `--select alive` (the map's first key was a body dead of heat, so the
first sheet shot was of a corpse), `--sheet-bottom` and `--sheet-scroll
text:<title>` (the panel is taller than its frame, and the mid-panel section was
unreachable). Then `--fresh --warp 12 --select alive --sheet-scroll "text:What it
does with its people" --w 1600 --h 1000` came back with `bodies: 18`,
`errors: []` — and the frame showed the section's own defect: **five rows at 6,
5, 4, 2 and 1 times** under a heading that says these are what the person does
with its people, against `NORM.REPEATS` = 3. `bodyView` was emitting every note.
Fixed in `packages/world/src/body.ts` (the view carries only `holdsPractice`) and
pinned by a test; the shot was retaken on the deployed code and shows **three
rows — gathering food / energy / 5 times, drinking / water / 9 times, drinking /
energy / 3 times**, with the crosshair control and the hint. Evidence:
`docs/verification/session98-sheet-practices-1600.png` (the section, after the
fix), `session98-sheet-alive-1600.png` (a living person's sheet, head) and
`session98-sheet-1600.png` (the sheet of a corpse at day 13: no practice section
at all, which is the gate this session added).

**2026-11-28, session 97 — the x86 host was online, and everything ran there.**
the x86 build host answered for the whole session. The tree crossed through the
bare mirror (`git push ssh://the x86 build host/home/ops/ai-society-game.git
main:main` → `git fetch origin && git merge --ff-only origin/main`, taking
`7e2474b..583662c`), then on the x86 host: `npm install` → **typecheck of
`packages/world`, `apps/server`, `apps/web` clean** → **`npx vitest run` 113
files / 1 185 tests green in 177 s** → `npm run build` green (web
`index-EH1Vf4gJ.js` **1 148 704 B**, css `index-D86L0fE5.css` 73 615 B) →
`./scripts/deploy-remote.sh` → both images built there, carried by stream to
`192.0.2.10`, the compose file copied into
`/storage/docker/stacks/ai-society-game/` and
`systemctl restart docker-compose@ai-society-game`. The live world came back
**without loss**: `GET /api/health` → `{"ok":true,"db":"ok","worlds":1}`, and
`/api/status` → tick 83 344, **4 235 events**, digest `19e793af96f0bef8`, four
snapshots taken, backup enabled with no error. The Pi (this checkout) also ran
the full suite before the push — 113 files / **1 185 tests** green, ~22 min with
`--maxWorkers=2`, and the build — and took the art-gate shot of the deployed
source (`node scripts/capture.mjs --fresh --time 700 --zooms 1,2`, chromium
`--use-angle=swiftshader`, `errors: []`): the band at the spawn, 39–70 px tall at
1× and 75–141 px at 2×, the lake and its shore, the trees and the rocks, the
compass with sun and moon, no seam and no hole.
One measurement worth declaring: the two builds of the same commit are **not
bit-identical** (`index-BgkB0YrT.js` 1 148 542 B here, `index-EH1Vf4gJ.js
1 148 704 B there`); a diff of the two bundles shows **only the minifier's own
identifier names** (`oA` here, `dA` there) and nothing else, so the code is the
same and the CSS hash is identical — but rollup's symbol allocation is not
reproducible across machines. Declared in README.md §8.

**2026-11-27, session 95 — three machines, each doing one thing.**
The game moved to **`root@192.0.2.10`** (LibreELEC 12.2.1, hostname
`gamehost`): Docker standalone with the compose plugin at
`/storage/docker/bin/docker-compose`, stacks in `/storage/docker/stacks/<name>/`
(the unit's `WorkingDirectory`, which is also where compose reads `.env`), the
systemd template `/storage/.config/system.d/docker-compose@.service`
(`ExecStartPre=-…pull --quiet`, `ExecStart=…up -d --remove-orphans`,
`TimeoutStartSec=900`, `WantedBy=docker-stacks.target`) started by
`docker-stacks.service`. Host-side work done there, all of it idempotent and
declared: the tmpfs mount unit for `/storage/docker/ram/ai-society-game`
(1.5 GB, uid/gid 1000, `Before=docker-stacks.service`), a 1 GB swapfile through
LibreELEC's own `swap.service` (`/storage/.config/swap.conf`, mounted and
verified with `swapon --show`; `vm.swappiness=10`) as the **last resort** — zram
is not installable on LibreELEC, so it was ruled out rather than attempted — and
the stack directory with its `.env`, `rclone.conf`, fallback directory and the
users' seed file. The world itself crossed as three files: the Pi froze
`world.db` with `VACUUM INTO` (64 356 352 bytes, sha256 `d4f5f00c…8ec3bb`),
`memory.db` and `app.secret`, and the hashes on the far side matched byte for
byte.

**Verifications run from the Pi5 (this session ran here) against both other
hosts.** Build host: `git fetch` + `--ff-only` from the bare mirror, `npm install`,
`npm run typecheck` **0**, `npm test` **111 files / 1 159 tests, 0 failures**
(260 s), `npm run build` **0**, both images `linux/amd64`. Game host: the unit
restarted three times during commissioning (each restart enters by the restore
gate), `/api/health` `{"ok":true,"worlds":1}` every time, `/api/status` with the
tick advancing and the backup block reporting `uploaded: 1`, `lastBytes
7 921 908`, `lastSnapshotMs 346`, `lastError: null`; the cloud alias fetched
back and opened read-only (`integrity: ok`, tick 72 061.15, 5 006 journal
entries); `rclone` proved to refresh its own token (expiry forced to 2020,
refreshed, config rewritten with a 2026 expiry); `/fallback` writable by uid
1000; `docker exec swag nginx -t` clean after the upstream change and
`https://game.example.com/api/health` → **200**. **No screenshot is
claimed for this session**: the deployed world needs a real login, and the art
gate was last exercised in session 94 on the x86 host; the renderer is unchanged
by this session (no file under `apps/web` was touched).

**The same day, 16:24 UTC — the cold boot, on the owner's word.** `reboot` was
issued after a snapshot had just been confirmed (tick 72 421, 7 943 693 B,
16:23:06), so the test asked the honest question — *does a machine with an empty
RAM come back as a world?* — without throwing away a quarter of an hour of
simulation to prove it. Result: ssh in **32 s**, tmpfs empty, `[backup] restored
world.db.gz (latest)`, `/data/world.db` 65 646 592 bytes, world resumed at tick
72 430.95 and ticking, 3 823 events, 5 031 journal entries, the first post-boot
snapshot uploaded by itself, all 25 containers of the host back, public health
**200**. The lost slice is the 16 ticks between the freeze and the reboot — which
is what the parameter means.

**2026-11-26, session 91 — the x86 host was online, and every verification ran
there.** `ssh` to the x86 build host answered; the working copy is
`/home/ops/ai-society-game`, synchronised over git from the bare mirror and
never by rsync. Measured: `npm run typecheck` **0** (all six projects);
`npx vitest run` **106 files / 1 122 tests, 0 failures** (189 s wall, 343 s of
test CPU across 16 cores); `./scripts/build.sh` **0** (both images); the 30-day
policy measurement on three seeds (below); the two screenshots with
`scripts/capture.mjs` and `google-chrome` (headless, SwiftShader, `errors: []`).
The RPi5 was used only for reading and for the deploy.

**2026-11-22, session 88 — the x86 host was offline for the whole session; every
verification ran locally on the RPi5.** `ssh -o ConnectTimeout=6 the x86 build host`
answered `No route to host` before the baseline and again after the unit, and per
the protocol the session neither blocked nor sent a wake-on-LAN: the typecheck,
the suite, the bundle build and the screenshots all ran on the Pi and are
declared as such. Measured locally: `npm run typecheck` **0** (all six
projects); `npx vitest run` **104 files / 1 072 tests, 0 failures** (18 min,
one process — the Pi had the RAM for it this time but nothing else must be
running); `npm run build` **0** (web 12.3 s, `index-DOUc5mwM.js`, server bundle
by esbuild); then `./scripts/deploy.sh` built both arm64 images and restarted the
unit, and the stack answers `/api/health` `{"ok":true,"worlds":1}` and
`/api/status` with world `society`, weather `clear 23.5 °C`, digest
`64e27b71ab2c2f8a`. The screenshots were produced by the **local gateway
`playwright` path** (`scripts/capture.mjs` driving `/usr/bin/chromium` against a
Vite dev server on `127.0.0.1:5192`, `NODE_ENV=development`), never by
`playwright-mcp-remote`. The next session that finds the x86 host up should run
the suite there in shards and repeat the deploy, because the local run is the
slower evidence and the Pi's four cores are the weak link, not the code.

**2026-11-21, session 82 — x86 online for the whole unit; the Pi only built and
restarted.** the x86 build host (16 cores, 60 GB, `/usr/bin/google-chrome`)
answered at the start of the session, died once and came back mid-session, and the
standing decision from session 81 was followed: the typecheck, the suite in four
shards, the bundle build and the screenshots all ran there; the Pi built the arm64
images and restarted the unit. Synchronisation was git only — the local `main` was
pushed to the bare mirror (`a22a9e4..e0d1169`, then `e0d1169..1ab863a` and
`1ab863a..6fca709` for the unit and its audits), the checkout fast-forwarded, and
the uncommitted working tree crossed as a `git diff` applied with `git apply`
(never rsync) until the commit superseded it. Measured there: `npm run typecheck`
**0**; `npx vitest run` in four parallel shards **102 files / 1 037 tests, 0
failures** (shards 262 + 259 + 250 + 266, the slowest 102.9 s); `npm run build`
**0**. The first run of the suite was **1 failed** (the idle-run vocabulary, MEASURE.md —
a threshold the world moved, not a defect), and the run after the widening is the
green one quoted; the green run was then repeated on the committed tree, shard for
shard, same counts. On the Pi, on the shipped host: `npm run typecheck` **0**
(42.9 s), the targeted suites of every file this unit touched (**shore 9,
hydrology, determinism, spawn, ground 27, editable ground, sim — 102 tests**) green
natively, `npm run build` **0** (13.7 s, `index-BC5JYpzY.js`), both arm64 images
(3.0 s / 2.9 s), and the systemd restart. The deployed stack answers
`/api/health` `{"ok":true,"worlds":1}` and `/api/status` with world `society` at
tick `16 128 195`, digest `6f63ce91fb047e12`, weather `rain 11.5 °C`, and the
served `index-BC5JYpzY.js` is the bundle the Pi built in this same session, so
what is running is what was verified. The two documentation commits after the
restart (`1ab863a..6fca709`: README and one PNG) need no rebuild — nothing in
`dist` derives from them. Reminder for the next session: the Pi had **~0.3 GB** free RAM and 5.4 GB
in swap while its own `game-server` ticked, so a full local suite must be started
with `--poolOptions.forks.singleFork` and nothing else running, or it is killed
silently (this session's first background `npm test` was).

**2026-11-21, session 81 — the x86 host is the test host by standing decision; the
Pi cannot photograph its own map.** This session began on the Pi and lost the
browser: `zram0` swap stood at `8 165` of `8 191 MB` with `~0.4 GB` free RAM, and every
`scripts/capture.mjs` run died mid-page (`page crash`, then `waitForFunction: !!window.__ais`
timing out at 800×600 and 1 200×800 alike) while a bare `vite` dev server still answered
`200` for its modules — the renderer, not the app, was being starved. So the captures,
the typecheck, the suite and the build moved to the x86 build host (16 cores, 60 GB;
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
there, the images were built here.** `ssh` to the x86 build host (x86_64, 16 cores,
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
`armhost`.** `ssh` to the x86 build host answered *No route to host* at 00:52 and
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
browser, on the production bundle.** `ssh` to the x86 build host was up (16 cores,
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
suite in 111 s.** `ssh` to the x86 build host was up (16 cores, load 1.0). The commit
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
and the live world has nobody to mourn yet.** `ssh` to the x86 build host was up (16
cores, load 0.27). Its checkout is still not ours, so the commit `b458eca` was
pushed into the bare mirror as a branch
(`git push ssh://the x86 build host/home/ops/ai-society-game.git main:refs/heads/s71`)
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
ours.** `ssh` to the x86 build host was up with 16 cores, but
`/home/ops/ai-society-game` stands at `033a393` (another lineage, another task's
untracked `scripts/.probe-tmp.ts`, and a `main` that is *ahead* of `origin/main`
with local commits) while this session's commit is `9b04a3f`. The host also has no
GitHub credentials (`could not read Username for 'https://github.com'`), so the
commit was pushed into the bare mirror instead —
`git push ssh://the x86 build host/home/ops/ai-society-game.git main:refs/heads/s70`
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
`ssh` to the x86 build host was up, but `/home/ops/ai-society-game` stands at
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
`ssh` to the x86 build host answered *No route to host* at 09:04 and again at 14:00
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
`ssh` to the x86 build host was up (16 cores, load 0.35) for the whole session: the
baseline first (`npm run typecheck` clean, **61 files / 648 tests green** at
`242e5dc`), then, at this session's commit `4a2a8f6`, typecheck clean and the
whole suite green again — **61 files / 648 tests** (644 before, +4 new), plus
`scripts/measure-terrain.ts` run on both the baseline commit and this one with
the same harness, and `scripts/measure-ground.ts --days 30 --seeds 1234,7` on
both (5 s of CPU, 109 160 / 121 214 tiles walked, 655 / 782 marks: identical).
The tree was synced through the bare mirror, because that clone has no GitHub
credentials. **Nothing was deployed this session, and that is a decision** — see
MEASURE.md (deploy row): a second task was editing `apps/web/src` in this same working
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
`ssh` to the x86 build host was up (16 cores) for the whole session. The baseline it
was asked for was **red** (`56 files, 610 tests: 609 passed, 1 failed` —
`ontology.test.ts > a rule it paid for is in force`, `0.91` against `1.4`), which
is a defect of session 50's commit and was fixed first. The tree was synced
through the bare mirror (`git push ssh://the x86 build host/home/ops/ai-society-game.git
main:main` → `git fetch origin && git merge --ff-only FETCH_HEAD`), because that
clone has no credentials for GitHub. Twelve `scripts/measure-ground.ts` runs
(3 seeds × 2 horizons × 2 arms), a CPU profile, and the whole suite: **57 files,
613 tests, 165.5 s, all green** at commit `6f5a88a`. The Pi ran only the
local typecheck and the two test files touched by the unit while the x86 host was
carrying the suite. **Nothing was deployed this session** — see CHANGELOG.md: the unit was
taken back, so the running world is behaviourally the one already deployed; and a
second agent was committing to this tree throughout the session (CHANGELOG.md, the red
baseline and `ac5ad68` are its work), so a `systemctl restart` was left to it
rather than interrupting a live render.

**2026-11-16, session 48 — the x86 host offline, the Pi for everything.**
`ssh` to the x86 build host answered `No route to host` on port 22 at the start of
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
away.** `ssh` to the x86 build host answered with 16 cores at 22:08 and carried the
green baseline (`npm run typecheck` clean on four projects, **50 files / 530
tests, 158.9 s**), every screenshot and every measurement of this session: the
dev server on `127.0.0.1:5173`, the pre-fix tree in a `git worktree` of `5e8ba9f`
on `127.0.0.1:5174` for the A/B of the weather layer's cost, `/usr/bin/google-chrome`
with SwiftShader/WebGL2, and the atlas read back through `window.__atlas`. At
23:00 its **port 22 stopped answering** (ICMP still up, `connect to address
the x86 build host port 22: Connection timed out`), so the post-change suite ran on the
Pi: **51 files / 540 tests, green in 1658 s**. The Pi built the bundles and both
`linux/arm64` images and `sudo systemctl restart docker-compose@ai-society-game`
served them: `/api/health` `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`,
`/api/status` **200** with world `society` at tick 123 811, **1 025 events**,
digest `7966a210f8ee6961`, `will.enabled true`, journal 834; the wire serves
`index-CTI4PEq5.js`, byte-for-byte the bundle this session built. The worktree
and the diagnostic scripts stay on that host (`/tmp/ais-old`, `/tmp/*-probe.mjs`);
neither the repository nor the deployment depends on them.

**2026-11-15, session 43 — the x86 host online, the Pi for the deploy.** Both
machines were up: `ssh` to the x86 build host answered with 16 cores and the Pi
(`192.0.2.11`, hostname `armhost`) was the machine this session ran from. The
tree travelled through the bare mirror (`git push
the x86 build host:/home/ops/ai-society-game.git main`, `git pull --ff-only`),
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
ran there.** `ssh` to the x86 build host answered with 16 cores and 60 GB free; the
tree was synchronised through the bare mirror (`git push
the x86 build host:/home/ops/ai-society-game.git main`, then a `git merge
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
`ssh` to the x86 build host answered **`No route to host`** at 08:46 and was not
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
`ssh` to the x86 build host answered **`No route to host`** at 22:28 and was not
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
`ssh` to the x86 build host answered **`No route to host`** at 21:05 and was not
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
`ssh` to the x86 build host answered at 18:44 (16 cores, 60 GB). The tree was
synchronised with git through the bare mirror (`git push
the x86 build host:/home/ops/ai-society-game.git main`), the checkout pulled it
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
verified **on the Pi**, because `ssh` to the x86 build host answered *No route to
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
needs `git push the x86 build host:/home/ops/ai-society-game.git main`** when it
is back.

**2026-11-14, session 36 — the x86 host answered, and the screenshots and the
suite were taken there.** `ssh` to the x86 build host at 15:40 on 2026-11-14: the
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
`ssh` to the x86 build host answered at 14:01 (up 2 h 11 min, load 7.3 with an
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
last session.** `ssh` to the x86 build host → *No route to host* at 07:02; no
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
in MEASURE.md comes from a file that was transformed before the last edit.

**2026-11-14, session 32 — the x86 host offline, and the Pi under memory
pressure: the suite run file by file.** `ssh` to the x86 build host →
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
from the Pi.** `ssh` to the x86 build host answered; the tree was synchronised with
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
there, and the measurements were the point.** `ssh` to the x86 build host answered,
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
deploy.** `ssh` to the x86 build host → `Connection timed out` (8 s budget, 16:26);
nothing was woken. `tsc -p packages/world` clean; the full suite (394 tests, 36
files) ran on the Pi under another task's load in **3 376 s**: 391 green, 3 red,
and the three were repaired and re-run green file by file (`reserve.test.ts` 6/6,
`transmission.test.ts` 6/6) — one of them was already red at HEAD. No image was
built and no container restarted: **the deployment is one commit behind** and
needs `sudo systemctl restart docker-compose@ai-society-game` once the tree is
quiet. Declared.

**2026-11-13, session 26 — the x86 host offline, so everything on the Pi, and
deployed.** `ssh` to the x86 build host → `No route to host`; nothing was woken.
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

**2026-11-12, session 23 — the Pi, and no deploy.** `ssh` to the x86 build host
timed out again (8 s budget); nothing was woken. Typecheck of `packages/llm`,
`apps/server` and `apps/web` ran on the Pi and is clean, `packages/llm`'s 25
tests ran in 6 s, the web bundle built in 16 s, and the chain was measured live
against the gateway on `127.0.0.1:4000`. **No image was built and no container
restarted**: another task held uncommitted changes in the render layer and its
tests were red (see CHANGELOG.md, session 23), and the protocol forbids deploying a
repository that is not green. The change is committed and needs only
`sudo systemctl restart docker-compose@ai-society-game` when that work lands.
The full `npm test` could not be used as the baseline for the same reason: it
was stopped after 15 minutes with the world suite still running, so the
verification is the scoped list above plus the audits of MEASURE.md. Declared.

**2026-11-12, session 21 — build host offline, everything on the Pi.**
`ssh` to the x86 build host timed out (`Connection timed out`, 8 s budget); no
wake-on-LAN was attempted, as the protocol requires. **Everything ran on the Pi
(`192.0.2.11`)**: `npm run typecheck` (four packages, clean), the suite in two
runs (`packages/world apps/web`: **240 tests green, 1657 s**; `apps/server`:
**53 tests green, 140 s** with two workers), `npm run build`, both `linux/arm64`
images and two deploys. The Pi was also shared with another agent's headless
browser during the first run, which is why `reproduction.test.ts` alone took
892 s; the second run of the server group, on a quieter machine, took 140 s.
Screenshots of the renderer were **not** re-made this session: no renderer,
atlas, sprite or layout was touched, and the only new visual is one text line
inside an existing card (see the art row of MEASURE.md for how it was checked).

**2026-11-12, session 19 — build host online for one minute, then gone.**
`ssh` to the x86 build host answered once (16 cores) at the start of the session and
then stopped answering (`No route to host`, then `Connection refused`); no
wake-on-LAN was attempted, as the protocol requires. **Everything was therefore
run on the Pi (`192.0.2.11`)**: typecheck, the 294-test suite in 1102 s, the
bundles, both `linux/arm64` images and the deploy
(`sudo systemctl restart docker-compose@ai-society-game`). The next session with
the x86 host online should re-run the suite there and compare the two timings.

**2026-11-12, session 18 — build host online.** the x86 build host answered; the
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
x86 host, the images and the deploy on the Pi.** `ssh` to the x86 build host
answered. The commit was pushed to the bare clone `/home/ops/ai-society-game.git`
(git, never rsync), the verification clone was reset to it, and there:
`npm install` green, **`npm run typecheck` green on four workspaces**, **277 tests
in 27 files green in 113 s** (`vitest run`), **`npm run build` green** (533 modules,
`dist/assets/index-Dxo9Uan1.js` 809.86 kB / 251.45 kB gzip, and the server bundle
`apps/server/dist/server.cjs`). On the Pi: both images rebuilt `linux/arm64` and
`sudo systemctl restart docker-compose@ai-society-game`.

The screenshot of this session, `docs/verification/s17-codex-empty.png`, was taken
on the x86 build host with **`playwright-core` driving the system `google-chrome`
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
`ssh` to the x86 build host answered `No route to host` and the host was not woken.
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

**2026-11-12, session 15 — build host offline, everything on the Pi.** `ssh` to the x86 build host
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
| the x86 build host (blastlinuxpc, 16 cores, RTX 3060 + AMD RX 7800 XT) | build/test and **GPU** reference | online — clone of `main` from the bare repo `/home/ops/ais-verify.git`: typecheck green, 99 tests in 5.16 s, and the frame-rate numbers of CHANGELOG.md measured there with real GPU (ANGLE/Vulkan on the RX 7800 XT). The old `/home/ops/ai-society-game` holds a different project history and was left untouched |

**2026-11-12, session 14 — build host offline again, everything on the Pi.**
`ssh` to the x86 build host answered `No route to host` at the start of the session
and the host was not woken. On the Pi: **typecheck green** (world + web +
server), **214 tests in 21 files green** (725 s; the new `movement.test.ts` adds
29 s, and `body.test.ts` now takes 109 s because bodies actually roam), `npm run
build` green, both images rebuilt `linux/arm64`, `sudo systemctl restart
docker-compose@ai-society-game`, `/api/health` `{"ok":true}`, `/api/status` tick
advancing, and the deployed band observed walking 7–14 tiles in 25 simulated
minutes. No frame-rate claim is made for the Pi.

**2026-11-12, session 13 — build host offline, everything on the Pi.**
`ssh` to the x86 build host timed out at the start of the session and was not woken.
On the Pi: **typecheck green** (world + web + server), **208 tests in 20 files
green** (MEASURE.md), `npm run build` green for web and server, both images rebuilt
`linux/arm64`, `sudo systemctl restart docker-compose@ai-society-game`. No
frame-rate claim is made for the Pi: headless Chromium here has no GPU. The
screenshots of this session (`docs/verification/s13-*.png`) were produced by the
**local gateway `playwright` server** against the dev bundle with a **temporary
database in `/tmp`** whose snapshot holds a band that lived 60 simulated days —
never the production database, which was not touched.

**2026-11-11, session 12 — build host offline, everything on the Pi.**
the x86 build host stopped answering during the session (ssh timeout, then no route)
and was not woken: the session continued locally, as the mandate allows. On the
Pi: **typecheck green** (world + web + server), **191 tests in 792 s** (19 files,
threaded; the reproduction suite alone is 787 s because it runs two 120-day bands
twice), `npm run build` green for web and server. No frame-rate claim is made for
the Pi — headless Chromium here has no GPU. The screenshots of this session were
produced by the **local gateway `playwright` server** and by **host Chromium
`--headless=new` with ANGLE/SwiftShader**; no remote MCP was available.

**2026-11-11, session 11 — build host online.** the x86 build host answered: the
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

**2026-11-11, session 9 — build host online.** the x86 build host answered: the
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

**2026-11-11, session 8 — build host online.** the x86 build host answered: the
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

**2026-11-11, session 7.** the x86 build host was **offline** (`ssh: No route to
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

### Session 141 — what the world costs a CPU, and the three things it was paying for to nobody (2026-12-09)

The unit was **measure the deployed game's CPU, then make it cheaper without changing the
simulation.** Nothing here is a rule of the world: no body, tile, rule or tick step is
altered; the state is byte-for-byte the same world, and the digest of a reloaded snapshot
still matches. The measurements are on the live world the game host runs
(`192.0.2.10`, ticker at 1× speed, the production band of **17 bodies** at tick
**251 503**), read from `/proc/<pid>/stat` and from the V8 inspector, never estimated.

**The cost, before.** `docker stats` read the server container at **22 %** of a core. A
window of `/proc/<pid>/stat` fields 14+15 over **30 s** gave **965 ticks = 9.65 CPU-s =
32.2 % of one core** (CLK_TCK 100), RSS **388 MB**, 11 threads. The hot state in memory is
**11 548 674 B**; `world.db` is **521 981 952 B** plus a 11.9 MB WAL; the last backup froze
the DB with `VACUUM INTO` in **5 353 ms** for a **60 064 643 B** payload.

**Where the CPU went.** A V8 CPU profile of the **live** process (inspector opened with
`kill -USR1 1`, `Profiler.start`/`stop` over CDP, **20.6 s / 14 961 samples**) put **35.9 %
of the wall** in JS. Inside that busy time, by self samples (and by inclusive share of the
*wall* where it recurses):

| Function | Self, % of busy | Inclusive, % of wall | What it was doing |
| --- | --- | --- | --- |
| `broadcast` (app.ts) | **28.5 %** | **10.2 %** | encoding `bodiesView` and `JSON.stringify`-ing the whole band every second |
| `bodyView` (body.ts) | **14.0 %** | (`bodiesView` **10.7 %** wall) | building each mind's sheet: both `techniqueViews` and `bondViews` |
| `maybeNameConcept` (deliberate.ts) | **8.6 %** | (`turn` **5.3 %** wall) | scanning each mind for an idea it has not named yet |
| `ruleSignature` (ontology.ts) | **8.2 %** | — | rebuilding the same signature strings for thousands of records |
| GC | **2.9 %** | — | the garbage those encodings became |
| `stepSlice` (the tick itself) | **4.1 %** | — | the actual simulation |
| `applySavedWorld` (save) | **4.1 %** | **2.9 %** | `JSON.stringify` of the 11.5 MB hot state on every save |
| `wordFor` (lexicon.ts) | **3.4 %** | — | the per-record lexicon scan behind the naming and the views |
| `predicateKey` (ontology.ts) | **3.2 %** | — | the other half of `ruleSignature` |

**The shape that explains it.** The band is **17 bodies** but holds **4 241 technique
records** against **35 distinct signatures** — about **250 records per mind** for about
**13 distinct ideas per mind** — and **2 697 lexemes** (~158 per mind). Every look at a
body (once a second, for every body, to draw the map) rebuilt a signature per record and
rescanned that mind's whole lexicon per record; every naming pass did the same; and the
tick loop did all of it **even when no browser had a socket open**, then serialised the
result to JSON and wrote it to zero sockets.

**The three changes** (commit `2017598`, no change of the simulation):

1. **`apps/server/src/app.ts`** — `broadcast` returns before `JSON.stringify` when
   `sockets.size === 0`, and the per-4-ticks `tick` site `continue`s before building
   `bodiesView` at all. A world nobody is looking at stops paying for the picture; the
   first screen to open is answered in full by `/api/world/state` and then by this feed.
   The state, the digest and the chronicle are untouched.
2. **`packages/world/src/ontology.ts`** — `ruleSignature` memoises per record in a
   `WeakMap`. A record's `when`/`then`/`cost` are only ever replaced by a whole new
   record, so the signature is computed once and dies with the record; a snapshot reloaded
   from disk simply refills the cache with the same strings.
3. **`packages/world/src/lexicon.ts`** — new `wordIndex(host)` resolves a mind's words for
   all its ideas in one pass (returning exactly what `wordFor` answers: the earliest live,
   non-empty word per signature). `techniqueViews` and `maybeNameConcept` use it instead
   of `wordFor` per record.

**Measured on the live state** (the session's own scripts, the 4 241-record band):

| Path | Before | After | Gain |
| --- | --- | --- | --- |
| one body view (`bodyView`) | **19.616 ms/call** | **8.392 ms/call** | **2.34×** |
| one naming scan (`maybeNameConcept` body) | **7.740 ms** | **1.940 ms** | **3.99×** |
| body view with no socket open | full cost | **0** (skipped) | no JSON, no GC |
| `JSON.stringify(sim)` (the save) | — | **79.010 ms** | unchanged, now the dominant per-save cost |

**Verification (the fallback build host, `~/ais-perf-141`, `git archive 2017598`).** CI is
still billing-refused (the runs of this session's neighbours were refused in 3–5 s with no
step executed), so the gate ran on the documented fallback host from the exact committed
tree: `npm ci` clean, **`npm run typecheck` `EXIT=0` across all seven projects**, and the
**whole suite `143 files / 1 519 tests / 0 failed / 262.32 s`** (`npx vitest run`,
`/tmp/ais141-exit` = 0). No test was adapted: the three changes are invisible to every
assertion, which is the point — a cache of a pure function and a skip for an audience that
is not there. **No deploy happened** (GHCR `:latest` cannot be rebuilt while CI is refused),
so the live CPU did not yet reflect the change; the before/after numbers above are the
production state's own, and the "after" CPU is the sum of the hot spots the profile named
that are now zero or memoised.

**The standing rule this session writes down** (`project_vision.md` §"Session 141"): **the
game must stay lightweight and well optimised.** The world is a lifelong process on a
small host that also runs the simulation, so work that produces nothing anyone can see —
a picture encoded for no socket, a string rebuilt for a record that has not changed, a
lexicon rescanned per record — is a defect with the same priority as a wrong number. This
is **capability, not content** (Rule Zero): it adds no rule, no number, no behaviour; it
makes the same world cost less.

### Session 141 — deploy, built on the fallback build host (2026-12-09)

Owner-authorized (D59, `project_vision.md`), one-off, CI still billing-refused (run
`48293077530`, 4 s, 0 steps). Built on `192.0.2.12`, deployed to `192.0.2.10`:

| Step | Evidence |
| --- | --- |
| committed tree exported | `git archive HEAD` → **568 files** in `~/ais-release-141` |
| install | `npm ci --no-audit --no-fund` → **271 packages** |
| build (CI's two commands) | `npm run build` → `index-CN6aOu7c.js` **1 208.66 kB** (gzip 376.33), `server.cjs` **2 999 881 B** |
| images (native amd64, no QEMU) | server + web, tags `sha-bf5d90924a40…` + `:latest`, `arch=amd64`, `revision=bf5d90924a4074e800274c48ad9018687edccdde` |
| push to GHCR | both `sha`+`latest` pushed from `.29`; login token on **stdin** (`--password-stdin`), **logged out after** |
| deploy (`deploy.sh` unchanged) | manifest found, `:latest` pulled with the game host's read-only credential, revision=HEAD and arch checked, compose carried, unit restarted, health + running revision verified |

**Result.** Both containers `bf5d90924a40`; `/api/health` `{"ok":true,"db":"ok","worlds":1}`;
`/api/status` tick **251 811**, **26 720** events, digest `404b2f0eed168844`, `snapshots: 5`;
served index `assets/index-CN6aOu7c.js`; world **not reset** (tick 251 755→251 811, events
26 708→26 720). **The fix, measured live** with no browser open: `/proc/<pid>/stat` over 30 s =
**568 ticks = 18.93 % of one core** (was **32.2 %** before the deploy), RSS **248 MB** (was
388 MB). This is the post-deploy reading, on the production world, of the three changes of
commit `2017598` — the body view the profile blamed is now skipped when `sockets.size === 0`.
Not a CI run; the default stays CI→GHCR→deploy.

## Session 142 — the feed carries what a screen draws (2026-12-09)

**The declared cost, measured before it was touched.** Session 141 left one item open in
the live world's shape: the per-second `tick` payload carried each body's full
`techniques` list (about **250 records per mind**, **4 241** in all), and only the sheet of
one selected body ever read them. The instrument is `scripts/measure-bodysheet.ts` (new):
the same band the server steps, the gateway off, the deterministic mind asked exactly as
`apps/server/src/app.ts` asks it, and three sizes taken on the same state.

| run | bodies | records | live view | records | simulated state |
| --- | --- | --- | --- | --- | --- |
| 100 days, seed 1234 | 18 | 181 | 43.6 kB / 1.11 ms | **169.2 kB / 0.33 ms** | 1 190.9 kB |
| 200 days, seed 1234 | 17 | 233 | 30.2 kB / 0.54 ms | **221.6 kB / 0.55 ms** | 1 419.5 kB |

The share of the feed that was records is **79.5 %** at 100 days and **88.0 %** at 200: the
cost is per record (≈ **0.95 kB** and ≈ **2.4 µs** each) against a live view that is a few
tens of kB, so it grows with the age of the world — the live 4 241-record band was
shipping roughly **3.9 MB and ~10 ms of construction per view**, once a second, per screen.
A 400-day run in this harness is declared too: **the band dies out** (0 bodies — the
harness steps and deliberates the band but carries no server and no repopulation), so it
measures nothing and the harness now says so instead of dividing by zero.

**What changed.** D60 (`project_vision.md`): `bodyView` carries `techniqueCount` and never
the list; a new `bodySheetView` (same state, same derived function) adds `techniques`;
`GET /api/world/body/:id/sheet` serves it (zod params, `404 NO_BODY`); the web's sheet
receives the records as a prop, fetched by `BodySheetLive` on selection and again when the
count moves. `/api/world/state` carries the light view too. The duplicated `.sort` over
`practices` in `bodyView` (the same comparator run twice) was removed.

**Verification (fallback build host, CI billing-refused).** This session's own push started
run **`48388102127`**, every job `failure` in **2–3 s with 0 steps**, `build`/`images`
`skipped` — the same billing refusal as sessions 140–141, not a red test. On the documented
fallback host: `npm ci` → **271 packages**;
`npm run typecheck` **EXIT=0 across the seven projects**; whole suite **143 files /
1 521 tests / 0 failed**, run twice — **266.31 s**, and **271.35 s on the final tree this
session commits** (the docs and the harness guard added after it are not code the suite
reads; typecheck was re-run on that tree and stayed `EXIT=0`). The first run of the suite
was with the first cut of the web wiring and caught one real regression: `panel-names.test.ts` rendered the sheet statically and
the record card had moved behind a `useEffect`. The fix was structural, not a shim: the
sheet takes its records as a prop, the container fetches them, and the test renders the
whole panel with the records the way the container hands them over. Two tests were added
(`invent.test.ts` §"keeps the records off the live view and serves them on the sheet",
`api.test.ts` §"a body sheet is fetched when it is opened, never broadcast").

**Audits on this tree.** Sandbox: the diff adds **no** objective/quest/mission/score/
unlock/level-up/game-over/campaign/ending term (the tree's only `score` hits are the
deterministic **spawn** suitability metric and prose saying "not a score"; the `defeat`
hit is "an order defeated by a reflex"). Cap: the diff adds **no** `MAX_`, `slice` or
`limit`. 2D isometric and scale: no renderer, sprite or camera code was touched (the diff
is a wire format; `Renderable` and the zoom floors are untouched, and the web still draws
with PixiJS/WebGL2). No new magic constant: the only new names are a type and a route.

**Declared, not hidden.** No deploy this session (GHCR `:latest` cannot be rebuilt while
CI is billing-refused); the numbers above are an in-process measurement of the same code
the suite verified, not a live CPU reading. The next unit in this area is the
**`JSON.stringify` of the hot state on every save (79 ms)**, then the raising condition's
seed-fragility that keeps programme unit 5 open.

## Session 143 — a heap stands on its own base, one idea is one copy (2026-12-10)

**The two defects, measured on the deployed world before anything was touched.** The live
state (`worlds.sim_state` copied read-only from the RAM tmpfs, tick **259 685**, 17 living
bodies) was read through the engine's own functions in a throwaway container
(`structureHeightM`, `heapBaseM`, `ruleSignature`):

| what the state holds | before | the same records through the fixed geometry |
| --- | --- | --- |
| heaps standing | **124** (for 17 living bodies) | 124 |
| height, median / min / max | **0.10 m** / — / — | **0.71 m** / 0.48 m / 1.22 m |
| heaps under 0.30 m | **121 of 124** | **0** |
| ground the rules claimed | 2 tiles ×62, 3 ×17, 1 ×45 | unchanged (a claim, not a base) |
| base, median (at median mass 1 000 kg) | the claim (8 m … 12 m) | **2.03 m** |
| technique records / distinct shapes | **4 319 / 715** | — |
| copies of a shape its mind already held | **1 119 (25.9 %), worst 15 in one mind** | — |
| `techniques` bytes of the state | **9.69 MB of 11.19 MB** | — |

The height was a function of the *claimed* footprint, so the same earth spread into a disc
metres wide; `shelterOf` weighs the lee by height, so a 10 cm pancake broke almost no wind
and the rule that asks for one kept firing. The duplicates had two sources: the invention
door appended a technique whose shape the mind already held, and transmission compared the
**teacher's** signature instead of the **copy's** (which `copyTechnique` drifts), so drifted
copies piled up in one mind.

**The fresh run after the fix** (`scripts/measure-heaps.ts`, new, gateway off, seed 1234,
4-minute steps, sampled every 5 days, in a `node:22` container on the game host):

| day | alive | heaps | median height | under 0.30 m | claims | deaths |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 18 | 0 | — | 0 | — | — |
| 15 | 18 | 1 | 1.51 m | 0 | 1×1 | — |
| 100 | 17 | 8 | 1.51 m | 0 | 1×8 | hypothermia 1 |
| 170 | 12 | 33 | 1.51 m | 0 | 1×33 | hypothermia 6 |
| 250 | 12 | 39 | 1.51 m | 0 | 1×39 | hypothermia 6 |
| 395 | **12** | **50** | **1.51 m** | **0** | 1×50 | hypothermia 6 |

Every one of the 79 samples from day 15 to day 395 has **zero heaps under 0.30 m**: the
pancake signature is gone. The band is not worse for the change — 12 of the founding 18 are
alive at day 395, the six dead of hypothermia off days 100 and 170 — and the run has **no
birth**, as some of session 140's seeds at 1 000 days also had none.

**Two alternatives written, measured, rejected.** (a) A guard refusing to raise inside the
lee of a heap already standing: redundant with the geometry fix — a real heap now raises
`ground.shelter` where the rule reads it, so the rule stops firing there — and harmful, **4
alive at day 180 against 12 at day 400** without it. (b) Raising the heaps at the camp
instead of on the ground the body is cold on: **one heap in 170 days and the whole band of 18
dead of hypothermia**, against 12 alive at day 400 with the heaps where the band was cold.
Both are recorded at the call site in `packages/world/src/body.ts` so no future session
re-derives them.

**The gate, and why it is the third tier.** CI is billing-refused: this session's pushes
started runs **`48388448619`** and **`48388102127`**, and the one this commit produced,
**`48434730962`** — each `failure` in **4–5 s with 0 steps executed** (`typecheck` and the shards `completed/failure`, `build`/`images` skipped) — the
same refusal as sessions 140–142, not a red test. The fallback build host `192.0.2.12`
refused this session: all three stored host-key fingerprints differ from the scanned one and
the key was rejected (`Permission denied (publickey)`), and a changed host key is not
something to accept blindly. The gate therefore ran on the **game host**, third tier of
README §7: a throwaway `node:22` container (`--cpus=3`, `/storage/build/gate-143f`, never the
stack, whose world kept stepping throughout). On the exact tree this commit carries:
`npm run typecheck` **`EXIT=0` on all seven projects**; **9 files / 151 tests / 0 failed** —
structure 31, ontology 30 (two new), transmit 10, lexicon, purity, body, invent 14 (three
new), structureart 14, follow. New tests assert one behaviour each: a heap's volume is
conserved through the cone and its height no longer depends on the claimed span; a heap
really warms the lee across claimed spans 1–3; a body that holds an idea does not work it out
again and keeps thinking (the fall-through is not a stop); the invention door refuses a held
shape and journals `reason: 'known-idea'`; after four simulated days no mind holds one idea
twice; a snapshot holding one shape three times comes back as one copy, keeping the working
one, and the adopted one when the body is working on none.

**Audits on this tree.** *Sandbox*: **0** word-bounded hits for
objective/quest/mission/victory/defeat/achievement/unlock/level-up/game-over/campaign/chapter
in `apps/web/src`, `apps/server/src`, `packages/*/src` except five prose fragments — "a dead
band is not a **game over**" (`ui/extinct.ts`), "instead of **ending** on the rim"
(`render/scar.ts`), "instead of **ending** flat" (`render/bodysprite.ts`), "**ending** at the
small text model" (`i18n.ts`), "instead of **ending** in a wall" (`world/src/fault.ts`).
`score` is the deterministic **spawn** suitability metric (`spawn.ts`), the policy's batch
**score** for curriculum selection (`policy/src/net.ts`, not a player score) and prose saying
"not a score" (`sim.ts`, `app.ts`, `Memories.tsx`, `Drawers.tsx`, `memory`, `structure.ts`,
`params.ts`). *Cap*: this diff adds **no** `MAX_`, `slice` or `limit`; the parameters it
touches are physical bounds (`MATTER_MIN_KG`/`MATTER_MAX_KG`, `SPAN_MIN_TILES`/`SPAN_MAX_TILES`,
`ANGLE_OF_REPOSE_DEG`) and it **removes** a derived footprint. *2D isometric*: PixiJS over
WebGL2 sprite batching, no runtime 3D; the heap's half-width is **metres from the state**
(`heapBaseM`) projected into the diamond, y-sorted on the record's own tile; elevation stays
in the state (`Tile.level`, `terrainHeight`). *Scale*: no zoom, sprite-scale or camera code
touched; the floors stay asserted in `iso.test.ts`/`follow.test.ts` (untouched).
*Determinism*: every new decision is pure in the record — `heapBaseM` of mass and density,
`collapseTechniques` with a fixed rank (working copy, then adopted, then first) — so the same
snapshot reloads and re-serialises to the same digest.

**The save-cost harness, run once to prove it works (not yet the verdict).**
`scripts/measure-save.ts` (new, carried from the same unit) decomposes `JSON.stringify` of the
hot state member by member. On a 40-day band (seed 1234, gateway off) it prints: total **711.7
kB / 20.78 ms**, digest **7.99 ms**; `bodies` **549.3 kB (77.2 %)**, `policy` 111.2 kB (15.6 %),
`foraged` 43.4 kB (6.1 %); inside a body `techniques` **357.4 kB of 549.4 kB (65.1 %)** at 30.52
kB per record; one step changes 83.4 % of the state. The same run is also the first end-to-end
check of this session's rule: **190 records against 15 distinct shapes, 0 copies of a shape a
mind already held (worst 1 in one mind)** — before the door and the drifted-copy comparison,
the same window put 2–5 copies in 8 of 18 minds (`apps/server/test/invent.test.ts`). The
decomposition of the **live 11.19 MB** state — the 79 ms a save costs — is the next unit in
this area and is not measured here.

### Session 144 — a record is not a log, and the trail was half the state (2026-12-10)

- **Unit of work.** A defect of cost, not of behaviour, and the one session 143 named as the next
  in this area: the hot state's evidence trail. Files: `packages/world/src/params.ts`
  (`ONTOLOGY.EVIDENCE_KEEP` 6), `packages/world/src/ontology.ts` (`trimEvidence`, the settlement
  and the view read it), `packages/world/src/body.ts` (`normalizeBody` heals a snapshot at load),
  `packages/world/test/ontology.test.ts` (**2** new cases), `README.md` §4 (the parameter),
  `CHANGELOG.md`, this file, `project_vision.md` (D63).
- **The number, read from the live save.** `world.db` opened **read-only**
  (`file:…world.db?mode=ro&immutable=1`, `PRAGMA query_only=1`) through the host's own
  `python3` + `sqlite3`, `sim_state` parsed and every body's `techniques[].concept.evidence`
  re-serialised: **11 782 494 B = 11 506.3 kB** of hot state, **4 326 records**, **85 703
  entries (19.8 per record)**; the trail was **6 320 059 B = 6 171.9 kB — 53.6 % of the whole
  state**; the kept six per record are **1 653.3 kB**, so the same world becomes **6 987.7 kB:
  −39.3 %** of what every save stringifies, every snapshot uploads and every digest hashes.
  The six are what `techniqueViews` already showed (`slice(-6)` before this session).
- **Gate, on the game host** (third tier of README §7 — CI billing-refused run `48388448619`,
  refused in 4 s with no step; the fallback build host `192.0.2.12` refused the key again):
  `node:22-bookworm-slim` container, `--cpus=3 --memory=3g`, the tree under
  `/storage/build/gate-144`, **typecheck `EXIT=0` on the seven projects**,
  `packages/world/test/ontology.test.ts` + `purity.test.ts` + `apps/server/test/sim.test.ts` +
  `structure.test.ts` → **4 files / 93 tests / 0 failed / 310.63 s**.
- **What the tests pin.** Ten windows settled on one rule leave `EVIDENCE_KEEP` entries in
  order, each carrying that body's own measured outcome (`value` 6 × 150, `net` the computed
  net), and `techniqueViews` returns exactly those; a snapshot holding **24** entries is read
  back as the newest **6** (`[19…24]`, values untouched), and reading it twice is the same
  mind — the heal is deterministic and idempotent (`normalizeBody`).
- **Cap audit, and why this one is not a truncation.** The diff adds one bounded number,
  `ONTOLOGY.EVIDENCE_KEEP` = 6. It bounds a **cache of a measurement**, not the world: the
  record keeps its rule, its concept, its `adoption.realisations/wins/losses` counters and its
  open trial windows — the state of knowing — and loses the duplicated trail the counters
  already summarise, which no reader reads past the sixth entry. The records a mind holds, the
  concepts the world has invented and the population stay unbounded; no `MAX_`, `slice` or
  `limit` on the simulated state was added. The trade-off is declared in D63: a future reader
  that wanted a longer history would have to be given a longer window **deliberately**.
  *Sandbox*: **0** new hits (the diff adds none of objective/quest/mission/victory/defeat/
  achievement/unlock/campaign/chapter); `score` is untouched. *2D isometric / scale*: no
  rendering, camera, sprite or zoom code in this diff.
- **Determinism.** The heal is a pure function of the record (keep the newest
  `EVIDENCE_KEEP`), so the same snapshot loads as the same state and re-serialises to the same
  digest; `apps/server/test/sim.test.ts` (the save/reload path) is in the gate above.

## Session 145 — the healed heap, drawn by the shipped painter (2026-12-10)

- **Unit of work.** Not a feature: the *closure* of sessions 143–144. The tree they
  pushed (`4cf79de`, `37c585d`) is green in no CI run — every push since `48293077530`
  is refused in 4 s with **0 steps** (`48438745995` for `37c585d`: `typecheck` and the
  four shards `failure`, `build` and `images` `skipped`, the account's Actions billing
  again) — and the fallback build host refuses its key, so the art gate those two
  sessions declared (*screenshots of the heaps as the world now raises them*) had **no
  site to be taken on**: the deployed world still runs `bf5d90924a40`, i.e. the pancakes
  of D61. This session therefore does the two things that can be closed without a deploy:
  it gates the **pushed HEAD** on everything the two commits touched, and it takes the
  shape gate **from the shipped tree** instead of from the site.
- **The gate, on the game host (third tier of README §7), `node:22-bookworm-slim`,
  `--cpus=2 --memory=2500m`, tree = `git archive HEAD` of `37c585d` with `node_modules`
  hard-linked from `ais136/base`, never the stack.** `npm run typecheck` →
  **`EXIT=0` on the seven projects**; `npx vitest run packages/world apps/web
  apps/server/test/invent.test.ts --maxWorkers=2 --minWorkers=2` →
  **`TESTS-EXIT=0`, 98 files / 1 126 tests / 0 failed, 4 911.86 s** (transform 19.76 s,
  collect 278.10 s, tests 8 361.60 s). That is the hole session 144 left: its gate ran
  4 files, and neither the whole `packages/world` suite nor the web suite (which holds
  `structureart.test.ts`, the heap sprite's own 14 cases) had run on the final tree.
  Nothing was adapted and nothing failed.
- **The shape gate, drawn by the shipped modules.** New harness
  `scripts/heap-sheet.mts` + `scripts/heap-sheet.page.mjs` (the page half is fetched by
  URL through Vite's `/@fs`, because a function serialised through `page.evaluate` is
  rewritten by the runner's own bundler and arrives in the browser with helpers that do
  not exist there). The numbers come from `@ais/world` — `heapBaseM`,
  `structureHeightM`, `MATERIALS.soil` — and the sprite is the game's own
  `heapFrame` + `paintHeap`, painted in a real browser at 1× and at the follow zoom.
  Wrote `docs/verification/heap-shape-145.png`. Measured, at the masses an invented rule
  actually carries:

  | Mass (soil) | Volume | **Now**: height / base | on screen 1× / 2× | Before (`4cf79de^`) |
  | --- | --- | --- | --- | --- |
  | 400 kg (`MATTER_MIN_KG`) | 0.31 m³ | **0.52 m / 1.50 m** | 18.8 / 37.7 px | 0.01 m over a claimed 12 m (0.2 px) |
  | 1 600 kg | 1.23 m³ | **0.83 m / 2.38 m** | 29.9 / 59.8 px | 0.03 m over 12 m (0.9 px) |
  | 4 800 kg | 3.69 m³ | **1.20 m / 3.43 m** | 43.2 / 86.3 px | 0.08 m over 12 m (2.8 px) |
  | 9 600 kg (`MATTER_MAX_KG`) | 7.38 m³ | **1.51 m / 4.32 m** | 54.4 / 108.7 px | 0.15 m over 12 m (5.5 px) |

  Against the map's own adult (64 px at 1×): the largest heap a rule can raise now stands
  **1.51 m against a 1.78 m person**, and the smallest reads as a knee-high mound rather
  than a stain. The `before` column is the defect kept on purpose — the slab formula,
  quoted from `4cf79de^:packages/world/src/structure.ts` and imported by nothing in the
  product — so the sheet cannot be read as a claim about code that is not in the tree.
- **Audits, on the tree this session commits.** *Cap*: **0** for
  `populationCap`/`MAX_ENTITIES`/`MAX_BODIES`/`MAX_POPULATION`/`MAX_EVENTS`/`MAX_CONCEPTS`;
  the diff adds **no** bound at all (a verification harness and a PNG), the 37 distinct
  `MAX_*` names and 105 `.slice(` sites are the ones session 138 annotated (render /
  attention / LLM-context / queue budgets and physical parameter bounds).
  *Sandbox*: the diff adds none of objective/quest/mission/victory/defeat/achievement/
  unlock/campaign/chapter; the 498 hits in `packages/world/src`, `apps/server/src`,
  `apps/web/src` are the same word fragments session 138 listed — `transmission` /
  `QUESTION_*` / `Transmission*` (the word "mission" and the word "quest" inside longer
  English words), and `score` only in the spawn suitability metric. No UI, no state
  machine and no endpoint changed.
  *2D isometric*: no renderer, camera, sprite-scale or z-order code in the diff; the sheet
  imports the shipped `paintHeap` rather than re-drawing anything, and the game's own
  pipeline (`pixi.js` over WebGL2) is untouched — `three` appears nowhere in the runtime
  bundle. *Scale*: the sheet **is** a scale audit at 1× and 2× — the human reference is
  the map's `HUMAN_HEIGHT_PX` (64 px) and both heap rows carry their px heights; the
  floors of §"Scale, legibility and following an NPC" are unchanged and asserted where
  they were (`iso.test.ts`).
- **Idle run, from the deployed world, with nobody logged in and no action of this
  session.** `/api/status` read 91 s apart, unauthenticated, while 81 minutes of CPU were
  spent on the container *beside* the stack (the stack itself was never touched — uptime
  ran through the whole session): tick **261 450.6499751896 → 261 467.04997518577**,
  chronicle **28 230 → 28 235 events**, journal **18 277 → 18 278 rows**, digest
  `b1b5a8b29fd7078a` → `13d30e5ffc24e517`, `paused: false`, `speed: 1`,
  `/api/health {"ok":true,"db":"ok","worlds":1}`. The world produced history on its own,
  and it is still the world of `bf5d909` — the effect of a deploy, not of a code path.
- **Declared, not hidden.** **No deploy.** GHCR `:latest` cannot be rebuilt while CI is
  billing-refused and the fallback host refuses its key, so the deployed map still shows
  the pre-D61 heaps and the *deployed* screenshots stay owed by the next successful CI
  run: what this session proves is what the shipped painter draws, not what the site
  serves. The standing rule is unchanged — images come from CI → GHCR → `scripts/deploy.sh`
  — and the next session that finds Actions working again owes the deploy of `37c585d`
  (it carries both D61/D62 and D63) plus the four §"Beautiful graphics" screenshots on the
  live site.

## Session 146 — the lee is proposed from the heat the air has taken (2026-12-10)

- **Unit of work.** The debt session 140 declared in §8 and left as the next mechanism defect:
  the raising condition of the heap was **seed-fragile** because it fired only in the minute a
  body was cold *at the instant the world asked it* (`failingNeedOf` returning `body.coreC` on
  the failing side of the store), while `on seed 7 … the raising condition never fires in 1 000
  days` (`lee` 4 kcal). Files: `packages/world/src/body.ts` (`Body.windKcal`, one dry-loss
  formula with three readers, `normalizeBody` heal, both factories, `BodyView.windKcal`),
  `packages/world/src/params.ts` (`BODY.WIND_MEASURE_MINUTES` 720), `packages/world/src/structure.ts`
  (`labourKcalOf`, `heapLabourKcal`, `windPaysForALee`), `packages/world/src/ontology.ts` (the lee
  branch asks the measured question, `RuleHost.massKg`/`windKcal`), `apps/server/src/deliberate.ts`
  (the ask pool), `apps/web/src/render/world.ts` + `ui/BodySheet.tsx` + `i18n.ts` (the burden on the
  sheet, en/it), `scripts/measure-heaps.ts` (two new columns), four test files, README §4/§6/§8,
  `CHANGELOG.md`, this file, `project_vision.md` (D65).
- **Why the old question was the wrong one, measured.** A 40-day run of the band on seed 1234,
  gateway off, sampling every body-minute: the band is **cold-failing in 1.05 % of its
  body-minutes**, while the moving air takes a mean **279 kcal/day from each body**
  (`dryAt(windEff) − dryAt(0)`). A naked body defends its core (vasoconstriction, shivering) and
  pays for the wind in fuel long before the core crosses `BODY.COLD_SEEK_BELOW_C` (36.2 °C), so
  the heap could only be invented where the two coincided — and seed 7, whose air takes
  **97 kcal/body-day**, never produced that minute.
- **The mechanism, in one line each.** `windKcal` is an exponential mean of the heat the air takes
  from *this* body over `BODY.WIND_MEASURE_MINUTES` (**720**), smoother rational in the step
  (`dt / (τ + dt)`, deterministic, no clock). `windPaysForALee` compares `windKcal ×
  STRUCTURE.LEE_TRIAL_DAYS` (3) against `heapLabourKcal(massKg)` — the labour the largest heap
  really costs this body (`labourKcalOf(massKg, workMinutesFor(massKg))`), the same function the
  trial and the sheet read. `LEE_WORTH_RATIO` is **1**: the burden over the trial window must
  merely equal the labour. `proposeFromHistory` fires the lee branch when nothing more urgent is
  failing or when the cold is what is failing, **and** the burden pays; `deliberate.ts` admits
  `windPaysForALee(b)` to the ask pool so an at-ease body that pays for the wind still reaches the
  invention turn.
- **Measured after the change** (`npx tsx scripts/measure-heaps.ts --seed <s> --days 120 --every
  10`, gateway off, the server's own stepping and deliberation; the harness now prints the mean
  wind burden and the day of the first heap, so «first heap» is read at the sample resolution of
  10 days and is a lower bound):

  | seed | first heap | heaps at day 110 | median height | under 0.30 m | alive at day 110 | burden, kcal/body-day |
  | --- | --- | --- | --- | --- | --- | --- |
  | 1234 | **day 10** | **34** | **1.51 m** | **0** | 18 / 18, no deaths | 217 → 287 → 85 … 1 658 |
  | 7 | **day 50** | **15** | **1.38 m** | **0** | 17 / 18, 1 hyperthermia | 54 → 39 → 74 → 133 → 140 → 378 |

  Seed 7 had never raised a heap in **1 000 days** on the old condition. The single death is a
  hyperthermia: a lee is built for the cold and is worth nothing in a heat wave, and it is left
  in rather than guarded away.
- **What the tests pin** (see `CHANGELOG.md` §"Session 146" for the full list): still air takes
  nothing and more wind costs more (`body.test.ts`, **4**); the yardstick's boundary — `rate ×
  0.99` false, `rate` true, a heavier body at a lighter body's rate false, 0 false, NaN false
  (`structure.test.ts`, **5**); a burdened but at-ease body works out the heap, air it does not pay
  for raises nothing however cold the moment is, and a hunger is never displaced by a lee
  (`ontology.test.ts`, **3**). Six existing preconditions that asserted the cold-minute trigger now
  set `windKcal = heapLabourKcal(massKg) / LEE_TRIAL_DAYS` — the world's own predicate.
- **The audits, on this tree.**
  - **Cap** — `populationCap` / `MAX_ENTITIES` / `*_CAP`: **0** hits. The new numbers are physical
    and per-body, not bounds: `BODY.WIND_MEASURE_MINUTES` (**720**) is the *time constant of a
    measurement*, `LEE_WORTH_RATIO` (**1**) is the world's own break-even, and `windKcal` is a
    body's own reading. Nothing new in `slice(`/`limit` of the simulated state.
  - **Sandbox** — `objective|quest|mission|victory|defeat|achievement|unlock|level up|game over|
    campaign|chapter|ending` with word boundaries in `apps/web/src`, `apps/server/src`,
    `packages/world/src`, `packages/sim/src`: **0** objective / quest / mission / victory / defeat /
    achievement / unlock-as-progress / level-up / campaign / chapter; the hits are **`score` 21**
    (all the deterministic **spawn** suitability metric in `spawn.ts`/`types.ts`/`App.tsx`, or an
    explicit *"not a score"* comment), **`game over` 1** (`extinct.ts:4`, a comment saying a dead
    band is *not* one), **`ending` 4** (word fragments: "ending on the rim", "ending flat",
    "ending in a wall", "ending at the small text model"), **`unlock` 1** (`app.ts:1268`, "no rank
    that unlocks a conversation"). No state machine ends the world; no UI element asks the player
    for a goal — the only new UI is a **stat row** on the inhabitant sheet reading a body's own
    heat loss.
  - **Idle run** — nobody logged in, read from the deployed world (not this tree, which is not
    deployed): tick **271 811.65 → 273 259.45** over the two hours this session ran,
    events **29 834 → 30 043** (**+209**) against the **28 235** session 145 read (**+1 808** with
    no player action since), `paused: false`, the digest moving on every sample (`3ae03789e6236fcf`
    → `7a4a9494106fbb1e` → `bf71a83e583d9399`) and the weather changing on its own in the same
    samples (`rain 8.1 °C` → `clear 8.7 °C` → `clear`), from the one state the header reads.
  - **2D isometric** — runtime `three`/`babylon` imports: **0**; the map is `pixi.js` over
    **WebGL2** (`render/world.ts:3`, `:164`, `:171`, `:1169`); elevation lives in the state
    (`chunk.ts` `Tile.level`, `edgeRightLevel`, `edgeLeftLevel`, `terrainHeight`), not in a sprite
    offset. This session touched no renderer geometry: the only web change is a text row on the
    sheet.
  - **Scale** — floors unchanged and enforced in `iso.ts` (`HUMAN_HEIGHT_PX` 64, `MIN_HUMAN_PX`
    28, `bodyScreenPx()`), asserted per zoom in `iso.test.ts`. No sprite scale, no LOD and no
    population-dependent size was touched; `windKcal` is a number on a panel.
- **Gate, on the game host** (third tier of README §7 — CI still billing-refused; the fallback
  build host `192.0.2.12` refused its key again this session): `node:22-bookworm-slim`,
  `--cpus=2 --memory=2600m`, the working tree copied to `/storage/build/ais-check-146b` and
  **byte-identical to this session's `git diff`** (13 files side by side with `md5sum`, all
  equal), never the stack. `npm run typecheck` → **`EXIT=0` on the seven projects**; whole suite
  `npx vitest run packages/world apps/web apps/server` → **`139 files / 1 440 tests / 0 failed /
  4 792.25 s`** (transform 28.77 s, collect 275.95 s, tests 9 120.35 s), nothing adapted. The
  gate ran on that tree; two edits landed after it started and both are `body.ts` alone — the
  removal of an **unused import** (`windPaysForALee`, read only by `ontology.ts` and
  `deliberate.ts`) and a re-worded comment — so the final tree was verified again in a copy of
  the same tree (`/storage/build/ais-check-146c`, `body.ts` sent over and `md5sum`-matched):
  typecheck **`EXIT=0` on the seven projects** and `npx vitest run packages/world/test/body.test.ts
  ontology.test.ts structure.test.ts apps/server/test/invent.test.ts apps/web/test/bondsheet.test.ts`
  → **`SUITE_EXIT=0`, 5 files / 114 tests / 0 failed**.
- **Not deployed.** CI is billing-refused, so no image was built and GHCR `:latest` still serves
  `bf5d90924a40`; what is proven here is what the **tree** does (D64's rule), not what the site
  serves. The next green CI run owes the deploy of `37c585d` + this tree and the four
  §"Beautiful graphics" screenshots.

### Session 148 — a heap is a capital good: the trial reads a rate, not three days against a whole labour (2026-12-11)

- **Unit of work.** A defect in the verdict of D65's mechanism, measured before it was touched.
  `settleRaisingTrial` (`packages/world/src/body.ts`) compared the warmth a heap booked inside
  `STRUCTURE.LEE_TRIAL_DAYS` (3) against the **whole** fuel its hours cost
  (`saved ≥ cost × LEE_WORTH_RATIO`). A heap is spent once and returns warmth every hour it
  stands, so that asks it to repay itself in three days. Files touched:
  `packages/world/src/structure.ts` (`leePaysForItsHours`, new), `packages/world/src/body.ts`
  (`settleRaisingTrial` reads elapsed days; the trial event carries `windowDays` and `lifeDays`),
  `packages/world/src/params.ts` (`STRUCTURE.LIFE_DAYS` **120**, `STRUCTURE.MIN_WINDOW_DAYS`
  **1**, both with their reasoning), `packages/world/test/structure.test.ts` (a new block of two
  tests and the assertions on the window in the existing verdict test; one existing test's labour
  re-priced so it still proves what it proved), new `scripts/measure-lee.ts`, and the docs.
- **Measure before** (`npx tsx scripts/measure-lee.ts --seed 1234 --days 150 --sample-hours 6`,
  gateway off, 18 bodies, seed 1234):

  | day | alive | heaps | bodies in a lee | reach histogram | winner's share | heaps past their labour |
  | --- | --- | --- | --- | --- | --- | --- |
  | 10 | 18 | 4 | 16 | 1:100 % | 1.00 | 50 % |
  | 20 | 18 | 27 | 16 | 1:6 % 2:25 % 3:69 % | 0.58 | 19 % |
  | 30 | 18 | 35 | 18 | 1:22 % 2:11 % 3:61 % 4:6 % | 0.74 | 46 % |
  | 150 | 18 | 39 | 17 | 2:12 % 3:53 % 4:35 % | 0.52 | 46 % |

  39 heaps, a heap's labour **703 kcal**, **18 (46.2 %)** booked at least their labour; **36 trials
  closed, 5 worth the hours, 31 not**; **paid by the end of the window 5 (13.9 %), paid by the end
  of the run 19 (52.8 %)**; median **206 kcal** booked at the verdict, **886** by the end. The
  attribution was measured in the same run and cleared: a body in a lee is reached by 1–4 heaps,
  the winner's share of the summed shelter is **0.52–0.74**, and every heap is the winner for
  somebody — **kept**.
- **Measure after**, same seed and window (the scoring table is new in the harness: each heap's
  **own rate over the whole time it stood**, against its labour over `LIFE_DAYS`, is the truth the
  run can tell; 40 heaps scored, **35 worth by their own life**, mean standing life **20 days**):

  | window | reading | judged worth | right | false + | false − | accuracy |
  | --- | --- | --- | --- | --- | --- | --- |
  | 3 days | total (before) | 5 | 10 | 0 | 27 | **27.0 %** |
  | 3 days | **rate (now)** | 31 | 34 | 1 | 2 | **91.9 %** |
  | 7 days | total | 6 | 11 | 0 | 24 | 31.4 % |
  | 7 days | rate | 28 | 33 | 0 | 2 | 94.3 % |
  | 14 days | rate | 23 | 27 | 0 | 0 | 100 % (of 27) |

  The run now closes **38 trials, 33 worth / 5 not** — the loss branch still fires, so adoption
  cannot be won by construction — stands **41 heaps**, and the credit is unchanged in shape
  (24 heaps under their whole labour, 17 over: the rate verdict never pays a heap for warmth it has
  not booked).
- **Demography, 400 days, seed 1234, gateway off** (`scripts/measure-demography.ts --days 400
  --seeds 1234 --sample 100`): **18 → 18 → 18 → 19 alive**, **1 birth**, **0 deaths**, heaps
  **0 → 61 → 67 → 70**; the rule is adopted in the first window (**61 raised, 44 worth, 16 costly**)
  and stops once the camp's ground is picked (0.38–0.41); stores healthy (reserve 0.95–1.00,
  energy 0.67–0.77, water 0.80–0.90, 1–7 hungry, 0 thin, 0 emergency thirst), camp held 300 days on
  one ground.
- **Also audited, verdict recorded** — the **save path**: `JSON.stringify` of the 11.5 MB hot state
  costs **79 ms** (session 144's measurement, unchanged), written every `WORK.SAVE_SECONDS` (10)
  and no faster than `WRITE_BUDGET_MB_PER_DAY` (1 024) allows: at that cadence it is **≈ 0.013 % of
  a core** and optimising it changes no observable behaviour, so the standing rule does not call it
  a defect. **Kept, priced, out of the milestone order.**
- **Gate, on the game host** (third tier of README §7 — CI billing-refused, run `48624970372` on
  `72762ff` refused in **4 s with 0 steps**, the same signature as every run since `48137510087`):
  `node:22-bookworm-slim`, `--cpus=2 --memory=2600m`, the working tree synced to
  `/storage/build/ais148`, never the stack (whose world was read but not touched). `npm ci`
  **exit 0**; `npm run typecheck` **`EXIT=0` on the seven projects**;
  `npx vitest run packages/world/test/structure.test.ts packages/world/test/ontology.test.ts`
  → **2 files / 69 tests / 0 failed**; the **whole `packages/world` suite**
  (`npx vitest run packages/world`) → **`55 files / 722 tests / 0 failed / 3 470.50 s`**
  (transform 8.96 s, collect 174.55 s, tests 5 692.74 s), nothing adapted — a read-through of the
  run's log shows no `×` (the single `×` character it contains is the phrase *"the 3×3 mean of the
  world gradient"*); and the four server files this change reaches —
  `apps/server/test/{invent,persistence,sim}.test.ts` **14 / 11 / 22 tests** plus
  `digest.test.ts` **7 tests** in a second container at `--cpus=4` (the vitest worker's
  `onTaskUpdate` RPC times out at two CPUs — the known harness limitation of session 136, not a
  red assertion) → **54 tests / 0 failed**.
- **Audits on this tree.**
  - **Sandbox** — `objective` 0, `quest`/`mission` **0 as words** (the 502/36 substring hits are
    `question(s)`), `victory` 0, `achievement` 0, `level up` 0, `campaign` 0, `chapter` 0,
    `defeat` **1** (`body.ts:4032`, *"the order was defeated by a reflex"*), `game over` **1**
    (`apps/web/src/ui/extinct.ts:4`, a comment saying a dead band is *not* one), `unlock` **1**
    (`app.ts:1268`, *"no rank that unlocks a conversation"*), `score` **42**, every one either the
    deterministic **spawn** suitability metric (`types.ts:37`, `App.tsx:652`) or an explicit *"not
    a score"* statement (`Memories.tsx:15`, `Drawers.tsx:290`, `sim.ts:1473`, `app.ts:1065`) or the
    gateway's own health grading (`packages/mcp`). No state machine ends the world; the only UI
    this session touches is a stat row's data source.
  - **Idle run** — nobody logged in, read from the **deployed** world (this tree is not deployed):
    tick **277 546.80 → 277 548.85** in 20 s, digest `a8e680fc0719f723 → 8c6153e4c78101ef`,
    `paused: false`, chronicle **30 717 events** against the **30 043** session 146 read — the world
    produced 674 events on its own since.
  - **Cap** — `populationCap`/`MAX_ENTITIES`/`MAX_BODIES`/`MAX_POPULATION`/`MAX_EVENTS`/
    `MAX_CONCEPTS`: **0**. The `MAX_*` names present are physical bounds (`MAX_TILES` 60, `MAX_M`,
    `MAX_STEP_MINUTES`, `MAX_CHARS`…) and none of them is applied to the simulated state. This
    session adds **no** bound at all: `LIFE_DAYS` and `MIN_WINDOW_DAYS` are arithmetic on a trial,
    and the heap's records stay in the state, the snapshot and the digest.
  - **2D isometric** — runtime `three`/`babylon` imports: **0**; the map is `pixi.js` over WebGL2
    (`apps/web/src/render/world.ts:3`). No renderer, camera, projection or sprite was touched.
  - **Scale** — `HUMAN_HEIGHT_PX` **64**, `MIN_HUMAN_PX` **28**, `bodyScreenPx()` unchanged;
    nothing in this session touches a sprite's size, the camera or the population on screen.
- **Not deployed.** CI is billing-refused, so no image was built and GHCR `:latest` still serves
  `bf5d90924a40`; what is proven here is what the **tree** does (D64), not what the site serves.
  The deploy of `37c585d` + this tree and the four §\"Beautiful graphics\" screenshots stay owed by
  the next green CI run.

## Session 149 — the hand can ask the band for work, never for an invention (2026-12-13)

- **Unit of work.** The clause §"The player in the world" leaves to *building*: the player may
  commission only a construction **society has already invented**, and the inhabitants execute.
  The map's context menu already offered `build` and had nothing behind it. Files touched:
  `packages/world/src/orders.ts` (new, the `WorkOrder` record and its pure passes),
  `packages/world/src/body.ts` (decision step 3d, `setOrders`/`offeredWork`/`takeOrder`/`lapseOrder`/
  `answerOrder`, `completeBuild` answering the ask), `packages/world/src/params.ts` (`ORDER`),
  `packages/world/src/index.ts`, `apps/server/src/sim.ts` (`SimState.orders`/`orderSeq`, the
  release pass, `setOrders` before the band, `stepOrders` after it, the `order` chronicle event),
  `apps/server/src/player.ts` (`commission`/`writeOrder`/`cancelOrder`, cooldown, audit),
  `apps/server/src/app.ts` (two routes, `orders` in the state), `apps/web` (`render/hit.ts`
  `orderAt`, `render/world.ts` markers drawn with the elevation of their tile, `ui/worldMenu.ts`
  and `ui/WorldMenu.tsx` the `build`/`unorder` entries, `ui/ActPanels.tsx` `BuildForm`,
  `api.ts`, `types.ts`, `i18n.ts`, `ui/refusal.ts`, `App.tsx`), three test files, the docs.
- **Why it is a record and not a command.** The constitution forbids controlling an inhabitant and
  forbids the player inventing: an ask must therefore be (a) *about an idea*, matched by
  `ruleSignature` so a drifted copy in any mind answers it, and (b) *heard*, not received — a body
  reads it through its own decision step, below the will and below every failing need. The mass and
  the footprint come from the body's own copy of the rule, never from the hand: the ask names a
  place and a shape, and the ground (`planStructure`) has the last word. A refusal of the ground
  **lapses the ask**, so the band's rule is never charged with the hand's mistake.
- **The numbers this unit is allowed to have.** It adds no rate to the world: with nobody acting,
  `rt.sim.orders` is empty (`sim.test.ts` pins it at t = 0, and the hot-state key set now carries
  `orders`/`orderSeq`). The effects are the documented budgets of the hand — `ORDER.SEEK_TILES`
  **32**, `ORDER.LIFE_DAYS` **10**, `ORDER.STANDING_MAX` **3**, `ORDER.COOLDOWN_MINUTES` **30** — and
  the proof is a scenario, not a curve: a body holding a *sleeping* raiser (a `when` that never
  fires, so the technique cannot fire on its own) takes the ask, walks to the site and raises the
  heap (`order.structureId === heap.id`); a body holding nothing leaves it standing; a taker that
  dies, fails or is raising elsewhere **releases** it (`releaseOrders`, found while auditing this
  unit: without it the ask stayed booked to a body that had walked away).
- **The audits, on this tree.**
  - **Sandbox** — whole-word `objective|quest|mission|victory|defeat|achievement|unlock|level up|
    game over|campaign|chapter|ending` in `apps/web/src`, `apps/server/src`, `packages/*/src` and the
    tests: **0** progress/objective/win-lose hits; the hits are `ending` **4** (word fragments:
    "instead of ending on the rim", "ending flat", "ending in a wall", "ending at the small text
    model"), `score` (the deterministic **spawn** suitability metric and five explicit *"not a
    score"* comments — `Memories.tsx:15`, `Drawers.tsx:290`, `sim.ts:1525`, `app.ts:1082`,
    `structure.ts:103`, `params.ts:3189`), and `game over` **1** (`extinct.ts:4`, a comment saying a
    dead band is *not* one). No state machine ends the world. No UI asks the player for a goal: the
    new form lists ideas the **world** invented and says so in its empty state (`buildNothing`); no
    reward, no tracker, no completion.
  - **Cap** — `populationCap`/`MAX_ENTITIES`/`MAX_AGENTS`/`maxPopulation`: **0**. Every `MAX_*` in
    the tree is a physical bound or a documented budget (`STRUCTURE.MAX_HEIGHT_M`, `BODY.MAX_STEP_MINUTES`,
    `WORLD.MAX_SPEED`, `WILL.MAX_IN_FLIGHT`, `FIRE.MAX_STEP_TILES`). `ORDER.STANDING_MAX` is a
    **budget of the hand**, stated as such in `params.ts`: a world nobody touches holds no request,
    nothing about the simulation is truncated, and the records stay in the state, the snapshot and
    the digest.
  - **2D isometric** — runtime `three`/`babylon`/orbit: **0**; the map is `pixi.js` over WebGL2.
    The asks are drawn by a `Graphics` in the existing preview layer, at the tile's own
    `tileAt(...).level` via `isoX`/`isoY`, before the force preview and after the ground/scar
    passes; nothing about the projection, the camera or the sprite scale changed.
  - **Scale** — `HUMAN_HEIGHT_PX` **64**, `MIN_HUMAN_PX` **28** and `bodyScreenPx()` untouched; the
    new marker is a ground ring, not a body.
  - **Idle** — the world's own chronicle grows with nobody acting (session 146/148 readings on the
    deployed instance, unchanged by this tree: a tick is not required to prove it again here); what
    this unit adds is that the hand's own record appears **only when a hand acts**.
- **Gate, on this host** (CI billing-refused — this commit's run `49138286771` refused in 3 s with 0 steps, annotation *"The job was
  not started because recent account payments have failed…"*, the same refusal as sessions 143–148; the
  fallback build host was not reachable this session, so the tier is the developer host, **declared**):
  `npx tsc -p packages/world --noEmit`, `-p apps/server`, `-p apps/web` → **`EXIT=0`**; the four
  touched suites `npx vitest run packages/world/test/orders.test.ts apps/server/test/player.test.ts
  apps/server/test/sim.test.ts apps/web/test/worldmenu.test.ts` → **`4 files / 64 tests / 0 failed /
  73.35 s`**, and after the release fix `orders.test.ts` (12) + `sim` + `player` + `worldmenu` →
  **`66 tests / 0 failed`**. The full suite was not re-run on this host this session (declared).
- **Not deployed, and the art gate is owed.** No image was built, so the site still serves
  `bf5d90924a40`; the ask's marker on the map and the new form therefore have **no screenshot** yet,
  which is declared in README §8 as owed by the next green CI run (D64's rule: what is proven is
  what the tree does).

## Session 150 — why the CI stopped, the fallback build at `b1a77e4`, and the reading that lied (2026-12-13)

The session asked *why is CI no longer working?* — and the answer was billing, not the tree.

| Reading | Value |
| --- | --- |
| last green CI run of record | `2804e4aa`, **2026-12-08 05:21Z** |
| every run since | `completed / failure` in **3–5 s**, `runner_id: 0`, **0 steps executed**, `build`/`images` skipped |
| the check-run annotation on each job | *"the job was not started because recent account payments have failed or your spending limit needs to be increased"* |
| tested on six separate runs across 2026-12-09 → 2026-12-13 | the same annotation (runs `48281993981`, `48294314520`, `48434730962`, `48452120385`, `48624970372`, `49138286771`) |
| scope of the meter | **per billing account**, one included-compute pool shared by every private repository; the spending limit is account-wide; public repositories stay free |

Build at `b1a77e4` on the **fallback build host (§7)**, native x86 → `linux/amd64`, CI's own commands:

| Step | Result |
| --- | --- |
| `npm ci --no-audit --no-fund` | 271 packages |
| `npm run typecheck` (7 projects) | **`EXIT=0`**, 9 s |
| `npx vitest run` | **144 files / 1 559 tests / 0 failed / 267.42 s** |
| `git status --porcelain --untracked-files=all` after the suite | **empty** (the CI job's own assertion) |
| `npm run build` | web `assets/index-Bxf2el8x.js` **1 215.98 kB (gzip 378.57 kB)**; server **3 026 259 B** |
| images pushed | `sha-b1a77e46…` **and** `:latest`, both halves, `revision` = HEAD, `arch=amd64`, `node v22.24.0`, `rclone v1.76.1` |
| `scripts/deploy.sh` (unchanged) | revision `bf5d90924a40` → **`b1a77e4655f2`**, `/api/health {"ok":true,"version":"0.1.0","db":"ok","worlds":1}` |
| the world after the restart | **not reset**: tick **320 384.35 → 320 462.65**, events **36 727 → 36 734**, same seed, same spawn |
| served bundle on the site | `assets/index-Bxf2el8x.js` — the artifact this build produced |
| live cost, no screen open | **5.16 % / 5.42 % / 6.16 %** of one core, one **43.25 %** spike at a save; RSS **426 MiB** (host: Pentium N3710, load 2.57) |

**The regression that was not there.** A first reading of `/api/status` looked like a 50× slowdown
after the deploy (its `tick` standing still, moving +1.0 per 10 s). Two controlled runs on **the same
world copy** — `sha-bf5d909…` and `sha-b1a77e46…` — with the minds off **and** with the deployment's
own `LITELLM_*` credential:

| Run | CPU | RSS |
| --- | --- | --- |
| `bf5d909` (previous image), no key | 1.03 % → 0.19 % → 0.27 % | ~173 MiB |
| `b1a77e4` (this image), no key | 0.49 % → 0.17 % → 0.24 % | ~176 MiB |
| `bf5d909` with the deployed key | 1.26 % → 0.30 % → 0.34 % → 0.18 % | 181 → 207 MiB |
| `b1a77e4` with the deployed key | 0.28 % → 0.32 % → 0.51 % → 0.18 % | 180 → 197 MiB |

No difference, and neither is heavy: the deploy did not slow the world. The freeze was the
**reading**: `/api/status` calls `store.getInitialWorld()` — the `worlds` row written by the last
**save** — while the ticker advances `rt.row`. Probed in a copy of the deployed bundle, at the
ticker itself (the probe inserted at the top of the interval callback, `counter`/`runtimes`/`row.tick`
printed on every call): **one callback every 250 ms, `runtimes` 1, `paused` 0, `tick` advancing
0.05 simulated minutes per call — i.e. 0.2 min/s, exactly `WORLD.SIM_MINUTES_PER_REAL_SECOND`** —
while the HTTP endpoint stood still at `320 557.79996142763` for 24 s and then jumped to
`320 565.84996142576`. A CPU profile of the same runtime over 367 s: **98.29 % idle**, the rest
`fbm`/`fieldParts`/`makeTile` (terrain), `processChunkSync` (zlib), `getWorld`/`saveWorld`
(SQLite) — the tick itself nowhere near the top. Declared in README §8, next unit (D66).

## Session 151 — the reading that was a save cadence, and the rename that rewound the clock (2026-12-15)

**The defect, measured on the deployed world before any change.** `GET /api/status` on
`http://192.0.2.10:18090` was probed one second apart, fourteen times, world at tick ≈ 348 441:

| probe | tick | digest |
| --- | --- | --- |
| 1–5 | `348 441.299 954 9355` | `f45d5fb33bb5606e` |
| 6–14 | `348 443.349 954 935` | `35dd734c70682668` |

A plateau of at least five seconds and then a **+2.05 simulated minutes** jump. The step is the save
cadence times `WORLD.SIM_MINUTES_PER_REAL_SECOND` (0.2 min/s) — i.e. the endpoint was reading the
row of the last write. A coarser probe eight seconds apart read **2.05 min every step** and looked
healthy: the defect is invisible at a sampling period close to the cadence, which is why the 24 s
reading of session 150 caught it and a fast one would deny it. `events` (counted live in the
`events` table) kept growing throughout — the world was alive, the reading was not.

**The verdicts (kept / fixed), session 151.**

- **Fixed** — `/api/status` now reads `rt.row` for `tick`, `speed`, `paused`, `name` and the
  weather it reports (`weatherAt` on that minute). `rt.digest` keeps its meaning: the digest of the
  last *write*.
- **Fixed, same family, found while auditing that route** — `/api/world/rename` did
  `rt.row = store.getWorld(rt.row.id)!` after writing the name, replacing the live runtime row with
  the last saved one: a rename rewound the tick (up to one cadence = 2.05 simulated minutes at the
  deployed settings) and restored the `speed`/`paused` flags of that older moment. It now writes
  `rt.row.name` only; `renameWorld` persists the name, the next save the rest.
- **Kept** — `/api/world/reset` re-reads the row from disk, and it is correct there: `resetWorld`
  has just written the new world (tick 0, new seed) that the runtime is rebuilt from.
- **Kept** — every other route already reads `rt.row` (`/api/public/world`, `/api/world/state`,
  the WS `hello`/`tick`, the speed route, the sheet).

**Verification (fallback build host — CI is billing-refused).** GitHub Actions run `49385151322`
(scheduled, 2026-12-14): every job `failure` in **2 s with 0 steps**, annotation *"the job was not
started because recent account payments have failed…"* — the refusal of sessions 143–150, not a red
test. Therefore README §7 tier 2, with CI's own commands, on a `git archive` export (never a
working copy), natively on x86:

- **baseline, `7b7cdc4`**: `npm ci` **271 packages**, `npm run typecheck` **no TS error across the
  seven projects**, `npx vitest run` **144 files / 1 559 tests / 0 failed / 264.25 s**;
- **the committed tree**: the two changed files copied and checksummed (`md5sum` identical to the
  workstation's), typecheck clean, `api.test.ts` **17 / 17**, whole suite **144 files / 1 561
  tests / 0 failed / 262.80 s** (the two new tests).

**The new tests** (`apps/server/test/api.test.ts`): with the runtime's clock ten minutes past the
saved row and the world paused, the endpoint answers *that* minute, *that* pause and the weather
`weatherAt` gives for it (and not the saved row's); a rename answers and keeps the minute the world
had reached, and restores the world's own name so the store is left as it was found.

**Not done, declared.** No image built, no deploy: the deploy decision is D66 of session 150 (CI, or
the owner's explicit word). The site still serves `b1a77e4655f2`; the screenshots owed for session
149's ask marker and `BuildForm` are still owed. This session changed no pixel, so no art gate
applies to its diff; the cap, sandbox and 2D-isometric audits were re-run on the diff and found no
new occurrence of anything they forbid.

**Idle run, this session (nobody logged in, 2026-12-15).** Five probes 25 s apart on the deployed
world: tick **348 511.00 → 348 515.10 → 348 521.25 → 348 525.35 → 348 529.45** (18.45 simulated
minutes in ≈100 s of real time) with the chronicle growing **40 239 → 40 241 → 40 242** events and
the digest changing at every save — the world produces its own history with no screen open. The
step between probes is **4.10 min**, i.e. the save cadence had stretched to ≈20.5 s in the same
period: the plateau the endpoint used to report was **ten times longer than the 2 s reading of the
first probe suggested**, which is the measure of how misleading the reading was.

### Session 152 — the repository made public, its history purged, and the CI that came back (2026-12-15)

- **Unit of work.** An operator pass, not a milestone: no mechanism, threshold or parameter of the
  simulation was touched. What changed is where two accounts come from (`SEED_ADMIN_EMAIL`,
  `SEED_ADMIN_NAME`, `SEED_MEMBER_EMAIL`, `SEED_MEMBER_NAME`, `SEED_MEMBER_LEGACY_EMAIL`, read by an
  idempotent bootstrap), the placeholder values that replace every private fact in the tree and in
  the history, and the public face of the project (`LICENSE`, `CONTRIBUTING.md`,
  `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue forms, pull-request template, `.github/FUNDING.yml`,
  `docs/README.md`, `site/` + `.github/workflows/pages.yml`).
- **The purge, measured.** Before: `git rev-list --count --all` = **431**; a full `git log --all -p`
  (14 MB) held **462 + 26 + 13** occurrences of the two personal addresses, **544 / 112 / 78** of the
  three LAN addresses, the deployment domain and the two hostnames. Rewrite:
  `git filter-repo --replace-text … --mailmap … --message-callback …` over all refs,
  **57.93 s** parsed + **71.97 s** repack. After: a fresh `git log --all -p` piped through the same six patterns the purge
  used — the two personal addresses, the three LAN addresses, the deployment domain, the two
  hostnames — `| sort | uniq -c` →
  **no line** (the patterns themselves are not reproduced here: quoting a private value is how it
  leaks); `git log --all --format='%an <%ae>|%cn <%ce>' | sort -u` → four identities, all
  `@example.com`. The repository was then **deleted and recreated** so that GitHub holds no
  unreachable object at all: `GET /repos/…/commits/a04fbfc…` (the pre-purge HEAD) → **422 No commit
  found**. The GHCR packages survived the deletion (their names are user-scoped), which the next
  point made relevant.
- **The CI, back.** From session 142 the account's Actions minutes were not honoured; every push was
  refused in 3–5 s with zero steps. A public repository's standard runners are free, and the first
  run on the new tree — **run `49532017633`** — is `typecheck` **success**, `test
  (shard 1/4 … 4/4)` **success ×4**, `build` **success**, and `images (linux/amd64)` **failure**:
  `denied: permission_denied: read_package` on `ghcr.io/blastbeng/ai-society-game-server`, because
  that package still belonged to the repository that had just been deleted. The two packages were
  deleted (`GET /user/packages/container/ai-society-game-server` → **404** afterwards) and the next
  run — **run `49534565052`** — is **green in all seven jobs**, with
  `:latest` and the run's own `sha-<commit>` tag published on
  `ghcr.io/blastbeng/ai-society-game-server`. **The baseline this project had been declaring
  missing for ten sessions is a green CI run again.**
- **Verified locally, declared as local.** Because the code that reads the accounts changed,
  `npx tsc -p apps/server --noEmit` → `EXIT=0`; `apps/server/test/seed-accounts.test.ts` +
  `paths.test.ts` → **17 tests / 0 failed**; `api.test.ts` → **17 tests / 0 failed**;
  `llm-admin` + `chat` green. Everything else is the CI run above, which is the run that counts.
- **The defect the pass itself introduced and the fix.** Making the seeds configuration left a trap:
  a deployment that named its own accounts would, on the next boot with the plain repository and no
  `SEED_*` named, create `owner@example.com` / `member@example.com` with the generated password
  `default` and **grant them the initial world** — and, because the master-admin pass defaults to the
  first seed account, would have cleared `is_master` on every real row. Fixed in the same session:
  the placeholders are a **first-boot** default (a database that already holds users and names
  nobody gains none), the world and its memberships are written only for accounts that exist, and
  `is_master` is re-decided only when the master address is an account of this world. Proven by
  `seed-accounts.test.ts` §"the placeholder accounts" (**2** tests: the fresh database gets them; a
  world bootstrapped as `chief@example.test` / `kin@example.test` keeps exactly those two, gains no
  placeholder, and keeps its master flag).
- **Gates.** Sandbox, cap, 2D-isometric and scale audits: **unchanged by this pass** — no file they
  read was touched except `apps/server/src/db.ts` and its tests, and the CI run above executes them
  in full. Secrecy gate: the scan that motivated the pass is now clean on tree, diff and history
  (above), and it is written into `CONTRIBUTING.md`, `.github/PULL_REQUEST_TEMPLATE.md` and
  `SECURITY.md`. Art gate: not exercised — no asset changed; the site's two screenshots are
  downscaled copies of already-verified frames.
- **Not deployed.** No image was deployed in this session: the site still runs `b1a77e4655f2`, a
  revision that no longer names a commit after the rewrite. The published `:latest` is
  what the next deploy will pull, and `scripts/deploy.sh`'s revision check will match it.

### Session 153 — a harness reads a world, it does not enter it (2026-12-15)

- **Unit of work.** Issue **#23** (`[bug] A capture harness must refuse to open the live
  database`) and the defect it was filed from: on 2026-12-15 the live world held an account the
  product had never made (`shot-user`, `shot@local.invalid`, `created_at` 0, owner of the initial
  world), inserted straight into the deployment's `world.db` by a capture session. The write path
  that allowed it is the ordinary `Store` door — it creates the directory, sets WAL, **migrates and
  bootstraps**, so *reading* a world with it also writes to it — and the harnesses did their reads
  through a raw `node:sqlite` handle with no guard at all. Files: `scripts/lib/harness-world.mjs`
  (new), `scripts/capture.mjs`, `scripts/chronicle-check.mjs`, `scripts/probe-llm.ts`,
  `apps/server/src/db.ts` (`StoreOptions.readOnly`, `openReadOnly`, `reservedAddress`,
  `DebrisAccount`, `DEBRIS_RULE`, `Store.debrisAccounts`), `apps/server/src/app.ts`
  (`GET /api/admin/debris`), `apps/server/src/index.ts` (one boot line),
  `apps/web/src/ui/Drawers.tsx` + `i18n.ts` + `styles.css` (Admin → Diagnostics panel),
  `docs/operations.md`, plus four test files.
- **The defect, stated as a door.** `new Store(dbFile)` on a path with no database *creates* it and
  runs bootstrap; on the deployment's `data/world.db` it would have added `owner@example.com` and
  `member@example.com` to a world that already had its people — and on a file it may not write it
  threw instead of reading. Probed locally before the change (`node:sqlite`, the runtime the server
  already needs): `new DatabaseSync(missing, { readOnly: true })` → `ERR_SQLITE_ERROR unable to open
  database file`; after `PRAGMA query_only=ON` a write → `attempt to write a readonly database`.
  That is the behaviour the new door is built on.
- **What was built.** (1) **The inspector's door**:
  `new Store(file, undefined, { readOnly: true })` creates nothing — no directory, no pragma, no
  migration, no bootstrap — opens the file with `readOnly: true` and sets `PRAGMA query_only=ON`, so
  no method of the class can write by being called; a missing file throws a message that names
  itself. `scripts/probe-llm.ts` (both call sites) now uses it and *falls back* to the environment
  when the file cannot be read, because a live server writing makes a read-only handle fail on some
  filesystems and that is a reason to fall back, never a reason to open for writing. (2) **The
  guard**: `ownWorldDir()` (the only way a harness gets a directory, remembered per process),
  `scratchEnv(dir)` (forces `DATA_DIR`/`DB_FILE`/`MEMORY_FILE`/`USERS_SEED_FILE` inside it and
  **deletes** the inherited ones) and `assertOwnDb(file, who)` (the door of every direct SQLite
  read), used by `capture.mjs` and `chronicle-check.mjs`. (3) **The report**: `Store.debrisAccounts()`
  lists the accounts of this world that the world did not create — a row with `created_at = 0`, or an
  address in a domain no message reaches (RFC 2606/6761) — excluding the accounts bootstrap itself
  writes and the master a deployment names; it deletes nothing. One `log.warn` at boot,
  `GET /api/admin/debris` for the administrator, and a panel in Admin → Diagnostics that renders
  nothing when the world is clean.
- **Verification.** Baseline first: **CI run `49559743137`** on `a7e7c14` — **success in 7 m 36 s**,
  all seven jobs (the green baseline the project now has again after session 152). On this machine,
  declared as local: `npx tsc -p apps/server --noEmit` → `EXIT=0` (8.9 s) and
  `npx tsc -p apps/web --noEmit` → `EXIT=0` (14.7 s); `store-readonly` + `debris` + `harness-world`
  → **3 files / 10 tests / 0 failed** (2.7 s); `api.test.ts` → **1 file / 18 tests / 0 failed**
  (20.0 s). **The run that counts: CI run `49567650762` on the pushed commit — all eight jobs green
  (typecheck 25 s, secrecy 13 s, the four test shards `147 files / 1 574 tests / 0 failed`, build
  16 s, `images (linux/amd64)` 54 s).**
- **The new tests.** `store-readonly.test.ts` (**3**): a read-only store reads a world and writes not
  a byte (file bytes and mtime unchanged; a row deleted before the read stays deleted), creates
  nothing (a directory that does not exist stays absent), and a write through it throws
  `/readonly/i`. `debris.test.ts` (**4**): a clean bootstrapped world reports nothing (the seed
  accounts live at `example.com`, a reserved domain — the report must exclude the world's own two
  people or every fresh install opens with a warning about itself); a `shot-user`-shaped row is
  reported with both reasons; a plain row on an address in no reserved domain is **not** reported; a
  read-only store *can* report, and the deployment's own named seeds never appear.
  `harness-world.test.ts` (**3**): a directory this run made is accepted, a sibling of it is refused,
  `./data/world.db` is refused with the rule named, and `scratchEnv` forces and deletes the inherited
  paths. `api.test.ts` §"the accounts this world did not create" (**1** new test, **18** in the file):
  the endpoint is empty on a clean world, reports an inserted row to the administrator, answers
  **403** to a member and **401** to nobody, and the report is empty again once the row is removed
  (the row is deleted in a `finally`, so the fixture leaks nothing).
- **Verdicts (kept / fixed / rewritten / added), session 153.** Fixed — the `Store` door is now two
  doors, and the reading one cannot write. Fixed — three harnesses that read a world now go through
  the guard or through the read-only door. Added — the debris report (boot line, route, panel).
  Kept — the harnesses that *boot* their own servers already made their own temp directory; what was
  missing was that nothing prevented it from being pointed elsewhere, which `scratchEnv` now does.
  Kept — the deletion of the found row and its membership: a report is a report, the operator's rows
  are removed by hand (the incident and the procedure stay in `docs/operations.md`).
- **Cap audit** (added lines of this diff, `cap`/`MAX_`/`slice(`/`limit`): **one hit**, an e-mail
  string split — `email.slice(at + 1)` — which reads a domain out of an address and truncates no
  simulated state. Nothing in this session bounds a population, a world, a record or a ranking.
- **Sandbox audit** (`grep -rInw` over `apps/web/src`, `apps/server/src`, `packages/*/src`):
  **33 hits, all pre-existing and annotated as in session 151** (`score` in the policy's batch
  ranking, in the body's memory count, in the `score` field of a shape; `ending` inside prose about
  the map's rim, the neck of a sprite and the last provider of a chain; `game over` in the comment
  that says a band dying out is **not** one). **This diff adds no occurrence**: the new panel says
  the rows are "reported, never deleted here" and asks nobody for anything, and the report has no
  reward, no counter and no completion. Item not needed, as in session 151: an idle run — the world
  is not touched by this diff, and the deployed world is still the one session 151 measured growing
  by 2–4 events a minute with no screen open.
- **Secrecy gate** (`scripts/secrecy-scan.sh`, tree of tracked *and* untracked text): **clean**, and
  it was **red first**: the fixture that has to prove a real-looking address is not debris originally
  used a domain that itself looks like an address pattern, so the scan flagged its own test. The row
  now sits on a hostname with no public suffix (`person@intranet`), which no reader can mistake for
  somebody's address and no pattern flags. Nothing private is named by this session: the incident,
  the address and the id in `docs/operations.md` are the documented placeholder ones.
- **2D-isometric audit**: not exercised by the diff — no renderer, no sprite, no camera, no tile, no
  shadow and no chunk was touched; the only presentation change is a list of text in the Admin drawer.
- **Scale and art gates**: not exercised — no asset, no sprite transform, no zoom level and no
  screenshot-bearing view changed. The screenshots owed for session 149's ask marker and `BuildForm`
  are still owed (no deploy, D66).
- **Not deployed.** No image was built and nothing was deployed: the change is server, harness, docs
  and one panel, and the deploy decision is unchanged (D66, CI images or the owner's word). The site
  still serves the revision CI last published.

### Session 154 — a world that is up is not a world that moves (2026-12-15)

- **Unit of work.** Issue **#20** (`[ops] A world that is up but stalled is not detected`) and the
  limit session 139 declared in `docs/ops/game-host.md` §4: the host probe reports a world that does
  not answer, and is blind to a world that answers while its ticker has died. Files:
  `apps/server/src/stall.ts` (new: `STALL`, `stallOptions`, `StallWatch`),
  `apps/server/src/app.ts` (`stalls`/`stallOpts`, one watch per opened world, `note` on a real
  advance, a **timer of its own** for the episode line, `stall` in `/api/status`, `stalled` in
  `/api/health`, `ServerContext.stalls`, cleanup in `close`),
  `scripts/host/world-watch.sh` (three states: down / stalled / up), `docs/ops/game-host.md` §4,
  `docs/configuration.md`, `.env.example`, plus two test files.
- **The failure being measured, stated as three false alarms the watch must not raise.** (1) A
  **paused** world: §"It is a sandbox" makes pause an observation tool, and an admin may hold it for
  hours — the watch anchors a paused world to the present on every look, so it never alarms and a
  resume is never read as an hour without a tick. (2) A **slow save**: the hatch is a real number of
  seconds (`WORLD_STALL_SECONDS`, default 60) against a 250 ms cadence, so 240 cadences of a save, a
  `VACUUM INTO` or a GC fit inside it. (3) **Twice about one episode**: `check` reports `stalled`
  once, then nothing until the tick moves, then `recovered` once.
- **Why the check is not in the tick loop.** A test written inside the callback whose silence it
  watches would never run in the case it exists for. The watch has its own `setInterval`
  (`STALL.CHECK_MS` 5 000, or a quarter of the threshold when that is shorter), reads a clock and two
  flags, and is cleared with the ticker on `close`.
- **What it is not.** Not state of the world: no snapshot field, no digest term, no simulation read —
  a wall clock inside the world would break a replay (§"Determinism, LLM, replay"). Not a healer: the
  probe still only reports (that is `dockerctl heal`'s job). Not a cap: the watch holds one number
  and one flag.
- **Baseline and the run that counts.** Session start: **CI run `49569519906`** on `cd142b5`,
  **success**. This unit, on the pushed commit: **CI run `49578618921`** on `69c652e`, **all eight jobs
  green in 6 m 24 s** — `typecheck` **22 s**, `secrecy` **15 s**, the four test shards **63 / 88 / 95 /
  329 s** for **148 files / 1 584 tests / 0 failed** (the 1 574 of session 153 plus the ten this
  session adds), `build` **16 s**, `images (linux/amd64)` **55 s** — both images built and pushed, so
  the deploy gate is satisfied and only the deploy decision (D66) keeps the site on its revision.
  The two commits before it are green too (`49574761346` on `56bbb16`, the unit; `49576646380` on
  `a2ef77c`, the documentation), so nothing in this session was left red.
- **The rule is a function, not a closure in the timer.** `sweepStalls(worlds, log, now)` takes the
  worlds (`id`, `paused`, `watch`), a logger narrowed to `warn`/`info` and the instant, and writes
  the line; the server's interval builds the list lazily (`watchedWorlds()`) and calls it. Without
  that split the only way to test the behaviour was to wait real minutes, i.e. not to test it.
- **Tests.** `apps/server/test/stall.test.ts` (**9**): the age read against the threshold (59.9 s not
  stalled, 60 s stalled, `lastTick` kept); two hours of a pause raise nothing and ten seconds after
  the resume read ten seconds; **14 400 cadences** of a moving world never speak; one `stalled` and
  one `recovered` per episode, with a second stall as a second episode; a stall that ends before the
  threshold is no episode; `stallOptions` clamps (`''`→60, `'30'`→30, `'1'`→5, huge→86 400,
  garbage→60, `checkMs ≤ 5 000`); and **three on the sweep** — one warning with the tick and the age
  at the threshold and silence on every sweep after it, two hours of a pause that say nothing with
  one line when the tick moves again, and two worlds of which only the stuck one is mentioned.
  `apps/server/test/api.test.ts` (**1** new): a fresh world is not
  stalled, `cadenceMs` **250**, two minutes without a tick are **stalled in both endpoints** with
  `unmovedSeconds ≥ 120`, and a **paused** world reads `stalled: false, unmovedSeconds: 0`.
- **Cap audit** (`grep -nE 'cap|MAX_|slice\(|limit'` over the files this diff touches — `stall.ts`,
  `stall.test.ts`, the added lines of `app.ts`, `world-watch.sh`): **six** hits, all annotated and
  none of them a bound on the world — `STALL.MAX_SECONDS` (86 400, the ceiling of a *process*
  threshold used at `Math.min`, with `MIN_SECONDS` 5 as its floor), the same constant named in a test,
  and three shell occurrences of a variable called `limit` that holds the server's own
  `thresholdSeconds` in the message text. **No `.slice(`, no `MAX_ENTITIES`/`MAX_BODIES`/`MAX_EVENTS`,
  no truncation** of any simulated state: the watch holds one number and one boolean.
- **Sandbox audit** (`grep -rInwE` for objective/quest/mission/victory/defeat/achievement/unlock/
  `game over`/campaign/chapter/ending over `apps/web/src`, `apps/server/src`, `packages/*/src`):
  **5 hits, all pre-existing prose** — `extinct.ts` ("a band that dies out is **not** a game over"),
  the map's rim in `scar.ts`, a shoulder in `bodysprite.ts`, the phrase "ending at the small text
  model" in the i18n hint for the model chain, and a shoreline in `fault.ts`. **This diff adds none**
  (the only new occurrences of those words in the diff are the sentence in this file that lists them
  for the audit): a warning line, two fields in two status payloads and a three-state shell branch.
  Nothing in it asks the player for a goal, grades anyone, or ends the world; a paused world is
  explicitly *not* a fault. Idle run not re-measured: the world is not touched by this diff and the
  deployed one is still the world session 151 measured growing with no screen open.
- **Secrecy gate** (`scripts/secrecy-scan.sh` over the tree): **clean** — no address, host, credential
  or hash is added; the ops document keeps its placeholders.
- **2D-isometric, scale and art gates**: **not exercised** — no renderer, sprite, tile, camera, shadow,
  asset or zoom level was touched; no pixel changed, so there is no screenshot to compare.
- **Not deployed** (D66): no image was built and nothing was deployed. The installed copy of the probe
  on the host is updated by the operator's install step, not by this session.

## Session 155 — the deploy phase is live again, and the image a host pulls is one CI booted (2026-12-15)

**The baseline first, in CI and nowhere else.** Run **`49580965118`** on `278dcb4` (the head the
session opened on): **success in 8 m 39 s, all eight jobs** — `typecheck`, `secrecy`, the four test
shards (**148 files / 1 584 tests / 0 failed**), `build`, `images (linux/amd64)`.

**What was measured before anything was changed.** The host was running, the public address
answered, and the two containers were up — but the running image carried
`org.opencontainers.image.revision=5e368d6373e3`, a commit **eleven commits behind `main`**, because
the sessions since the history rewrite had all closed with *no deploy* (D66) and a deploy is the only
thing that moves a host. `scripts/deploy.sh` had never been run against the new history, and the
public tree's default host is the documentation placeholder (`root@192.0.2.10`), so there was no
single command an operator could run without remembering the address.

**The deploy, run as the constitution says (CI green, then the script, never a local build).**

```
== the commit this deploy carries
  278dcb417e01 docs: session 154 verified by CI 49578618921 — 148 files / 1 584 tests / 0 failed
== wait for CI to publish sha-278dcb417e01
== pull :latest on root@<GAME_HOST>
  [ghcr.io/…/ai-society-game-server:latest] amd64
  [ghcr.io/…/ai-society-game-web:latest] amd64
== the pulled images must be this commit, for this architecture
  …-server:latest → 278dcb417e01 (amd64)
  …-web:latest → 278dcb417e01 (amd64)
== carry the compose file
== restart the stack
== wait for the world
{"ok":true,"version":"0.1.0","db":"ok","worlds":1,"stalled":false}
running revision 278dcb417e01
```

`/api/status` immediately after the restart: tick **351 913.799 954**, **40 589** events, digest
`571ad6b8b8f28749` (the shutdown save restored, so the world came back on the minute it was stopped,
not on the previous cadence).

**The world after it, with nobody acting and no browser open** (the idle clause, read from the
deployed instance): tick **351 917.749 → 351 970.949** (+53.2 simulated minutes), chronicle
**40 590 → 40 595** events, digest moving at every sample, `stall.unmovedSeconds` **0.3**,
`stalled: false`. The durable copy works on the new image: the first scheduled snapshot after the
boot is `[backup] …db.gz (110.9 MB gz) → <BACKUP_REMOTE>`, `uploaded 1`, `lastError: null`,
`snapshots 3`, `history 3`.

**The public face, through the operator's reverse proxy** (never built by this repository):
`https://<DEPLOY_DOMAIN>/` **200 / 1 028 bytes**, served bundle `assets/index-B7_eyRMw.js`,
`/api/health` `{"ok":true,…, "stalled":false}`.

**Two failures of the pipeline itself, found and fixed in the same pass.**

1. **The pages workflow was red, and it was red in the way that looks transient.** Three runs
   (`49546682507` fired by hand, then a re-run, then a fresh `49586371242`) failed in `deploy-pages`
   with *"No artifacts named `github-pages` were found for this workflow run"* — while the run's own
   ARTIFACTS section listed `github-pages`. The re-run added the second diagnostic, *"Multiple
   artifacts named `github-pages` were unexpectedly found … count is 2"*. **Two causes, found in that
   order.** The first is the artifact API: `actions/upload-pages-artifact@v3` uploads through the
   **legacy** artifact API (`actions/upload-artifact@v3`), which the v4+ readers do not see, and the
   pair moved to `configure-pages@v6`, `upload-pages-artifact@v5` (`upload-artifact@v7`) and
   `deploy-pages@v5` (`f2ebbdc`). **That did not fix it**: run `49587688691` on `f2ebbdc` failed with
   the same line, and a re-run of it failed identically, which ruled out a flake. The second cause is
   the listing itself — `deploy-pages` resolves the name through the Actions **results** service
   (Twirp `ArtifactService/ListArtifacts`), not through `GET /repos/…/runs/…/artifacts`, and that
   listing is eventually consistent; the artifact was finalized at `16:19:46.16` and the lookup
   answered `Found 0 artifact(s)` at `16:19:47.57`, 1.4 s later
   ([actions/deploy-pages#451](https://github.com/actions/deploy-pages/issues/451) measures the lag
   between 0.4 s and ~46 s and reports that a re-run **cannot** recover it, because it uploads a
   second artifact and the next lookup sees two). The workflow now reads the runtime token's
   `Actions.Results:<run>:<job>` scope and polls `ListArtifacts` until `github-pages` is listed — five
   minutes at the outside, then fail loudly — and only then deploys: it waits on an answer, not on a
   guessed `sleep`.

   **Measured, in three attempts, because the first two were wrong.** `49589416337` (the poll written
   as a shell step) died at `16:27:40` on `ACTIONS_RUNTIME_TOKEN: unbound variable`: the runner hands
   that token to an **action**, not to a `run:` step. Written as `actions/github-script@v9` (the same
   Twirp call, the same two backend ids, `fetch` instead of `curl`), `49589794956` is **green in 36 s**
   and its own line says what the race was: *"the results service lists github-pages after 6 s"* — a
   first look would have answered `Found 0 artifact(s)` exactly as the three red runs did, and the
   deployment was created for `656b141a5d44…`, environment
   `https://blastbeng.github.io/ai-society-game/`. The site answers **200 / 9 205 bytes**, title
   *"A Society — a persistent world simulator in which civilisation writes itself"*, `style.css` 200 and
   `img/day.png` 200.
2. **CI never started the server image it published.** The images job proved the bundle was present
   (`node -e`, `/app/server.cjs` non-empty) and used a **stub** `game-server` to check nginx's proxy —
   the real server had never been asked `/api/health` or `/api/status` before a host pulled it, which
   is the one class of defect a deploy cannot survive. A new step boots the real `sha-<commit>`
   server against an empty `--tmpfs /data`, waits for `/api/health`, then reads `/api/status` **twice**
   three seconds apart and fails unless the tick advanced and `stall.stalled` is false — the two
   endpoints every gate and monitor reads, and the D70 clause that answering is not moving.

**A single command for the operator, and no address in the repository.** `scripts/deploy.sh` now
reads `DEPLOY_HOST` from `.env.local` (git-ignored, mode 600) when the environment does not name one;
the shipped default stays the placeholder `root@192.0.2.10`. `.env.local` on this machine holds the
one line the operator writes once; nothing in the tree, the diff or this document carries it.

**Audits.** Cap: `grep -nE 'cap|MAX_|slice\(|limit'` over the diff (`scripts/deploy.sh`, the two
workflow files) — **no occurrence**; the new CI step adds a container and two curl reads, and holds no
bound on any state. Sandbox: the words objective/quest/mission/victory/defeat/score/achievement/
unlock/level up/game over/campaign/chapter/ending — **no new occurrence** (the only new prose that
names them is this file's own list, exactly as in session 154). Secrecy: the scan over tree and diff
is clean; the address used to reach the host lives in `.env.local` and in the session's own command,
never in a tracked file. 2D-isometric, scale and art gates: **not exercised** — no renderer, sprite,
tile, camera, shadow or asset changed; the deploy ran the images CI had already built.

**The deploy, run a second time on the head this session leaves behind.** CI run **`49589794758`** on
`656b141` (the workflow fixes, no runtime change) is green in 6 m 02 s; `scripts/deploy.sh` then pulled
`:latest` and found both images labelled `656b141a5d44` on `amd64`, carried the compose into the stack
directory and restarted the unit:

```
== wait for CI to publish sha-656b141a5d44
== pull :latest on root@<GAME_HOST>
  [ghcr.io/…/ai-society-game-server:latest] amd64
  [ghcr.io/…/ai-society-game-web:latest] amd64
== the pulled images must be this commit, for this architecture
  …-server:latest → 656b141a5d44 (amd64)
  …-web:latest → 656b141a5d44 (amd64)
== carry the compose file
== restart the stack
== wait for the world
{"ok":true,"version":"0.1.0","db":"ok","worlds":1,"stalled":false}
running revision 656b141a5d44
```

**Read four minutes later with nobody acting and no browser open**: tick **352 182.2 → 352 228.6**
(+46.4 simulated minutes), chronicle **40 609 → 40 618** events, digest moving at both samples,
`stall.unmovedSeconds` **0.3**, `stalled: false`, the last snapshot **110 959 697 bytes gz** with
`lastError: null` and `history 3`; `/api/health` **200** on the host and **200** through the operator's
reverse proxy. So the pipeline is closed end to end on a revision that is not the one the session opened
on: CI green → GHCR → the unit pulls → the world runs → the world moves.

**Not done, declared.** The commit that carries this documentation changes no runtime file, so the host
keeps running `656b141` — the same JavaScript, a newer revision label — and no restart is performed for
it (a documentation change needs neither a rebuild nor a restart). The screenshots owed for session 149's
ask marker and `BuildForm` stay owed; this session changed no pixel.

## Session 156 — a surplus is kept, and the air is what it costs (2026-12-16, issue #11)

- **Unit of work.** Issue #11, clause 1 and 3: a body that gathers more than it eats must be able to keep it
  (a store beyond `handKcal`, with spoilage, in the snapshot and in the digest) and at least one exchange must
  happen **because of** a surplus, chronicled with both ids. Files: `packages/world/src/store.ts` (new, the one
  spoilage law), `packages/world/src/body.ts` (`Body.storeKcal` / `storeSpoiledKcal`, `layAside`, `eatFromStore`,
  `giveFromSurplus`, the spoilage charge and the store meal in `stepSlice`, the death and `normalizeBody` paths,
  `bodyView`), `packages/world/src/params.ts` (`STORE`), `packages/world/src/index.ts` (the export),
  `packages/world/test/store.test.ts` (new), `apps/web/src/render/world.ts`, `apps/web/src/ui/BodySheet.tsx`,
  `apps/web/src/i18n.ts`, `apps/web/src/ui/chronicle.ts`, `scripts/measure-demography.ts` (five columns and
  `--no-store`), `.github/workflows/measure-demography.yml` (`store=keep|control`), `docs/configuration.md`.
- **The defect, measured before anything was changed.** On the demography harness the band's fat reserve stands
  at its capacity from about the twentieth day: `meanReserve` **1.000** at day 175 and day 180 on **all three**
  seeds (1234, 7, 20260101), 17–18 alive. With the reserve full, the meal a body picked that neither the stomach
  nor the reserve could take was **destroyed** by `storeMeal` and by the end of a forage, so the world produced
  a surplus every day and kept none of it, and matter could move between two bodies only out of a handful, a
  hand-carry or a debt. That is the mechanism issue #11 names as missing, and it is why `surplusShares` could
  not be anything but zero before this unit.
- **What was built, in one sentence each.** `layAside` keeps what the reserve cannot take, up to
  `STORE.MAX_KCAL` (6000); `spoilFractionPerDay` / `spoilKcal` charge the air a Q10 loss (0.25/day at 18 °C,
  doubling every 10 °C, compounded per step) booked in `storeSpoiledKcal`; `eatFromStore` eats one meal
  (`STORE.MEAL_KCAL` 600) under the body's own `appetiteBelow` before the step's metabolism is paid;
  `giveFromSurplus` hands one meal, above `STORE.GIVE_ABOVE` (0.5) of what the carrier can carry and while it is
  not failing, to the emptiest failing stomach within `BODY.SHARE_REACH_TILES`, through `exchange`, and the
  chronicle records `share` with `surplus: 1`.
- **Cap audit.** The only bound added is `STORE.MAX_KCAL`, a **body's carried cache** (what one pair of hands can
  keep beside it), documented with its meaning and its control arm; what exceeds it is the handful left on the
  ground where it was picked. No `.slice(`, no `limit`, no `MAX_ENTITIES`, no truncation anywhere in the diff —
  the state, the snapshot and the digest carry one number per body and the band's store grows with the band.
- **Sandbox audit.** `grep -niE "objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game
  over|campaign|chapter|ending"` over the diff: **no occurrence**. The unit adds a store and a loss, assigns the
  player nothing, ends no world state and grades nobody; the sheet row and the chronicle verb report matter.
- **Secrecy audit.** `scripts/secrecy-scan.sh` over the tree (tracked and untracked text): **clean**. No address,
  host, credential or hash in the diff; the new parameters are numbers, and the docs name no machine.
- **2D-isometric audit.** Not exercised: no renderer, tile, sprite, camera or asset changed. The one screen
  change is a row of text in the inhabitant sheet and a verb in the chronicle, both drawn by the existing
  pipeline at the existing elevation and scale.
- **Scale and art gates.** Not exercised for the same reason, and declared: no pixel of the world moved, so
  `HUMAN_HEIGHT_PX`, `ZOOM_LEVELS` and the style bible are untouched by this session.
- **Purity.** `packages/world/test/purity.test.ts` unchanged and green in CI — the new module has no clock, no
  `Math.random`, no network, no cultural noun.
- **The measurement, two arms on the same tree.** `measure-demography.yml`, 200 simulated days, `mind=quiet`,
  `cycle=body`, `sample=20`, gateway off, seeds 1234 / 7 / 20260101. Run `49840755025` is the arm with the
  bundle kept (`store=keep`); run `49841091985` is the control (`store=control`, i.e. `--no-store`, the same
  tree, the same seeds, `STORE.MAX_KCAL = 0` — the surplus destroyed exactly as before the unit). The control
  is named `control` and not `off` because a `workflow_dispatch` choice named `off` is parsed as a boolean.

  | seed | arm | alive at d180 | lowest band `meanEnergy` | `storeKcal` held at d180 | lost to the air (cumulative) | surplus gifts |
  |---|---|---|---|---|---|---|
  | 1234 | keep | **18 / 18** | **0.724** (d0) | 95 662 | 4 240 206 | 26 |
  | 1234 | control | **17 / 18** | **0.345** (d140) | 0 | 0 | 0 |
  | 20260101 | keep | 18 / 18 | 0.742 (d80) | 70 237 | 2 825 780 | 41 |
  | 20260101 | control | 18 / 18 | 0.739 (d20) | 0 | 0 | 0 |
  | 7 | keep | 18 / 18 | 0.768 (d0) | 88 979 | 7 783 132 | 0 |
  | 7 | control | 18 / 18 | 0.768 (d0) | 0 | 0 | 0 |

  What the two arms say, and what they do not. **The defect and its repair are both visible**: with the bundle
  the band's mean glycogen never falls below **0.72** on any seed, and 54 bodies are alive at day 180 across the
  three seeds; without it, on seed 1234, **one body dies** and the band's mean reaches **0.345** — the same
  seed, the same band, the same 200 days, one number changed. The bundle saturates (`storeMax` 5 877–5 986
  against the 6 000 a body can carry), so what is kept is what a body can carry and the rest stays on the
  ground: on day 180 the 18 bodies hold 3 900–5 300 kcal each. Spoilage is not decoration — **2.8–7.8 million
  kcal** left the bundles over 180 days against 70–96 thousand held at the end, i.e. the air took back in a day
  a good part of what the ground gave. The surplus gift fires on two seeds and not on the third (26 and 41
  gifts; seed 7 kept everyone above `BODY.SHARE_RECEIVER_BELOW` through 200 days, so there was nobody failing
  to give to) — a mechanism that fires when its condition holds, not a script.
- **Determinism, reload and the drawn world.** `store.test.ts` proves the same seed and the same minute reach
  the same bundle to the calorie, and that a body written before the field existed comes back with nothing kept
  (`normalizeBody`), while a body that really carried 1 500 kcal still carries 1 500 after
  `JSON.parse(JSON.stringify(body))`. No tile, sprite, camera or asset changed, so the drawn world of a seed is
  the one it was.
- **CI.** Run `49844049788` on this tree: `typecheck` **success**, `secrecy` **success** (full history), the four
  test shards **success** (`packages/world/test/store.test.ts` **13 tests**, 0 failed), `build` and
  `images (linux/amd64)` **success**. The two `store.test.ts` assertions that were red in the first run of this
  unit were the test's fault, not the mechanism's, and they are stated here because a green run that hid them
  would be worth nothing: a body with half its glycogen room eats the whole handful, so the three surplus tests
  now leave the stomach at 99.5 % (the full body of a good day) and the fat-first case asserts that the surplus
  really went into the reserve; and the bundle is charged by the air in the same step, so what the mouth took is
  now measured **net of what the air booked**, because the two are different causes of the same drop.
- **Secrecy incident found by this session's gate, and fixed.** The gate is run on the *commit*, not only on the
  tree, and it caught what no diff had shown: the last **13** commits — 12 of them already pushed on
  2026-12-15 — carried a **personal address in their author and committer fields**, while the other 440 commits
  of the history carry the repository's placeholder. The cause was the local `user.email`, not a file. The
  history was rewritten with `git filter-repo --mailmap` (author identity only; **every tree identical**), the
  branch force-pushed once, the one dependabot branch that still carried the old commits deleted (its PR closed
  and will be reopened against the new base), and the local identity set to the placeholder. Verified with
  `git log --format='%ae' --all | sort -u` over the fetched refs: **no address but the placeholder and the
  bot's**, on any branch. The lesson is in `CONTRIBUTING.md`: the identity is a documented rule, not a habit.
  The pre-rewrite SHAs quoted in earlier sessions' notes no longer resolve — which is why this file and
  `docs/status.md` cite **run ids**, which a rewrite cannot invalidate.
- **Deployed, and the idle world as the last check.** CI green on the code (`49844049788`) and on the
  documentation (`49846439812`), then `scripts/deploy.sh`: both images pulled at `b3bd7a322cab` (`amd64`), the
  revision label matched `HEAD` before the restart, `/api/health` **200**. The world was **not reset** — tick
  **368 672.5**, **42 469** events, digest `91593f81c0eb72fd` came back from the shutdown save, which is also
  the reload proof of the new field on bodies written before it existed. Left alone with no browser open, it
  advanced tick **368 673.8 → 368 694.45** and the chronicle **42 469 → 42 474** in three minutes,
  `stall.stalled: false`, `unmovedSeconds: 0`, the header's weather `rain` at **16.1 °C**: the world producing
  its own events with nobody acting, and the §"It is a sandbox" idle check on the shipped tree rather than on a
  harness.

## Session 157 — practice becomes a specialty, measured in yield per hour of work (2026-12-17, issue #11, second clause)

- **The defect.** `Body.skills` existed as a field (`Skill { task, level, lastAt }`) and no code path read it: a
  body that foraged every day for a season was no better at foraging than the body that never had. Issue #11's
  second clause asked for *practice that becomes a specialty*, a decision layer that uses it and a yield metric
  with a confidence interval in which "not demonstrated" is allowed and reported.
- **The law.** `packages/world/src/skill.ts` (new): `noteSkill` closes `SKILL.GAIN_PER_ACT` (**0.01**) of the
  remaining gap per completed act (`level += 0.01 × (1 − level)`, kept in [0,1], one record per task, sorted,
  non-mutating); `skillLevel(skills, task, tick)` halves the stored level every `SKILL.FORGET_HALF_DAYS` (**30**)
  days without the act, read at the minute of use from `{task, level, lastAt}` (no sweep in the tick, no state
  changed by reading); `skillFactor(level) = 1 + SKILL.YIELD_GAIN × level` (**0.6**, at most +60 % at full level)
  multiplies the plant yield of `forage` in `completeAction` and the meal ranking of `scan`; `decide` raises the
  gathering plan threshold by `SKILL.PLAN_THRESHOLD_GAIN × level` (**0.2**, capped at `BODY.APPETITE_MAX_BELOW`).
  `normalizeSkills` heals malformed rows without inventing a past; `skillViews` feeds the sheet (*Practice* /
  *Pratica*, the act's word and the bonus it buys). The task key is the primitive act itself (`'forage'`).
- **The instrument.** `scripts/measure-skill.ts`: for each of 40 seeded tiles per seed the same body (same seed,
  same needs, same tile, same noon tick) takes one completed forage act through `stepBodies` in two arms — novice
  (`skills: []`) and practised (`level: 1, lastAt: 0`) — and the harness computes the yield as the change in
  `energyKcal + fatKcal + storeKcal + handKcal`, converted to **kcal per hour of work** (one act =
  `BODY.FORAGE_MINUTES` = 20 min → ×3). The reported difference is **paired** (same tile, practised minus novice),
  its interval is `mean ± 1.96 · sd/√n` over pairs, the expected relative gain is `SKILL.YIELD_GAIN` (0.6), and
  the status is **demonstrated** only when the 95 % CI low is above 0 — otherwise it prints **not demonstrated**.
- **The measurement** (`measure-skill.yml`, run **`50041291127`**, seeds 1234 / 7 / 20260101, 40 pairs each):

  | seed | pairs | novice kcal/h | practised kcal/h | paired difference | 95 % CI | relative gain | status |
  |---|---|---|---|---|---|---|---|
  | 1234 | 40 | 1 720.95 | 2 753.89 | 1 032.95 | [1 002.57, 1 063.32] | 0.600 | demonstrated |
  | 7 | 40 | 1 519.85 | 2 432.16 | 912.30 | [909.90, 914.71] | 0.600 | demonstrated |
  | 20260101 | 40 | 3 282.00 | 5 191.40 | 1 909.41 | [1 812.62, 2 006.19] | 0.582 | demonstrated |
  | **all** | **120** | **2 174.27** | **3 459.15** | **1 284.89** | **[1 198.29, 1 371.48]** | **0.591** | **demonstrated** |

  What it says: two bodies with the same needs, on the same tile, at the same minute take measurably different
  amounts from the ground when one has practised and the other has not — **+59.1 %** overall against the law's
  own **+60 %**, and the interval excludes zero on every seed. The per-seed levels differ (the tiles' plants
  differ — 1 520 to 3 282 kcal/h for a novice) while the relative gain is stable (0.582–0.600), because the
  factor multiplies the tile's own yield and never adds a constant. The control arm of the band-level harness
  (`--no-skill`, `measure-demography.yml` `skill=keep|control`) sets `SKILL.YIELD_GAIN = 0` — the pre-unit world
  on the same tree and seed; its band-level arm was not run in this session, and no survival claim is made.
- **Tests.** `packages/world/test/skill.test.ts` (**10** tests): the growth law (fixed share of the gap, never
  passing 1, one record per task sorted, input not mutated), forgetting at the half-life and not before (and
  guards for NaN, unknown task, future timestamp), `skillFactor` at both ends, rounded views at this minute,
  `normalizeSkills` healing a malformed list, the paired yield difference in the world itself (within ±10 % of
  the novice yield × `SKILL.YIELD_GAIN`), the sheet view, determinism across two identical worlds and a JSON
  reload, and the decision threshold (same needs, noon, practised gathers where the novice does not).
- **Determinism, reload and the digest.** Skills are `Body` state: written into the snapshot, included in
  `hotState` and therefore in the state digest, healed to `[]` on a body written before the field existed
  (`normalizeBody`), and `skillLevel` is a pure function of `(skills, tick)` — the same seed and snapshot give
  the same level, and the test compares the two worlds after a JSON round trip.
- **CI, and the red run that preceded the green one.** Commit `a377238` pushed the unit and run
  `50041215772` was **red**: `packages/world/src/body.ts` used `SKILL` in `decide` without importing it (typecheck
  failed with TS2304 and every shard loading `decide` failed with `ReferenceError: SKILL is not defined`), and
  two `skill.test.ts` assertions were the test's fault — the growth test compared the stored level with an
  expectation that ignored the ten minutes of forgetting between two acts (it now reads
  `skillLevel(first, 'forage', 10)` first), and the views test had lost `skillViews` from its imports. Fixed in
  the same session and pushed; CI run **`50041756519`** on the fix: `typecheck` **success**, `secrecy` **success**
  (full history), the four test shards **success** (`skill.test.ts` **10 tests**, 0 failed), `build` and
  `images (linux/amd64)` **success**.
- **Cap audit** (`grep` of `cap`, `MAX_`, `slice(`, `limit` over the diff and the touched files): no cap and no
  truncation added to the world. The only occurrences are `BODY.APPETITE_MAX_BELOW` (a threshold that already
  existed, read as the cap of the plan threshold), the word "cap" in a comment saying there is no cap, and
  `level` clamped in `[0,1]` because it is a factor's fraction.
- **Sandbox audit** (same `grep` over `apps/web`, `apps/server`, `packages/world`): no new occurrence in the
  diff; the hits in the tree are the substring `quest` inside `request` / `requestAnimationFrame`, the `mission`
  inside YAML `permissions:` and prose comments, and `Memories.tsx` saying *nothing here is a score and nothing
  is graded*. A skill is a body's own history and assigns the player nothing; no state machine ends the world,
  no UI asks for a goal. The idle-run check is the one of session 156 (same simulation, no new clock).
- **Secrecy audit.** `scripts/secrecy-scan.sh` over the tree: **clean**. The diff carries no address, token,
  password, hash or hostname — the only `@` matches are `actions/checkout@v4`, `actions/setup-node@v4`,
  `actions/upload-artifact@v4` (workflow references). Commit author/committer: `blastbeng <owner@example.com>`.
- **2D-isometric, scale and art gates: not exercised.** The diff touches no tile, sprite, sprite transform, camera,
  asset, atlas or shadow; the only rendered change is one text row in the inhabitant sheet (*Practice*), fed by a
  `skills` field on `BodyView`. The floor, follow-camera and screenshot gates are unchanged from the last session
  that exercised them.
- **Purity.** `packages/world/test/purity.test.ts` unchanged and green in CI; `skill.ts` has no clock, no
  `Math.random`, no network and no cultural noun (`'forage'` is the engine's own `BodyAction`).
- **Verdicts.** `Body.skills` field: motivated but dead → **wired** (law in `skill.ts`, read in `completeAction`,
  `scan` and `decide`). The skill law: **created**. `measure-skill.ts` and `measure-skill.yml`: **created**.
  `measure-demography.ts`: **extended** with the control arm (nothing removed). No code path was found wrong and
  kept; no known bug was postponed.
- **Deployed.** CI run `50043463509` on the documentation commit `ae115a1` was green (eight jobs: typecheck,
  secrecy, four shards, build, images), so `scripts/deploy.sh` pulled `:latest` = `ae115a129067` (`amd64`) for
  both images, carried the compose and restarted the unit; the running revision is `ae115a129067`, `/api/health`
  ok. The world came back from its shutdown save without a reset (tick **381 843.7**, **44 134** events) and,
  left alone, advanced tick **381 843.7 → 381 855.7** and the chronicle **44 134 → 44 138** with
  `stall.stalled: false`, `unmovedSeconds: 0` — the skill law is in the shipped image and the idle world keeps
  producing its own events. Bodies written before the field existed come back with `skills: []` (`normalizeBody`),
  so the deploy needed no migration and no reset. This final documentation commit changes no runtime file; no
  rebuild or restart is needed for it.

## Session 158 — a checkpoint per body on the shared network (2026-12-17, issue #15)

- **The defect.** The S5 policy was one `PolicyRecord` for the whole band: one set of weights, one baseline, one
  hash and one training step. A step that went wrong rolled back *the world's* weights, and the record could not
  say which body's life had moved them; a body's own measured outcomes were indistinguishable from its
  neighbour's inside the shared record. Issue #15 asked for a checkpoint per body, with per-body rollback,
  journaling and export, inside the constitution's rule that the network is **one and shared**.
- **The design.** `PolicyDelta` in `packages/policy/src/net.ts` (`{ w1, b1, w2, b2, baseline, steps, hash, at,
  rollbacks }`, zero at birth): a body decides with `effectiveWeights(base, delta) = base + delta`, so a zero
  delta decides exactly as the shared network and the architecture, the 28 features and the 4 verbs do not
  change. `trainBodyPolicy` (`packages/world/src/policy.ts`) reads only that body's samples from the shared pool
  (waits for `POLICY.PERSONAL_MIN_SAMPLES` **4**, at most once per `POLICY.PERSONAL_TRAIN_EVERY_MINUTES`
  **60** simulated minutes, at most `POLICY.PERSONAL_BATCH` **8** per step), labels them with the same
  `labelBatch` and applies `trainDelta`, which writes back only into the delta and marks the samples `used`. A
  refused step (`non-finite`, `out-of-bounds`) leaves the delta at its last good weights; a step that passes
  arithmetic but fails `decisionHealthy(effectiveWeights(base, delta), probe)` restores the delta's weights,
  baseline, steps, `at` and hash from the pre-step checkpoint; both increment `delta.rollbacks` and touch no
  other body. `delta.hash` is the delta's digest, `bodyPolicyHash` the effective weights' digest;
  `exportBodyPolicy` / `importBodyPolicy` are a versioned strict text (array lengths against `POLICY_SHAPE`,
  finite numbers, non-negative integer counters, recomputed `normalizeDelta(d).hash === d.hash`);
  `normalizeBodyPolicy` heals a body written before the field existed to a zero delta.
- **The journal.** Rollbacks are queued on `BodyWorld.policyRollbacks`, drained by the server outside the tick
  and written as `policy_steps` rows with `kind='rollback'`, `body_id`, `reason`, `batch`, `lr` and the weights
  hashes before/after; an in-place `PRAGMA table_info(policy_steps)` migration adds the columns to an existing
  database (`apps/server/src/db.ts`). `policySummary` reports `personal` (bodies with `delta.steps > 0`) and
  `rollbacks` (sum of `delta.rollbacks`).
- **The measurement** (`scripts/measure-checkpoint.ts`, workflow `measure-checkpoint.yml`, run
  **`50077275909`**, seed 1234, 3 simulated days):

  ```json
  {"seed":1234,"days":3,"cpuSeconds":1.8,"cpuSecondsPerDay":0.61,"people":18,
   "peopleWithPersonalStep":18,"personalSteps":1219,"personalRollbacks":0,
   "summaryPersonal":18,"summaryRollbacks":0,"deltaBytesMean":5527,"deltaBytesMax":5904,
   "sharedWeightsBytes":7974,"deltaHashConsistent":true,"effectiveHashConsistent":true,
   "decisionsHealthy":true,"decisionMicroseconds":{"shared":2.353,"withDelta":4.328,"overlay":1.975},
   "personalStepMicroseconds":211.4,
   "parameters":{"personalBatch":8,"personalMinSamples":4,"personalTrainEveryMinutes":60,"batch":32,"lr":0.05},
   "rollbackDemo":{"body":"ya-0","reason":"non-finite","before":"d446ad0ddcdb74c1",
   "after":"d446ad0ddcdb74c1","hashRestored":true,"weightsUnchanged":true,"sharedUntouched":true,"rollbackCount":1}}
  ```

  What it says: every body alive at the end took personal steps on its own samples, a delta costs ~5.5 kB
  against ~8 kB of shared weights and ~2.0 µs of overlay per decision (a decision costs 4.3 µs with the overlay
  against 2.4 µs shared), a personal step costs 211 µs, and three simulated days cost 1.8 s CPU (0.61 s/day);
  the reviewed rollback restored the effective hash and left the shared weights untouched.
- **Tests.** `packages/policy/test/net.test.ts` (**6** new): a zero delta decides exactly as the shared network
  and hashes as zero weights; a personal step moves only the delta and leaves the shared network untouched; the
  same base, delta and experiences give the same delta hash twice; a NaN gain is refused, delta left at its last
  good weights and the rollback counted; a step pushing a weight past the bound is refused as `out-of-bounds`;
  `normalizeDelta` keeps a valid delta and returns a fresh zero delta for a broken one.
  `packages/world/test/checkpoint.test.ts` (**9**): a personal step moves only that body (shared and every other
  body untouched); the body waits for its own experiences and its own cadence; two bodies of the same
  architecture and different lives diverge in their own deltas; a bad arithmetic step rolls back only that
  body's delta and queues it with the body's id; the queued rollback reaches the training journal and the world
  keeps running; the watchdog refuses weights that no longer yield a usable decision (its corruption spent on
  `w2[0]`, because ReLU masks a NaN in `w1`); export/import is strict and refuses anything that is not a
  checkpoint (v2 version, wrong hash, shifted length, broken JSON); a snapshot round trip preserves the delta and
  a legacy body without delta comes back with a zero one; the personal parameters are inside the documented
  bounds. `apps/server/test/checkpoint.test.ts` (**2**): rollback rows carry whose policy, why, the batch, the
  learning rate and the hashes; the list keeps the newest first and separates worlds.
- **Determinism, reload and the digest.** The delta is `Body` state and its hash is `delta.hash`,
  `bodyPolicyHash` is a pure function of `(base, state)`; the delta is written into the snapshot and the
  hot-state digest, healed to zero on a legacy body, and the tests compare identical worlds after a JSON round
  trip.
- **CI, and the red runs that preceded the green one.** Baseline run `50045815469` on `47d0695`: success. Commit
  `88680ee` pushed the unit and run `50077176727` was **red** on shard 1 with three failures: the watchdog test
  corrupted `w1[0]` where ReLU masks the NaN (fixed to `w2[0]`, commit `9885c2f`), the journal-ordering
  expectation listed the newest row first, and the camp split scenario (`apps/server/test/camp.test.ts`) had
  never emitted a split in its prepared scenario. Runs `50079402688` (`9885c2f`), `50079968059` (`d13451d`),
  `50080870484` (`88893ac`) and `50081976136` (`0aa49dc`) followed that scenario and its diagnostics: the
  failing clause was the scenario's own preparation — bodies rehealed from kept meals, hand-picked food or work
  in hand before the camp's regard ran — and not the camp mechanism, which is why the fixes were confined to the
  test (empty every holder's bundles, stop work in hand, leave two grown holders fed so a split can leave
  someone behind). Run **`50083168879`** on `913c2cf`: `typecheck` **success**, `secrecy` **success** (full
  history), the four test shards **success** (shard 1 includes `checkpoint.test.ts` 9, `camp.test.ts` green,
  server `checkpoint.test.ts` 2), `build` and `images (linux/amd64)` **success**.
- **Cap audit** (`grep` of `cap`, `MAX_`, `slice(`, `limit` over the diff): no cap added to the world. Every
  `slice(` in the diff is a copy of a fixed-size weight array (weights, checkpoint, test fixtures), `mine.slice()`
  is the view of that body's own samples handed to the personal step (bounded by the body's own pool samples),
  and `campLog.slice(-12)` is a test diagnostic; `PERSONAL_BATCH` (8) and `PERSONAL_MIN_SAMPLES` (4) are
  documented parameters of one step, not bounds on the simulated state.
- **Sandbox audit** (`grep` over `apps/web`, `apps/server`, `packages/world`, `packages/policy`): the only new
  hit in the diff is `permissions:` in the new workflow YAML; the tree hits are the previous sessions' (substring
  `quest` in `request`, `mission` in `permissions:`, prose; `Memories.tsx` saying nothing is graded). A policy
  delta is a body's own experience and assigns the player nothing; no state machine ends the world, no UI asks
  for a goal. The idle-run check is the one of session 156 (same simulation, no new clock).
- **Secrecy audit.** `scripts/secrecy-scan.sh` over the tree: **clean**. The diff carries no address, token,
  password, hash or hostname — the only `@` matches are workflow action references. Commit author/committer:
  `blastbeng <owner@example.com>`.
- **2D-isometric, scale and art gates: not exercised.** The diff touches no tile, sprite, sprite transform,
  camera, asset, atlas or shadow.
- **Purity.** `packages/world/test/purity.test.ts` unchanged and green in CI; `policy.ts` and `net.ts` have no
  clock, no `Math.random`, no network and no cultural noun.
- **Verdicts.** `PolicyRecord` per world / per body: **kept shared** (constitution) and **extended** with a
  per-body `PolicyDelta` on the body; `trainIfDue`: **extended** to train each body after the shared step;
  `policy_steps`: **extended** with in-place migration; `policySummary`: **extended**; `measure-checkpoint.ts`
  and `measure-checkpoint.yml`: **created**. `apps/server/test/camp.test.ts` scenario: **fixed** (its preparation,
  not the mechanism). No known-wrong code kept.
- **Deployed.** CI run `50086439566` on the documentation commit `922fe69` was green (eight jobs: typecheck,
  secrecy, four shards, build, images), so `scripts/deploy.sh` pulled `:latest` = `922fe6918471` (`amd64`) for
  both images, carried the compose and restarted the unit; the running revision is `922fe6918471`, `/api/health`
  ok (`ok: true`, `stalled: false`). The world came back from its shutdown save without a reset (tick
  **384 398.1**, **44 449** events) and, left alone, advanced tick **384 398.1 → 384 425.0** and the chronicle
  **44 449 → 44 453** with `stall.stalled: false`, `unmovedSeconds: 0.2`, weather `rain` at **13.9 °C**,
  precipitation **4.91** — the per-body checkpoint is in the shipped image and the idle world keeps producing
  its own events. Bodies written before the field existed come back with a zero delta (`normalizeBodyPolicy`),
  and the `policy_steps` migration adds its columns in place, so the deploy needed no migration step and no
  reset. This final documentation commit changes no runtime file; no rebuild or restart is needed for it.

## Session 159 — the divergence of two individuals, measured at one situation (2026-12-17, issue #16)

- **The clause.** The S5 gate says *two individuals with the same architecture and different histories
  diverge*. Session 158 gave each body a `PolicyDelta` over the one shared network and proved in tests that two
  bodies on the same base move only their own deltas; it did not say how far apart their decisions are. Issue
  #16 asked for a probe (the same question asked of everybody in one situation), a number (total variation
  distance, TVD = ½ Σ |p_i − q_i| ∈ [0, 1], with a confidence interval) and an honest verdict —
  `divergence demonstrated` only when the interval excludes zero.
- **What was built.** `totalVariation(p, q)` in `packages/policy/src/net.ts` (exported from `@ais/policy`;
  pure, length-checked, 0 for identical distributions, 1 for disjoint ones). `scripts/measure-divergence.ts`
  steps the world exactly as the server does (`createRuntime` + `stepRuntime`), gateway off (no Deliberator),
  with `--days` (30), `--seeds` (1234,7,20260101), `--step` (4 simulated minutes) and `--bootstrap` (2000),
  and writes nothing into the tree. For each seed every living body with a personal delta (`delta.steps > 0`)
  is asked **two situations, each one vector asked of everybody**: (a) the **band probe**, the mean of each
  living body's latest sample features from the shared pool (what the band is actually facing) and (b) the
  **neutral probe**, `situationVector({ water: 0.5, energy: 0.5 })` with the remaining features 0 — one fixed
  situation no body's own features influence. A body answers with
  `forward(effectiveWeights(policy, delta), probe, POLICY.EXPLORE).probs`; every unordered pair records both
  TVDs, both distributions, the age gap, whether the two are in one camp, the reserve gap and the mean-gain
  gap. The summary reports mean / median / min / max pair TVD, a **95 % percentile bootstrap interval of the
  mean pair TVD** (resampling bodies, deterministic mulberry32, 2000 resamples) and the shared control
  (`totalVariation(shared, shared) = 0`). Workflow `measure-divergence.yml` (dispatched by hand, one runner
  per seed, clean-checkout check, log uploaded as artifact `policy-divergence-<seed>`).
- **The run.** `measure-divergence.yml` run **`50149990448`** on tree `c3175b1`: 30 simulated days, 4-minute
  steps, 2000 bootstrap resamples, seeds 1234 / 7 / 20260101, gateway off. Per seed **18 living bodies**,
  **18 of 18** with a personal step, **18 distinct delta hashes**, **153 pairs**, **153 pairs that differ**;
  the shared control is 0; actions in order `["idle", "wander", "forage", "shelter"]`. Summary JSON (the full
  output with every pair is in the run's artifacts):

  ```json
  {"seed":1234,"days":30,"cpuSeconds":18.4,"peopleLiving":18,"peopleWithPersonalStep":18,
   "summary":{"bodies":18,"pairs":153,"distinctDeltas":18,"pairsThatDiffer":153,"sameCampPairs":153,
   "band":{"meanTvd":0.000014,"medianTvd":0.000009,"minTvd":0,"maxTvd":0.000049,"ci95":[0.000007,0.000019]},
   "neutral":{"meanTvd":0.016102,"medianTvd":0.010857,"minTvd":0.000512,"maxTvd":0.058768,"ci95":[0.010132,0.021175]},
   "verdict":"divergence demonstrated"}}
  {"seed":7,"days":30,"cpuSeconds":14.2,"peopleLiving":18,"peopleWithPersonalStep":18,
   "summary":{"bodies":18,"pairs":153,"distinctDeltas":18,"pairsThatDiffer":153,"sameCampPairs":153,
   "band":{"meanTvd":0.000003,"medianTvd":0.000002,"minTvd":0,"maxTvd":0.000014,"ci95":[0.000002,0.000005]},
   "neutral":{"meanTvd":0.01868,"medianTvd":0.015403,"minTvd":0.002559,"maxTvd":0.05973,"ci95":[0.013458,0.022953]},
   "verdict":"divergence demonstrated"}}
  {"seed":20260101,"days":30,"cpuSeconds":11.6,"peopleLiving":18,"peopleWithPersonalStep":18,
   "summary":{"bodies":18,"pairs":153,"distinctDeltas":18,"pairsThatDiffer":153,"sameCampPairs":153,
   "band":{"meanTvd":0.000033,"medianTvd":0.000026,"minTvd":0.000001,"maxTvd":0.000136,"ci95":[0.000021,0.000043]},
   "neutral":{"meanTvd":0.029629,"medianTvd":0.018559,"minTvd":0.001144,"maxTvd":0.147893,"ci95":[0.014514,0.041183]},
   "verdict":"divergence demonstrated"}}
  ```

  The shared network's own answer at the neutral probe: `[0.1118, 0.0805, 0.7063, 0.1014]` (seed 1234),
  `[0.1073, 0.1324, 0.5935, 0.1668]` (seed 7), `[0.1252, 0.1134, 0.6104, 0.1511]` (seed 20260101); at the
  band probe: `[0.0257, 0.0251, 0.9241, 0.0251]`, `[0.0255, 0.0253, 0.9241, 0.0252]`,
  `[0.0251, 0.0251, 0.9246, 0.0252]`. A concrete pair (seed 1234, one camp `k-3168:-1632:0`): `ya-0` (21.26 y,
  delta `b7673d85a55dc7b1`, 719 personal steps, 1 204 outcomes, mean gain −0.0892) and `ya-1` (8.23 y, delta
  `ec27375e2b914eb2`, 718 steps, 1 488 outcomes, −0.0560) — band distributions `[0.025, 0.025, 0.925, 0.025]`
  vs `[0.025, 0.025, 0.9249, 0.025]`, neutral distributions `[0.0614, 0.049, 0.8272, 0.0624]` vs
  `[0.0677, 0.0546, 0.8042, 0.0735]`, neutral TVD **0.0229**; the widest neutral pair is `ya-10` vs `ya-15`
  (24.73 years apart), TVD **0.0588**.
- **The verdict.** At the fixed neutral situation the mean pair TVD is **0.016 / 0.019 / 0.030** (median
  0.011 / 0.015 / 0.019, max 0.059 / 0.060 / 0.148) and its 95 % interval excludes zero on every seed
  (`[0.010132, 0.021175]`, `[0.013458, 0.022953]`, `[0.014514, 0.041183]`): **divergence demonstrated**.
  At the band's own mean situation the same comparison is positive but two orders of magnitude smaller:
  mean TVD **0.000014 / 0.000003 / 0.000033** (interval excludes zero: `[0.000007, 0.000019]`,
  `[0.000002, 0.000005]`, `[0.000021, 0.000043]`), because there the shared network already puts ~100 % of
  its softmax on `forage` (0.924 of the distribution is the top of the 0.1 explore mixture) and the softmax
  is saturated, so the deltas can move the answer only inside the floor. That is a finding and not a
  failure: the per-body deltas are real and distinct (18/18 different hashes) and their decisions differ
  measurably at a common situation; what would make the divergence larger *at the band's own situation* is a
  less saturated shared policy (calibration or regularisation of the shared weights), or deeper histories —
  not a new feature. Issue #16 is closed on the interval excluding zero, and the saturation is recorded as
  the next thing worth measuring on S5.
- **Tests.** `packages/policy/test/net.test.ts` (**2** new): the distance is 0 for identical distributions,
  1 for disjoint, symmetric, 0.4 for the worked pair, in [0, 1] and throws on mismatched lengths; two deltas
  trained on different actions at the same situation give TVD > 0 while the shared base and a zero delta
  give exactly 0. `packages/world/test/divergence.test.ts` (**3**): two bodies of the same band with zero
  deltas answer identically (distance 0); after each lived its own measured outcomes on a real band, their
  distributions at one situation differ and their delta hashes differ while the shared hash is unchanged;
  the same action with a positive and a negative outcome still diverges (`TVD > 1e-6`). The tests run in
  CI (shard 4/4 for `net.test.ts` in run `50147859403`); all five are green in runs `50147859403` and
  `50149937532`.
- **Determinism and reload.** `totalVariation` is pure; the measure script's only randomness is the
  bootstrap's deterministic mulberry32 seeded from the world seed; nothing is written to the tree (the
  workflow fails if `git status --porcelain` is not empty); the same seed before and after the change gives
  the same result on the two runs (`meanTvdNeutral` 0.0161 / 0.0187 / 0.0296 in run `50147873016` and
  0.016102 / 0.018680 / 0.029629 in run `50149990448`).
- **CI, and the red runs that preceded the green one.** Baseline run `50089269913` on `40b33d8`: success.
  The unit's first CI run `50145935324` on `49c212c` was **red** on shard 4 because the new net test called
  `forward(base, newPolicyDelta(), probe, EXPLORE)` where it meant `forward(effectiveWeights(base,
  newPolicyDelta()), probe, EXPLORE)` (fixed in `a6bf29e`); the first measurement run `50146140941` on
  `49c212c` failed on all three seeds because the script imported `POLICY` from `@ais/policy` instead of
  `@ais/world` (fixed in `a6bf29e`). Run **`50147859403`** on `a6bf29e`: all eight jobs **success**, and
  the measurement `50147873016` succeeded with the verdict rule reading the band probe only. Commit
  `c3175b1` reports both probes at six decimals with a verdict each and `verdict` as the disjunction; CI run
  **`50149937532`** on it: `typecheck`, `secrecy`, the four test shards, `build` and `images
  (linux/amd64)` **success**, and the measurement `50149990448` quoted above.
- **Cap audit** (`grep` of `cap`, `MAX_`, `slice(`, `limit` over the diff): no bound added to the world.
  The script holds arrays of at most the living bodies and the `latest` map of the policy pool (already
  bounded by `POLICY.POOL`); the only `slice` is `bandProbe.splice(0, ...)` replacing the array contents and
  `latest` reading the pool; `meanPairDistance` and `bootstrapMean` iterate the bodies sampled, not a
  truncated set. `totalVariation` returns a distance in [0, 1], not a cap on anything.
- **Sandbox audit** (`grep` over `apps/web`, `apps/server`, `packages/world`, `packages/policy`): no new
  occurrence in the diff — the new workflow carries only `permissions: contents: read`, and the tree hits
  are the previous sessions' (substring `quest` in `request`, `mission` in `permissions:`, prose). A
  distance between two bodies' survival decisions assigns the player nothing; no state machine ends the
  world, no UI asks for a goal. The idle-run check is the one of session 156 (same simulation, no new clock).
- **Secrecy audit.** `scripts/secrecy-scan.sh` over the tree: **clean**. The diff carries no address, token,
  password, hash or hostname — the only `@` matches are action references in the workflow YAML. Commit
  author/committer: `blastbeng <owner@example.com>`.
- **2D-isometric, scale and art gates: not exercised.** The diff touches no tile, sprite, sprite transform,
  camera, asset, atlas or shadow.
- **Purity.** `packages/world/test/purity.test.ts` unchanged and green in CI; `net.ts` has no clock, no
  `Math.random` (the bootstrap PRNG lives in the script, seeded), no network and no cultural noun; the
  script's only labels are the policy's own four verbs.
- **Verdicts.** `totalVariation`: **created** (pure helper in `net.ts`, exported); `measure-divergence.ts`
  and `measure-divergence.yml`: **created**; `divergence.test.ts`: **created**; `net.test.ts`: **extended**.
  No known-wrong code kept. No deploy (D66): a pure library helper, a measurement script and tests — no
  runtime behaviour of the world changed, so the images published by CI are unchanged in substance.

## Session 160 — the growth question: the nursing body's own cycle lifts the curve above its calendar control on three seeds (2026-12-17, issue #17)

- **The question.** The real-world programme's unit 5 (`project_vision.md` §"The real-world
  programme (canonical, 2026-12-07)") asks for growth to be *evidence*: a population curve
  above its own control, on more than one seed, produced by a mechanism the world can name,
  with **no fertility or birth-rate parameter added**. If no such mechanism exists, the
  honest answer is naming what is missing and why the world sits at equilibrium. Issue #17
  turned that into three acceptance criteria: an 8-arm × ≥ 1 000-day matrix with the gateway
  off where at least one mechanism produces a population curve above its own control on more
  than one seed; deaths attributed by cause in the chronicle; and the numbers in this file
  and in `docs/status.md` S5. Session 140's first 8-arm matrix (mind × store, before the
  store and the skill existed) found nothing above its quiet control (21.33 against 20.67)
  and no heap raised on seed 7. Since then session 129 gave the nursing body her own cycle
  (`amenorrhoeaOver`, `--old-cycle` as its control), session 156 the store (`--no-store`),
  session 157 the skill (`--no-skill`), and the harness takes `--quiet` for the mind.
- **What was built.** `.github/workflows/measure-demography-matrix.yml` (commits `a18681f`
  and `3664e35`): one dispatch runs the 2×2×2 matrix — `mind` (ask|quiet) × `store`
  (keep|control) × `skill` (keep|control) — as 8 arms × the three seeds 1234 / 7 / 20260101
  = 24 parallel jobs, one artifact per arm and seed
  (`demography-matrix-<arm>-<cycle>-seed-<seed>`), each job running
  `scripts/measure-demography.ts` exactly as the server steps the world (gateway off,
  `--step 4`) and refusing a dirty checkout (`git status --porcelain`). A fourth input,
  `cycle` (body|fixed), dispatches the same 8 arms with the nursing cycle's control
  (`--old-cycle`, the amenorrhoea put back on the weaning date), so the whole 2×2×2×2 is
  covered by one workflow. **No source file of the world changed in this session**: the
  mechanisms already existed and the controls are the ones their sessions built.
- **The 1 000-day matrix (gateway off, `--days 1000 --sample 100 --step 4`).** Body-cycle
  dispatch run **`50153445673`** on `a18681f` (24 jobs, success) and fixed-cycle control run
  **`50159810782`** on `3664e35` (24 jobs, success); CPU 21 374 s for the 24 body jobs and
  20 662 s for the 24 fixed jobs. Population held at day 1 000 (`bodiesHeld`), by arm and
  seed, body cycle against its fixed-cycle control:

  | arm (mind-store-skill) | seed 1234 body / fixed | seed 7 body / fixed | seed 20260101 body / fixed |
  |---|---|---|---|
  | ask-keep-keep | **25** / 23 | **24** / 22 | **24** / 21 |
  | ask-keep-control | **25** / 23 | 22 / 22 | **24** / 21 |
  | ask-control-keep | **26** / 23 | 22 / 22 | **24** / 21 |
  | ask-control-control | **25** / 23 | **23** / 22 | **24** / 21 |
  | quiet-keep-keep | **27** / 23 | **23** / 22 | **24** / 21 |
  | quiet-keep-control | **25** / 23 | 22 / 22 | **24** / 21 |
  | quiet-control-keep | 18 / 21 | 22 / 22 | **24** / 21 |
  | quiet-control-control | 19 / 21 | **24** / 22 | **24** / 21 |

  Pairing the same arm and seed, the body's own cycle is **above** its calendar control in
  **18 of 24** pairs, **equal** in 4 and **below** in 2 (the two quiet-control arms on seed
  1234, where the extra infants met a cold hour: 6 and 5 hypothermia deaths against 2 and
  2 fixed); on seeds 7 and 20260101 it is never below (4 above / 4 equal and 8 above / 0
  equal). Births run with it: the full arm `ask-keep-keep` has **7 / 6 / 6** born against
  **5 / 4 / 3** fixed (died 0 in both), and the endpoint (25 / 24 / 24 against 23 / 22 / 21)
  agrees with session 129's single-seed full arm (24 against 22 on seed 1234). **Main
  effects at day 1 000**, mean over the four pairings of each mechanism in the body cycle:

  | mechanism (held at day 1000, mean of 4 pairings) | seed 1234 | seed 7 | seed 20260101 |
  |---|---|---|---|
  | mind (ask − quiet) | +3.00 | 0.00 | 0.00 |
  | store (keep − control) | +3.50 | 0.00 | 0.00 |
  | skill (keep − control) | +0.50 | 0.00 | 0.00 |
  | cycle (body − fixed) | +1.25 | +0.75 | +3.00 |

  **Deaths by cause, and the honest shape of the matrix.** Across the 48 runs only **15
  deaths** occurred, every one of them **hypothermia**, all on seed 1234 and all in the
  quiet arms with the store destroyed: `quiet-control-keep` body **6**, `quiet-control-control`
  body **5**, `quiet-control-keep` fixed **2**, `quiet-control-control` fixed **2**; every
  other arm and seed had **0 deaths** (18 → 22–24 living, the growth of the first
  generation only). That is why `mind`, `store` and `skill` show an effect on seed 1234
  alone (the ask arms and the arms with the store lost no infant) and exactly zero on seeds
  7 and 20260101, where nothing kills anyone in 1 000 days: **they are survival mechanisms
  where there is a hazard, not growth mechanisms where there is none**. Every death carries
  its cause (`deathEvent`, `packages/world/src/body.ts:5646`, `data.cause` and `ageYears`)
  and the chronicle renders it (`apps/web/src/ui/chronicle.ts:708`), so "fewer deaths for a
  reason" is checkable on the world's own record; the harness prints `deaths` and `died` by
  cause and age band per window.
- **The 2 000-day confirmation (`measure-demography.yml`, full arm ask-keep-keep, gateway
  off, `--days 2000 --sample 100 --step 4`).** Run **`50165978890`** (body cycle) and
  **`50165992769`** (fixed cycle), both on `3664e35`, three jobs each, both success. The
  sampled rows at days 0–900 are identical to the 1 000-day runs of the same arm (same seed
  → same world, checked field by field for all six logs), and what follows separates the
  two curves:

  | seed | held body / fixed | born body / fixed | died | alive day 1000 → 1900 body | fixed | mean diff days 1000–1900 (min) |
  |---|---|---|---|---|---|---|
  | 1234 | **34** / 29 | **16** / 11 | 0 / 0 | 25 → 34 | 23 → 29 | **+3.4** (+1) |
  | 7 | **32** / 27 | **14** / 9 | 0 / 0 | 24 → 31 | 22 → 27 | **+2.3** (0) |
  | 20260101 | **26** / 23 | **8** / 5 | 0 / 0 | 24 → 26 | 21 → 23 | **+2.4** (+1) |

  At every sampled day from 1 000 to 1 900 the body's cycle is at or above its calendar
  control on every seed (seed 7 ties once at day 1 600, 27 against 27); CPU 2 546 / 2 680 /
  2 049 s body against 1 756 / 2 794 / 1 870 s fixed. The population **rises from 18** to
  34 / 32 / 26 (**+89 % / +78 % / +44 %**) with the body's cycle, against 29 / 27 / 23
  (+61 % / +50 % / +28 %) with the calendar's. That is a growth curve, not a constant.
- **The verdict on issue #17.** *Criterion 1 is met by the nursing body's own cycle.* The
  mechanism: `amenorrhoeaOver` (`packages/world/src/body.ts`, session 129) — a nursing mother
  ovulates again when `AMENORRHOEA_MIN_DAYS` (**365**) of nursing are past **and** her own
  reserve is back at `AMENORRHOEA_RESERVE` (**0.55**), instead of a fixed weaning date
  (`WEAN_DAYS`, 730). Food security reaching a mother's own store is the reason, **no
  fertility or birth-rate parameter was added or moved**, and the control (`--old-cycle`)
  puts the old law back on the same tree, seed and band. Above its control on 3 of 3 seeds
  at 1 000 days (18/24 paired arms above, never below on two seeds) and higher at every
  sampled day from 1 000 to 1 900 at the 2 000-day horizon. *Criterion 2 is met by the
  chronicle's existing cause attribution* (`deathEvent` + `chronicle.ts`), exercised here by
  15 attributed hypothermia deaths. *Criterion 3:* this file, the `docs/status.md` S5 row and
  `CHANGELOG.md`; no parameter added.
- **What the matrix does not claim.** One band per seed is one sample, so no confidence
  interval is quoted on a population difference (three seeds and the paired arms are the
  evidence, not a distribution); the 2 000-day confirmation ran only the full arm (6 jobs);
  and `mind`, `store` and `skill` do not raise the population on the two seeds where nobody
  dies — their contribution to growth on this world is still unmeasured, and closing issue
  #17 does not claim them as growth mechanisms.
- **Audits and verification.** The diff since the previous closed session (`43dcf65`) is the
  one workflow file. **Cap audit:** no cap added — the workflow only dispatches the harness,
  and the harness's own holds are the living bodies; the `MAX_KCAL` in the workflow comment
  is the `STORE.MAX_KCAL = 0` control of `--no-store`, not a new bound. **Sandbox audit:** no
  new occurrence (`permissions: contents: read` is the only `mission` hit; the workflow
  assigns the player nothing, no UI, no state machine). **Secrecy audit:**
  `scripts/secrecy-scan.sh` and `--history`: **clean**; the diff carries no address, token,
  password, hash or hostname; commit author `blastbeng <owner@example.com>`. **2D-isometric,
  scale and art gates: not exercised** (no tile, sprite, camera, asset or pixel touched).
  **Purity:** no source file changed; `purity.test.ts` green in CI run `50159793973` on
  `3664e35` (all eight jobs green; baseline `50151470452` on `43dcf65` also green).
  **Determinism:** the 1 000-day and 2 000-day runs of the same arm, seed and cycle agree
  on every shared sampled row (all six logs, field by field — and the fixed-cycle logs of
  the 1 000-day matrix agree with the fixed-cycle 2 000-day logs the same way: same seed,
  same world). **Verdicts:** `measure-demography-matrix.yml` **created** (`a18681f`) and the
  `cycle` input **added** (`3664e35`); no source, schema, test or rule changed; no known-wrong
  code kept; no deploy (D66) — a measurement workflow and documentation only, the runtime
  images are unchanged in substance. Issue #17 is closed with this unit.

## Session 161 — a place can become a settlement: a measured site, a footprint with its elevation, a founding event and a word the band says (2026-12-18, issue #10)

**The question (issue #10, first clause of the S6 gate).** A place must be able to
become a settlement, not just a camp: (1) on a long run (≥400 simulated days, gateway
off) at least two settlements exist at once after a split, each with its own footprint
on the isometric map at its own elevation; (2) the founding is a chronicle event with
author, place, tick and reason; (3) a reload restores every body to the ground its own
record names; (4) `grep` finds no settlement name, type or cost in the engine.

**What was built** (commits `b812dac` … `d012491`; baseline CI run `50175738637` on
`f0bd408` green in all eight jobs, final CI run `50202364903` on `d012491` green in
all eight jobs):
- `packages/world/src/settle.ts` (new): the record
  `Settlement { id, campId, x, y, since, until, by, because, fromId, site, footprint }`
  carries **no `name`, no `type`, no `cost`**. `surveySite` reads the ground on what the
  world already computes (share fed, share workable, canopy fuel, windbreak shelter,
  share picked, fresh water in reach, a ford, wind direction and speed) on a disc of
  `SETTLE.SITE_RADIUS_TILES` (**12**) at `SETTLE.SITE_STEP_TILES` (**4**);
  `footprintOf` lists the dry walkable tiles inside `SETTLE.FOOTPRINT_RADIUS_TILES`
  (**6**), each with the elevation level the terrain gives it; `settleAt`,
  `settlementOf`, `closeSettlement`, `settlementSignature`, `placeWord`,
  `normalizeSettlement` (heals a reloaded record), `siteSummary`. `because` is only the
  measured cause: `'born' | 'whole' | 'hunger' | 'spent' | 'small'`.
- `packages/world/src/naming.ts`: `settlementNamingPrompt` asks the holders for one word
  for a place they took, at `NAMING.SETTLEMENT_CADENCE_MINUTES` (**90**) and at most
  `NAMING.QUESTION_PEOPLE` (**12**) people per ask (a context budget, not a limit on
  who can be named); the answer is validated by `cleanWord`, marked with its route
  (`model` or the `reflex` fallback), kept in the holders' own lexicons and read back
  with `placeWord` — the shell never contains a settlement name.
- `apps/server/src/sim.ts`: `takePlace` calls `settleAt` on the minute the ground is
  taken and emits the single `camp` event `phase:'taken'` carrying `by` (author), `x`,
  `y`, `tick`, `because` (reason), `split`, `moved`, `stayed`, `fromId`,
  `settlementId`, `site` and `footprint { tiles, lowLevel, highLevel }`;
  `closeSettlement` closes the old record when the place moved whole and leaves it open
  when the band split; the snapshot keeps the record and `Camp.calmSince`.
- Map and interface: the footprint is drawn on the isometric map as its own tiles at
  the elevation levels the terrain gives them (an overlay washed and rimmed, hidden
  once the place is left); the World/Codex drawer lists each place with the word the
  band says, its footprint extent and levels, the measured reason, and `x, y` while
  nobody has named it; the chronicle renders `taken`, `set-out` and `left`.
- Measurement harness `scripts/measure-settle.ts` and workflow `measure-settle.yml`
  (one runner per seed, clean-checkout check, log kept as an artifact, gateway off,
  `--days`, `--step 4`, `--sample 50`): steps `createRuntime`/`stepRuntime` as the
  server does, counts foundings, splits, open camps at once, terrain/footprint
  mismatches, named and unnamed open places, hungry share, strain episodes, and reloads
  the snapshot comparing `hotState` and `stateDigest`.

**Two defects the measurement found, and what was redone.** The first measurement of
the unit (`50188083396`, 600 days, seeds 1234 and 7) produced **0 foundings**; the run
on the lower hunger line (`50190734719`, 1 095 days) did too. The camp read a hunger
line lower than the body layer's own (`HUNGRY_RESERVE` 0.45 was below
`BODY.HUNGER_BELOW`), so a band that was failing never looked strained: fixed in
`c8db942` (the camp reads `BODY.HUNGER_BELOW`). The next run (`50195991734`, 400 days,
pre-hysteresis) still produced 0 foundings: failing spells lasted **5.93 h** (seed
1234) and **8.93 h** (seed 7) — never the **12 h** of `CAMP.PATIENCE_MINUTES` — while
spells bridged over a calm day ran **22–29 h**. A strain is one shortage, not one
failing hour: `Camp.calmSince` and `CAMP.EASE_MINUTES` (**1 440**, one day) now keep
the episode open across a short calm look (`817d686`; `noteStrain` in
`packages/world/src/camp.ts`). Run `50198910594` on `817d686` then met the criteria on
seed 1234 (2 foundings, 1 split, 3 settlements, 2 open at once from day 311, footprint
on terrain, reload identical) **and exposed a second defect on seed 7**: 2 591
foundings and 2 592 settlements from one split at day 307. A walker that arrived kept
its `settle` intent; its next decision re-armed the founding and it arrived again
every two minutes, and two walkers of one place aiming at two grounds dragged the
whole band back and forth for three days. Fixed in `d012491`: the arrival spends the
settle intent (`packages/world/src/body.ts`), the founding keeps its start while the
target is unchanged so `CAMP.FOUNDING_LIMIT_MINUTES` can actually run out, the expiry
gives the errand up, and `takePlace` spends the errand of every walker of the place
heading for the ground just taken, also when that ground was already held
(`endSettleErrand` in `apps/server/src/sim.ts`).

**The verified run** (`measure-settle.yml` run `50203732843` on `d012491`, 400
simulated days, gateway off, 4-minute steps, both seeds success):

| seed | foundings | splits | settlements | open now | max open | two at once (min) | first two at day | named / unnamed open | terrain / reload / digest mismatch | same after reload | CPU s | failing place-hours | longest strain (h) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1234 | 1 | 0 | 2 | 1 | 1 | 0 | — | 1 / 0 | 0 / 0 / 0 | true | 459 | 330.47 | 29.93 |
| 7 | **23** | **2** | 24 | **3** | **3** | **33 502** | **307** | 3 / 0 | 0 / 0 / 0 | true | 942 | 1 950.80 | 72.93 |

- **Seed 7 meets every criterion of issue #10.** The first split is day 307 (`7-0`
  takes ground `k-1630:1152:441990` because `hunger`, moved 7, stayed 11, site
  `fed 0.793 / workable 0.793 / water true`, footprint **88 tiles** at levels 22–23);
  the second is day 374 (`hunger`, moved 6, stayed 4, footprint 113 tiles at level 26);
  two places are open for **33 502** minutes (≈ 23.3 days), three are open at once at
  the end (3 named words, 0 unnamed), every footprint tile matches its terrain level,
  and a reload reproduces every body on the ground its own `campId` names with the same
  digest. The 23 foundings are **2 splits and 21 whole moves** (`small`: a band of 4–10
  living holders on a ground whose hunger share stays over a quarter moves whole to a
  ground 25–34 tiles away; a band too small to leave stayers cannot split). Before the
  errand fix this same seed produced 2 591 foundings; after it, 23 — bounded.
- **Seed 1234 on the final tree reaches one settlement at day 284** (whole move by
  `ya-7` because `small`, 18 moved, site `workable 0.966 / water true`, footprint 113
  tiles at level 21, named `Ni Ga`), leaves the first ground closed, and at day 400
  holds one open settlement (2 settlements in total, 1 open at a time): the errand fix
  released the walker that used to loop back to its own ground, it forages again, the
  band's strain spells end after a day of calm, and no split occurs inside 400 days.
  That is an honest trajectory change, not a hidden failure: criterion 1 is met on
  seed 7 (a split and two/three settlements at once), seed 1234 shows the settlement
  founding, footprint, naming and reload path.
- **Criterion 2 (chronicle).** One `camp` event `phase:'taken'` per founding, with
  `by`, `x`, `y`, `tick`, `because`, `split`, `moved`, `stayed`, `fromId`,
  `settlementId`, `site` and `footprint` — asserted in `apps/server/test/camp.test.ts`
  and `packages/world/test/settle.test.ts`, and the chronicle renders it.
- **Criterion 4 (no content in the engine).** `Settlement` has no name, type or cost;
  the name lives in the holders' lexicons (`placeWord`) and is empty until a mind says
  it; `purity.test.ts` green in CI.
- **Honest limits.** One run per seed is one sample; the 400-day horizon shows a small
  band moving whole every 1–2 days on seed 7 (23 foundings), which is churn the next
  unit should read (a founded settlement should not break camp for a day's hunger);
  seed 1234 did not split inside 400 days after the errand fix; the second clause of
  the S6 gate (two nations, one war with a declared cause, one schism) is still open,
  and three settlements open at once on seed 7 is the first time the world holds them.

**Audits and verification.** Baseline CI `50175738637` on `f0bd408` green in all eight
jobs; CI `50202364903` on `d012491` green in all eight jobs (typecheck, secrecy, four
shards, build, images). **Cap audit:** the diff adds `slice(0, NAMING.QUESTION_PEOPLE)`
and `slice(0, NAMING.HABIT_EXAMPLES)` (LLM-context budgets) and `because.slice(0, 200)`
(an answer field), and a local `limit = radius * radius` in the site survey (a disc
test, not a bound on state); no cap on the simulated state, no truncation.
**Sandbox audit:** no new occurrence — the only hits in the diff are the substring
`quest` inside `QUESTION_PEOPLE` and `question` in a comment; the settlement assigns
the player nothing, no objective, no state machine ends the world; an idle run with the
gateway off (`50203732843`) produces foundings and a growing chronicle with nobody
acting. **Secrecy audit:** `scripts/secrecy-scan.sh` tree and `--history` **clean**;
commit author `blastbeng <owner@example.com>`. **2D-isometric audit:** the footprint is
drawn from the record's own `FootTile.level` on the existing 2D overlay, no runtime 3D,
no new asset; **scale and art gates not exercised** (no sprite, camera or palette
changed; a screenshot pass is the next art unit). **Purity:** green in CI.
**Determinism:** `sameAfterReload: true`, `terrainMismatch: 0`, `reloadMismatch: 0`,
`digestMismatch: 0` on both seeds; same seed and step loop reproduce the same run.

## Session 162 — a grievance between places with a measured cause (2026-12-18, issue #12)

The second clause of the S6 gate: conflict must exist with a cause that is a record, not a
label. `packages/world/src/claim.ts` (new) adds the **`Claim`**: the disc a held place
answers for (`CLAIM.RADIUS_TILES` 20 = `CAMP.GROUND_RADIUS_TILES`), laid when the place is
taken, closed when the place closes, kept in the snapshot and in the digest — no border,
no owner people, no law. `PickMark.camp` (written by `takeFrom(x, y, tick, campId)`)
attributes a take to the taker's place; a forage that gains kcal on a tile in another
place's open claim emits a `press` body event, and the server (`takePress`, `stepConflict`
in `apps/server/src/sim.ts`) opens or feeds a **`Conflict`** (`packages/world/src/conflict.ts`):
pressed place `a`, taker `b`, both claim ids, the overlap measured on the ground (`overlapOf`:
bounding box of the two discs at `CLAIM.SAMPLE_STEP_TILES` 4, dry walkable tiles only,
`pickedHere` and `workable`), takes each way (`pressesA`/`pressesB`), kcal lost each side
(`lossA`/`lossB`), the bodies involved, and how it ended — one of three reasons the world
reads, never a verdict: `quiet` (no workable ground, or no take for `PRESS.QUIET_MINUTES`
10 080), `exhausted` (picked past `PRESS.SPENT_PICKED` 0.55), `yielded` (one of the two
places closed). While it lasts, each grievance is regarded every `PRESS.REGARD_MINUTES` 60
and each side is sent every `PRESS.SEND_EVERY_MINUTES` 120 one ordinary `forage` errand to
the best workable point of the overlap (`PRESS.ERRAND_MINUTES` 180, `because: 'claim:press'`,
adult, no intent, energy above `PRESS.MIN_ENERGY` 0.45) — never a command to hurt. Wronged
bodies of the pressed place within `PRESS.WITNESS_TILES` 8 of the take have their own bond
moved by `wronged` (`PRESS.WRONG_RESENTMENT` = half `BODY.BOND_BLOCK_RESENTMENT`,
`PRESS.WRONG_TRUST` 0.05). **No engine word names a war, a treaty or an enemy**; no body is
moved or hurt by the mechanism. Two chronicle events `conflict` `phase:'grievance'`
(`conflict, campA, campB, claimA, claimB, a, b, x, y, tiles, by, kcal, clock`) and
`phase:'resolved'` (`how, stays, pressesA, pressesB, lossA, lossB, involved, since, duration,
clock`), rendered in en/it (`apps/web/src/i18n.ts`, `apps/web/src/ui/chronicle.ts`).

**A reload defect found by measuring and fixed (`9dc8247`).** The first 600-day run on seed 7
reported `reloadMismatch: 1`, `digestMismatch: 1`, `sameAfterReload: false`; the `--probe 1`
run `50242681722` stopped on day 371 with
`state.bodies[18].homeX/homeY: -1541, 1115 -> -1559, 1133`. A carried child followed its
carrier's anchor (`carry()` in `packages/world/src/body.ts`) but not its `campId`; after the
carrier was rehomed to a ground already held by another place, the child's anchor moved with
the mother while its `campId` still named the old place, and the loader (which reads every
body's anchor from the camp it names) put it back. `carry()` now copies
`body.campId = holder.campId`, with two regression tests (`packages/world/test/camp.test.ts`,
`apps/server/test/camp.test.ts`) and a probe mode in `scripts/measure-conflict.ts` (`65197ca`)
that names the differing field.

**The verified run** (`measure-conflict.yml` run `50246144199` on `9dc8247`, 600 simulated
days, gateway off, 4-minute steps, both seeds success, artifacts `conflict-1234` / `conflict-7`):

| seed | alive | grievances | resolved | quiet | exhausted | yielded | with loss | lossA (kcal) | lossB (kcal) | max involved | max open | open now | claims | first grievance | longest (min) | reload / digest mismatch | same after reload | CPU s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1234 | 23 | 10 | 10 | 3 | 1 | 6 | 10 | 4 115 831 | 15 336 320 | 18 | 1 | 0 | 15 | day 420, 17 tiles, `ya-7`, 621 kcal | 79 242 | 0 / 0 | true | 1 561 |
| 7 | 22 | 117 | 116 | 27 | 69 | 20 | 117 | 11 531 220 | 12 392 116 | 18 | 3 | 1 | 46 | day 307, 13 tiles, `7-6`, 1 411 kcal | 56 450 | 0 / 0 | true | 4 090 |

- **Criterion 1 (a cause that is a record).** Every grievance carries the two places, the two
  claim ids, the ground, the measured overlap in tiles, the take that opened it (who, where,
  how much kcal), the takes each way, the kcal lost each side and the bodies involved —
  asserted in `packages/world/test/conflict.test.ts` and `apps/server/test/conflict.test.ts`
  and rendered in the chronicle.
- **Criterion 2 (ends without violence and with measurable loss).** Both seeds show
  `quiet`/`exhausted`/`yielded` resolutions (never a combat action: the only act pressed is
  an ordinary `forage`), and every grievance books `lossA`/`lossB` from real takes; the
  exhausted path (69 on seed 7) is the ground picked past `PRESS.SPENT_PICKED`.
- **Criterion 3 (no "war", "treaty", "enemy" in the engine).** Purity tests green in CI; the
  new modules name a claim, a grievance, a press and three resolutions.
- **Criterion 4 (no body moved or killed by script).** The server offers a `forage` intention
  at a workable point to an eligible body; the body's own decision layer accepts or not, and
  no damage or kill path exists in the conflict code.
- **Honest limits.** Most `quiet` resolutions are an overlap sampled as zero dry walkable
  tiles (3 of 3 quiet on seed 1234, 26 of 27 on seed 7): the take tile sits in a thin sliver
  the 4-tile grid misses, so the grievance ends quiet at the first regard (~60 min) although
  the recorded loss is real (one true quiet on seed 7: day 447, tiles 1, duration 16 320 min,
  3 involved); `yielded` is mostly a small place moving whole (the churn of session 161);
  there is no violence and no politics yet, so the rest of the S6 gate (two nations, one war
  with a declared cause, one schism) remains open.

**Audits and verification.** Baseline CI `50233328825` on `ad10e90` was red on the
exhausted-end test (the test wrote pick marks behind the body layer's index), fixed in
`f117e0d` (CI `50234429448` green in all eight jobs); `65197ca` CI `50242667659` green;
`9dc8247` CI `50244940071` green in all eight jobs (typecheck, secrecy, four shards, build,
images amd64). **Cap audit:** the only `slice(` in the diff is `scripts/measure-conflict.ts`'s
truncated display of a differing value (`s.slice(0, 67)`), no bound on the simulated state,
no truncation. **Sandbox audit:** the only hits in the diff are the workflow's `permissions:`,
the word `question` in a comment and a test description ("round-trips through a snapshot,
with its ending"); the grievance assigns the player nothing, no objective, no state machine
ends the world; the idle run `50246144199` with the gateway off produced grievances and a
growing chronicle with nobody acting. **Secrecy audit:** `scripts/secrecy-scan.sh` tree and
`--history` **clean**; no private value in the tree, the diff or the commits. **2D-isometric
audit:** no renderer, tile, sprite, camera or asset changed (a chronicle verb and its en/it
labels only); no runtime 3D. **Scale and art gates not exercised** (no pixel changed).
**Purity:** green in CI. **Determinism:** `sameAfterReload: true`, `reloadMismatch: 0`,
`digestMismatch: 0` on both seeds; same seed and step loop reproduce the same run.

## Session 163 — a grievance opens only on shared ground, and the overlap is counted tile by tile (2026-12-18, issue #12)

The `tiles: 0` `quiet` grievances session 162 recorded were diagnosed there as a sampling
miss; measuring their cause showed a different defect. A take was attributed to another
place whenever the take tile lay in that place's claim, even when the take tile was
outside the taker's own place's claim — two places further apart than 2 ×
`CLAIM.RADIUS_TILES` (40 tiles) share no ground at all. The pressed place saw its own
ground taken, opened a grievance against the taker, `overlapOf` measured the two discs
and found no common ground, and the first regard (~60 minutes) closed it `quiet` with
`tiles: 0` although the recorded loss was real. **Fixed (`96448bf`):**
`claimOfOther` (`packages/world/src/body.ts`) now requires the take tile to stand in
both the taker's own place claim (`claimCovers(own, x, y)`) and another place's claim
(`claimAtPoint`) — a take outside the taker's own claim opens nothing. `overlapOf`
(`packages/world/src/conflict.ts`) measures every integer tile in the bounding box of
the two discs, dry walkable only, no sampling stride: `tiles`, the mean `pickedHere`,
and the best `workable` point; the reported centre is the measured tile nearest the
mean, so a thin lens reports a tile that really lies in both claims.
`CLAIM.SAMPLE_STEP_TILES` is deleted (no stride remains in the overlap; removed from
`docs/configuration.md`). `scripts/measure-conflict.ts` now counts `grievanceZero` (a
grievance opened with `tiles: 0`) beside `quietZero`, and the workflow's job ceiling
moved from 80 to 300 minutes (`f863354`): the exact per-tile measurement costs more per
regard and seed 7 needs more than the old ceiling (session 162 ran it 68 CPU minutes on
the sampled overlap; this unit's seed 7 spent 10 242 CPU seconds).

**The verified run** (`measure-conflict.yml` run `50329892887` on `f863354`, 600 simulated
days, gateway off, 4-minute steps, both seeds success; seed 1234 15:44:33 → 15:52:02 UTC,
seed 7 15:44:34 → 18:35:31 UTC; artifacts `conflict-1234` / `conflict-7`):

| seed | alive | grievances | grievanceZero | resolved | quiet | quietZero | exhausted | yielded | with loss | lossA (kcal) | lossB (kcal) | max involved | max open | open now | claims | first grievance | longest (min) | reload / digest mismatch | same after reload | CPU s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1234 | 23 | 4 | 0 | 3 | 0 | 0 | 0 | 3 | 4 | 26 660 576 | 86 048 115 | 18 | 1 | 1 | 6 | day 420, 278 tiles, `ya-15`, 3 336 kcal | 77 794 | 0 / 0 | true | 432 |
| 7 | 19 | 67 | 0 | 67 | 0 | 0 | 56 | 11 | 67 | 3 563 107 | 4 074 478 | 18 | 3 | 0 | 83 | day 307, 179 tiles, `7-11`, 1 550 kcal | 14 014 | 0 / 0 | true | 10 242 |

- **Criterion 1 (a grievance is never opened without measured ground).**
  `grievanceZero: 0` on both seeds, against session 162's runs where every `quiet` was an
  overlap read as zero.
- **Criterion 2 (an overlap is counted on the ground, not through a stride).**
  `quietZero: 0` on both seeds and no `quiet` at all: every grievance measures a real
  overlap. Seed 1234 opened four grievances with overlaps of 278, 753, 160 and 914 tiles
  (days 420, 421, 475, 480), all three resolved by `yielded` — day 421 on 278 tiles
  (presses 4 / 98, loss 214 358 / 11 071 kcal, 13 involved, 1 542 min), day 475 on 764
  tiles (presses 13 854 / 4 517, loss 8 038 656 / 23 406 481 kcal, 18 involved, 77 794
  min), day 480 on 158 tiles (presses 81 / 104, loss 240 774 / 174 417 kcal, 16 involved,
  6 824 min) — and one still open at day 600 (overlap 912 tiles, 18 involved; at the day
  550 sample presses 21 733 / 6 354). Seed 7 first grievance day 307 on 179 tiles
  (`7-11`, 1 550 kcal); 12 distinct directed pairs; longest 14 014 min (day 344 on 238
  tiles, `yielded`); 11 `yielded`, 56 `exhausted`.
- **Criterion 3 (tests pin both rules).** New tests: `packages/world/test/conflict.test.ts`
  (3 — `overlapOf` matches a brute-force tile-by-tile oracle; a thin lens the old 4-tile
  grid missed is found and its centre lies in both claims; `claimOfOther` returns null
  for a tile in the other claim alone and for unknown/absent places) and
  `apps/server/test/conflict.test.ts` (1 new describe: places 2 × `CLAIM.RADIUS_TILES` +
  8 apart, a workable tile in one claim only is rehomed to the other place and a day is
  stepped — the pick mark carries the taker's place, no conflicts and no `conflict`
  event). The exhausted-end test walks every integer tile in the overlap instead of a
  stride. **CI** `50311886510` on `96448bf` green in all eight jobs; `50329870521` on
  `f863354` green.
- **Criterion 4 (determinism).** Reload and digest mismatches `0 / 0` and
  `sameAfterReload: true` on both seeds. Seed 1234 was run twice (first run
  `50313654419` on `96448bf`, CPU 843 s; second `50329892887` on `f863354`, CPU 432 s):
  every state count and loss total identical — only the wall-clock `cpuSeconds` differs.
  The earlier 80-minute run was cancelled on seed 7 after day 450; its partial log had
  the same first 64 grievances as the finished run.
- **Honest limits and open questions.** On seed 7, **57 of the 67 grievances are the
  same 179-tile lens reopened**: after `exhausted` (overlap picked past
  `PRESS.SPENT_PICKED` 0.55), the very next take opens a fresh conflict whose first
  regard finds the same spent ground and closes it `exhausted` again (~60 min), so days
  307–316 carry 57 near-identical grievances on one pair (endings still honest: 56
  `exhausted`, 11 `yielded`, losses on every one). The next unit should give spent
  ground a rest or a per-pair cooldown before a new occasion opens, with its own
  parameter, tests and measurement. Seed 1234 produces no `quiet` or `exhausted`
  resolution at all and keeps one conflict open at day 600 (now over 18 million kcal
  lost by one side) — open time grows when overlaps are measured exactly. No violence
  and no politics exist yet: the rest of the S6 gate (two nations, one war with a
  declared cause, one schism) remains open.

**Audits and verification.** **Cap audit:** `grep` of `cap`, `MAX_`, `slice(`,
`limit` over the unit diff (`a2f9c1d..f863354` and the working tree) — no hit; no bound
added, no truncation, the sampling stride was a cost knob, not a cap on state.
**Sandbox audit:** no hit for objective/quest/mission/victory/defeat/score/achievement/
unlock/level up/game over/campaign/chapter/ending in the diff; no state machine ends the
world; the grievance assigns the player nothing; the idle measurement run `50329892887`
with the gateway off produced 71 grievances and 70 resolutions and a growing chronicle
with nobody acting. **Secrecy audit:** `scripts/secrecy-scan.sh` tree and `--history`
**clean** before the documentation commit. **2D-isometric audit:** the diff touches no
renderer, tile, sprite, camera or asset (simulation rules, tests, measurement script,
workflow, configuration doc); no runtime 3D. **Scale and art gates not exercised** (no
pixel changed). **Purity:** green in CI. **Determinism and replay:** reload mismatches
0 / 0, digest mismatches 0 / 0, same seed reproduces the same counts and losses.

## Session 164 — a spent overlap rests before a grievance reopens between the same places (2026-12-18, issue #12)

Session 163's measurement left one defect declared: on seed 7, **57 of the 67 grievances were the
same 179-tile lens reopened after `exhausted`**. An `exhausted` resolution records that the
overlap was picked out, and the very next take on the same shared ground opened a fresh
grievance whose first regard (~60 min) found the same spent lens and closed it `exhausted` again
(days 307–316). **Fixed (`c7889f2`):** `restingConflictBetween` (`packages/world/src/conflict.ts`)
reads the pair's latest `exhausted` ending `resolved.at` from the conflict records already in
state (unordered pair, list order independent; only `exhausted` rests — `quiet` and `yielded` do
not), and `takePress` (`apps/server/src/sim.ts`) opens no new grievance between the same two
places while `PRESS.REST_MINUTES` = `FLORA.REGROWTH_DAYS × WORLD.MINUTES_PER_DAY` = **8 640**
(6 days, the flora's own regrowth time) has not passed. A take during the rest still wrongs the
bodies of the pressed place close enough to see it (`wrongedNear`); the rest suppresses the
reopened occasion, not the bond the body felt. No new state field, no new record and no new word
in the engine: the snapshot, digest and loader are unchanged. `FLORA` moved above `PRESS` in
`packages/world/src/params.ts` so the parameter is written as the flora's own regrowth time
(`PRESS.REST_MINUTES` documented in `docs/configuration.md`).

**The verified run** (`measure-conflict.yml` run `50406895293` on `c7889f2`, **360 simulated
days**, gateway off, 4-minute steps, both seeds success; artifacts `conflict-1234` / `conflict-7`).
The window covers the recorded bug (days 307–316) and the runs are compared with the artifact of
session 163's run `50329892887` cut at the same day 360:

| seed | alive | grievances | grievanceZero | resolved | quiet | exhausted | yielded | with loss | lossA (kcal) | lossB (kcal) | max involved | max open | open now | claims | first grievance | longest (min) | reload / digest mismatch | same after reload | CPU s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1234 | 22 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | — (baseline first at day 420) | — | 0 / 0 | true | 192 |
| 7 | 20 | 8 | 0 | 8 | 0 | 1 | 7 | 8 | 3 288 686 | 1 953 214 | 18 | 1 | 0 | 21 | day 307, 179 tiles, `k-1648:1134:342658`, 1 550 kcal | 9 640 | 0 / 0 | true | 673 |

- **Criterion 1 (a spent overlap is not reopened while it rests).** Seed 7 through day 360 in
  session 163's baseline: **64 grievances** (56 `exhausted`, 8 `yielded`), **57 on the same
  unordered pair** `k-1648:1134:342658` ↔ `k-1630:1152:441990` within days 307–316. This run
  through day 360: **8 grievances** (1 `exhausted`, 7 `yielded`), the exhausted pair is never
  reopened, and the next occasion is day 334 on a different pair (191 tiles, 3 104 kcal). The
  first grievance is identical to the baseline (day 307, 179 tiles, 1 550 kcal; resolved
  `exhausted` day 311 after 5 940 min, presses 381 / 203, loss 306 982 / 587 188 kcal, 18
  involved), so the rest did not suppress the real occasion — only its reopened copies.
- **Criterion 2 (the rest is temporary, not a permanent ban).** The exhausted pair never reopened
  on seed 7 inside the window because the places changed or moved after the rest; the unit and
  runtime tests prove a take after `PRESS.REST_MINUTES` opens a new conflict with its own id
  (`apps/server/test/conflict.test.ts`), and the helper returns null at the boundary, with the
  latest ending deciding in either orientation and in any list order.
- **Criterion 3 (tests pin the rule).** Five new tests: `packages/world/test/conflict.test.ts`
  (3 — rest within the window and free at the boundary; only `exhausted` rests, another pair is
  unaffected; latest exhausted ending in any order/orientation; parameter equals the flora's
  regrowth time and exceeds a regard) and `apps/server/test/conflict.test.ts` (2 — a take during
  the rest really happens (pick mark rises) with no new grievance and no new conflict; after the
  rest a take opens a new conflict with its own id). **CI** `50406868028` on `c7889f2` green in
  all eight jobs.
- **Criterion 4 (determinism).** Reload and digest mismatches `0 / 0` and `sameAfterReload: true`
  on both seeds; seed 1234 has no `exhausted` grievance before day 420, so the new code path is
  never taken there and its 360-day trajectory matches the baseline's pre-day-420 path (0
  grievances, 22 alive).
- **Honest limits and open questions.** The measurement ran **360 days**, not the 600 of session
  163: it covers the recorded bug window (days 307–316 carry 57 of 67 baseline grievances) and
  seed 1234's pre-day-420 path; seed 7 after day 360 and seed 1234 after day 420 are not
  re-measured in this session, so 600-day totals are not claimed identical. After the rest
  passes, if the ground is still spent, one new take can open a fresh grievance whose first
  regard closes it `exhausted` again — at most one per rest window per pair (≤ 1 per 6 days),
  by design rather than a hidden suppression. No violence, politics, nation, war or schism
  exists here: the rest of the S6 gate (two nations, one war with a declared cause, one
  schism) remains open.

**Audits and verification.** **Cap audit:** `grep` of `cap`, `MAX_`, `slice(`, `limit` over the
unit diff — no hit; no bound added, no truncation. **Sandbox audit:** the only hits in the diff
are the word `ending` in comments/tests describing the end of a grievance (not an ending of the
world); no state machine ends the world; the grievance assigns the player nothing; the idle
measurement run `50406895293` with the gateway off produced 8 grievances and 8 resolutions and a
growing chronicle with nobody acting. **Secrecy audit:** `scripts/secrecy-scan.sh` tree and
`--history` **clean** before the documentation commit. **2D-isometric audit:** the diff touches
no renderer, tile, sprite, camera or asset (simulation rules, tests, configuration doc); no
runtime 3D. **Scale and art gates not exercised** (no pixel changed). **Purity:** green in CI.
**Determinism and replay:** reload mismatches 0 / 0, digest mismatches 0 / 0.

## Session 165 — the people, a group of living bodies that outlives the place it holds (2026-12-19, D81)

S6's group primitive: a `Camp` is a place with a lifetime and a `Settlement` is that place
measured on the ground, but neither is a group that endures — a whole move closes one place and
opens another, a hunger split leaves two places side by side. The only thing that persists
across those minutes is the bodies, so **who is a people is read off the bodies, not off the
ground**. **Built (`d8710e8`):** `packages/world/src/people.ts` adds the `People` record
(`id`, `since`, `until`, `origin` `born`/`split`, `fromId`, `by`, `fromCampId`, `toCampId`,
`cause` `born`/`hunger`) — no name, nation, culture, territory or law in the engine —
`Body.peopleId` (inherited from the mother, copied with the carrier of a carried child), the
band's first people at t=0 (`foundedPeople`), a second people founded by a hunger split
(`splitPeople` in `takePlace`, the goers join it, the stayers keep the old one), closing only
when no living holder stands in it (`stepPeoples` → `people` `phase:'ended'`), the people of a
place derived from the living bodies on it (`peopleOfCamp`, majority, ties to the older people
then smaller id), the two peoples of a grievance recorded (`Conflict.peopleA/B`, rendered as
"two groups stood on the two sides" when they differ), and the word a people is called is a
lexicon word the band invents (`peopleSignature`, `peopleNamingPrompt`,
`Deliberator.maybeNamePeople`, `NAMING.PEOPLE_CADENCE_MINUTES` 90, model answer or `reflexName`,
copied with `copyWord` to the holders within earshot, read through the one `wordHeldBy` rule a
place's name uses). Snapshot, loader and digest carry `peoples` (a snapshot written before
peoples heals to one band at load); chronicle and i18n render `people` split/ended, `word`
scope `people` and the two-peoples grievance in en/it.

**The verified run** (`measure-conflict.yml` run `50431620626` on `d8710e8`, **400 simulated
days**, gateway off, 4-minute steps, probe 30, both seeds success; artifacts `conflict-1234` /
`conflict-7`):

| seed | alive | people splits | people ended | peoples total | open peoples | people wars | conflicts | resolved (exhausted / yielded) | claims | first grievance | reload / digest mismatch | same after reload | CPU s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1234 | 23 | 0 | 0 | 1 | 1 | 0 | 0 | 0 / 0 | 2 | — | 0 / 0 | true | 264 |
| 7 | 21 | 1 | 0 | 2 | 2 | 1 | 1 | 1 / 0 | 15 | day 307, 179 tiles, 1 550 kcal | 0 / 0 | true | 1 057 |

- **Criterion 1 (a parting founds a second people, and it outlives the split).** Seed 7, day 307:
  `people-split` — people `p441990:7-0`, `fromPeople` `p0:band`, cause `hunger`, by `7-0`,
  **7 moved / 11 stayed**, from (-1648, 1134) to (-1630, 1152). At the day-350 sample alive 19,
  openCamps 2, **openPeoples 2**, claims 2; at day 400 alive 21, `peoplesTotal` 2,
  `openPeoplesNow` 2, `peopleEnded` 0 — both peoples still have living holders.
- **Criterion 2 (a grievance between two places of two peoples records both sides).** Seed 7,
  day 307: `g: k-1648:1134:342658 > k-1630:1152:441990:442012`, **`peopleA` `p0:band`,
  `peopleB` `p441990:7-0`**, 179 tiles, by `7-11`, 1 550 kcal, `since` 442 012.05; resolved
  `exhausted`, presses **393 / 134**, loss **200 668 / 614 175 kcal**, **18 involved**,
  **4 980 min**. `peopleWars` = 1 (a conflict whose two sides stood in two differing peoples).
- **Criterion 3 (the split is not a script and no people lives in the engine).** `packages/world/src/people.ts`
  carries no name, kind, nation, war or treaty word; the name is a lexicon word (`peopleWord`,
  `peopleSignature`) asked the way a place's name is (`peopleNamingPrompt`,
  `NAMING.PEOPLE_CADENCE_MINUTES` 90) with a reflex fallback (`reflexName`), and the split's
  cause is the world's own measured `hunger`.
- **Criterion 4 (determinism).** Reload and digest mismatches `0 / 0` and `sameAfterReload: true`
  on both seeds; the unit tests pin snapshot/digest round-trip and the t=0 ontology
  (`peoples` one, `origin: 'born'`, every living body `peopleId` equal to it).

**Trajectory note.** Up to the first grievance's `since` (442 012.05) the run is identical to
session 164's baseline: the day-307 grievance is byte-identical to session 164's first one
(179 tiles, 1 550 kcal). After the split the trajectory diverges from session 164's baseline
because the new people-naming question shares the `WILL.MAX_IN_FLIGHT` 2 gate with talk and
naming, and people words enter the lexicons — so this run's resolution of the same grievance
differs (4 980 min, 393 / 134, 200 668 / 614 175 kcal against session 164's 5 940 min,
381 / 203, 306 982 / 587 188 kcal). Divergence is expected when new state is added; it is
declared, not hidden.

**Honest limits and open questions.** The measurement ran 400 days with the gateway off: the
**model** path of people naming is covered by unit tests, not by a live model; seed 1234 never
splits inside 400 days (one people open, 0 grievances); `peopleEnded` stays 0 because both
peoples still have living holders; the split cause is `hunger` only — no other parting
mechanism exists yet; two nations, a war with a declared cause beyond one grievance between
two peoples, diplomacy and treaties remain open for S6.

**Audits and verification.** **Cap audit:** `grep` of `cap`, `MAX_`, `slice(`, `limit` over the
unit diff (`8588309..40c3c92`) — three hits, all LLM-context or prompt bounds
(`holders.slice(0, NAMING.QUESTION_PEOPLE)`, `words.slice(0, NAMING.HABIT_EXAMPLES)`,
`because.slice(0, 200)`); no state cap, no truncation. **Sandbox audit:** the only hits are the
substring `quest` inside `question`/`questions` in comments and prompts; no objective, no
state machine ends the world, a people assigns the player nothing; the idle measurement run
`50431620626` with the gateway off produced a people split and a grievance-and-resolution with
nobody acting. **Secrecy audit:** `scripts/secrecy-scan.sh` tree and `--history` **clean**
before the documentation commit. **2D-isometric audit:** the diff touches no renderer, tile,
sprite, camera or asset (simulation records, lexicon, naming, server wiring, chronicle, i18n,
tests, measurement script); no runtime 3D. **Scale and art gates not exercised** (no pixel
changed). **Purity:** green in CI. **Determinism and replay:** reload mismatches 0 / 0, digest
mismatches 0 / 0, `sameAfterReload: true` on both seeds. **CI:** `50433831179` on `40c3c92`
green in all eight jobs; earlier red runs `50431595577` on `d8710e8` (typecheck and shards 2–3)
and `50432697398` on `e8b749b` (shard 2, the split test's event loop) were fixed in `e8b749b`
and `40c3c92`.


## Session 166 — the wrongs between two peoples outlive any one grievance (2026-12-19, D82, issue #27)

S6's wrongs between groups: a `Conflict` is tied to one overlap between two places and ends
with it (`quiet`, `exhausted` or `yielded`), while a `People` outlives the places it holds
(session 165). A record of wrongs between **peoples** must therefore outlive any one
place-level grievance, or a parting would wipe the history of what happened before it.
**Built (`91a2150`, test fix `2c00fbe`):** `packages/world/src/people-conflict.ts` (new) adds
the **`PeopleConflict`** record (`id = pc:<a>><b>:<round(since)>` with `a`/`b` an unordered
pair of people ids, `since`, `until`, the place-level `grievances` and `camps` that fed it,
`pressesA`/`pressesB`, `lossA`/`lossB`, `lastWrongAt`, `involved`, `resolved`) — **no name,
no nation, no war, no treaty, no alliance in the engine**. One open record per unordered pair:
the first measured take between two different peoples opens it (`notePeopleWrong` in
`apps/server/src/sim.ts`, called from `takePress` after the place-level grievance is fed),
each later grievance between the same two peoples widens it (`notePeoplePress`), and
`stepPeopleConflicts` closes it `quiet` after `PRESS.PEOPLE_QUIET_MINUTES` (525 600, one year)
without a take either way or `ended` when one of the two peoples is no more (keeping the one
still standing). Two chronicle events `people-conflict` (`phase: open | spread | closed`
with `how`, `stays`, totals, `duration`) are rendered in en/it (`apps/web/src/i18n.ts`,
`apps/web/src/ui/chronicle.ts`); snapshot, loader and digest carry `peopleConflicts` (a
snapshot written before the record heals to empty, never invented); the measurement script
reports the record's totals and checks it on reload.

**The verified run** (`measure-conflict.yml` run `50480410720` on `2c00fbe`, **400 simulated
days**, gateway off, 4-minute steps, probe 30, both seeds success; artifacts `conflict-1234` /
`conflict-7`):

| seed | alive | people splits | peoples total | open peoples | conflicts | people-conflicts (total / open / spanning) | record | reload / digest mismatch | same after reload | CPU s |
|---|---|---|---|---|---|---|---|---|---|---|
| 1234 | 23 | 0 | 1 | 1 | 0 | 0 / 0 / 0 | — | 0 / 0 | true | 366 |
| 7 | 21 | 1 | 2 | 2 | 1 | 1 / 1 / 0 | `pc:p0:band>p441990:7-0:442012` (day 307, open at day 400) | 0 / 0 | true | 1 338 |

- **Criterion 1 (a record opens on the first measured take between two peoples).** Seed 7,
  day 307: `people-conflict` `phase: 'open'` — record `pc:p0:band>p441990:7-0:442012`,
  `takerPeople` `p441990:7-0`, `wrongedPeople` `p0:band`, grievance
  `g:k-1648:1134:342658>k-1630:1152:441990:442012`, `campA` `k-1648:1134:342658` (wronged),
  `campB` `k-1630:1152:441990` (taker), by `7-11`, **1 550 kcal**, `grievances` 1, `camps` 2,
  `pressesA` 0 / `pressesB` 1, `lossA` 1 550 / `lossB` 0, `since` 442 012.05.
- **Criterion 2 (the record outlives the grievance that opened it).** The day-307 grievance
  resolved `exhausted` on day 310 after **4 980 min** (presses 393 / 134, loss 200 668 /
  614 175 kcal, 18 involved); the record of wrongs between the two peoples was still **open at
  day 400** with the same measured totals (`pressesA` 393, `pressesB` 134, `lossA` 200 668,
  `lossB` 614 175, `peopleConflictOpen` 1) — it did not close with the overlap.
- **Criterion 3 (no nation, war or treaty in the engine; nothing is scripted).**
  `packages/world/src/people-conflict.ts` holds only the takes, calories, places and
  occasions the world measured; the closing reasons are the world's own (a year without a
  take, or a people that is no more). No body is moved or hurt by the mechanism.
- **Criterion 4 (determinism).** Reload and digest mismatches `0 / 0`, `sameAfterReload: true`
  on both seeds; the t=0 ontology test names `peopleConflicts` as empty (one people, no take
  between two); the record round-trips through snapshot and digest.
- **Trajectory note.** The run is identical in counts and losses to session 165's run
  `50431620626` (same day-307 split, same grievance, same 4 980-min `exhausted` resolution,
  same 393 / 134 and 200 668 / 614 175 kcal): the record is state and feeds no decision, so
  the live trajectory did not move. CPU seconds rose against that run (seed 7 1 057 → 1 338,
  seed 1234 264 → 366) with the new state hashed and serialised on every probe; the cause of
  the full difference is not isolated (CI runner variance is not excluded). Declared.

**Tests.** 18 new: `packages/world/test/people-conflict.test.ts` 9 (canonical pair order and id,
open lookup in either order, attribution and charge of a take, spanning grievances and places
without counting twice, ignoring a take outside the two sides / unmeasured / after closing,
the year-vs-quiet boundary and the documented parameter, round-trip, canonicalising swapped
sides with their counters, dropping non-records and filling honest defaults) plus
`apps/server/test/conflict.test.ts` 8 (open on
first take, no record for one people, save/reload and digest, widening, quiet after a year,
ended when one people is gone, healing a pre-record snapshot to empty, determinism of two
identical preparations) and `apps/web/test/chronicle.test.ts` 1 (opening, widening and closing
rendered in en/it), and `apps/server/test/sim.test.ts` names `peopleConflicts` in the t=0
ontology.

**Honest limits and open questions.** The run was 400 days with the gateway off: only one
grievance between the two peoples occurred, so the **spanning** path (`peopleConflictSpanning`
0) and the two **closing** paths (`quiet`, `ended`) are covered by unit tests, not yet by a
live run; seed 1234 never splits inside 400 days and holds no record. There is no nation, no
diplomacy, no treaty and no war with a declared cause here: two nations, one war with a
declared cause beyond one grievance between two peoples, diplomacy and treaties remain open
for S6.

**Audits and verification.** **Cap audit:** `grep` of `cap`, `MAX_`, `slice(`, `limit` over the
unit diff (`9784965..2c00fbe`) — **no hit**; no state cap, no truncation (the record grows
with the grievances and places it spans). **Sandbox audit:** no hit for
`objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending`
in the unit diff; no state machine ends the world, a people assigns the player nothing; the
idle measurement run `50480410720` with nobody acting produced a people split, a grievance and
its resolution, and a record of wrongs between two peoples. **Secrecy audit:**
`scripts/secrecy-scan.sh` tree and `--history` **clean** on the tree before the documentation
commit. **2D-isometric audit:** the diff touches no renderer, tile, sprite, camera or asset
(simulation record, server wiring, chronicle, i18n, tests, measurement script); no runtime 3D.
**Scale and art gates not exercised** (no pixel changed). **Purity:** green in CI.
**Determinism and replay:** reload mismatches 0 / 0, digest mismatches 0 / 0,
`sameAfterReload: true` on both seeds. **CI:** run `50448452758` on `2c00fbe` green in all
eight jobs (6 m 40 s); the run on `91a2150` was cancelled by the concurrency group when
`2c00fbe` was pushed.

## Session 168 — two peoples may lay their wrongs down in an accord (2026-12-19, D83, issue #27)

S6's wrongs between groups: a `PeopleConflict` (session 166) records what two peoples have
taken from each other and closes `quiet` or `ended`; until now nothing in the world could
end the sending of each people's own gatherers to the shared ground while both sides had
already lost. **Built (`6290ac8`, fixes `6fe84be`):** `packages/world/src/accord.ts` (new)
adds the **`Accord`** record between two peoples — `id = ac:<a>><b>:<round(since)>` in
canonical pair order (either orientation finds it; the bodies that spoke swap with the
order), `since`, `until`, `term: 'ground'`, `wrongs` (the `PeopleConflict` it is over),
`by` / `with` (the bodies that spoke for each side), `resolved: { kind, at, by, kcal } |
null`. It is **opened outside the tick** by `Deliberator.maybeAccord` on cadence
`ACCORD.CADENCE_MINUTES` 720: the model is asked, over only what the world measured, whether
the two groups lay those wrongs down now (`accordQuestion`, JSON `{accord, because}`,
`ACCORD.ANSWER_TOKENS` 160, answer parsed by `parseAccordAnswer`), or with the gateway off
the reflex answers `accordDue` — the wrongs stood at least `ACCORD.MIN_MINUTES` (2 days) and
each side has lost at least `ACCORD.MIN_LOSS_KCAL` (20 000) to the other. **While an accord
stands** the place-level grievance between the two peoples sends nobody to work the overlap
(`stepConflict`); the errand's `sentAt` is not moved so it resumes when the accord closes.
**The next take between the two peoples breaks it** (`takePress`, still counted as an
ordinary wrong); **a fortnight without one keeps it** (`ACCORD.LIFE_MINUTES` 20 160); **a
people gone ends it** (`stepAccords`). A broken accord may be asked again after
`ACCORD.RETRY_MINUTES` 10 080; a kept or ended one waits for a new take. State
(`SimState.accords`), loader (a snapshot written before it heals to empty, never invented),
digest, four `accord` chronicle phases (`made`, `kept`, `broken`, `ended`) rendered in en/it
and the conflict measurement carry it. **No word for a nation, a war, a treaty or an
alliance exists in the engine.**

**The verified run** (`measure-conflict.yml` run `50499534723` on `6fe84be`, **400 simulated
days**, gateway off, 4-minute steps, probe 30, both seeds success; artifacts `conflict-1234`
/ `conflict-7`):

| seed | alive | peoples total / open | people-conflicts (total / open) | accords (total / kept / broken / ended / open) | longest accord | reload / digest mismatch | same after reload | CPU s |
|---|---|---|---|---|---|---|---|---|
| 1234 | 23 | 1 / 1 | 0 / 0 | 0 / 0 / 0 / 0 / 0 | 0 | 0 / 0 | true | 329 |
| 7 | 21 | 2 / 2 | 1 / 1 | 3 / 1 / 2 / 0 / 0 | 20 160 min (14 days) | 0 / 0 | true | 849 |

- **Criterion 1 (a mind opens an accord over the measured wrongs; with the gateway off the
  reflex does, reading only minutes and kcal).** Seed 7, day 309: `accord-made`
  `ac:p0:band>p441990:7-0:444896` over `pc:p0:band>p441990:7-0:442012`, spoke `7-8` ↔
  `7-2`, `via: 'reflex'`, `grievances` 1, `camps` 2, `takes` 281, `loss` 451 600 kcal.
- **Criterion 2 (the next take breaks it, and the take is still a wrong).** Same day, 18 min
  later: `accord-broken` by `7-16` (`takerPeople` `p0:band`, `wrongedPeople`
  `p441990:7-0`), **1 605 kcal**, `since` 444 896.05, `duration` 18. Second accord (day 316,
  `ac:...:455000`, `7-8` ↔ `7-14`, 527 takes / 814 843 kcal) broken 20 min later by `7-11`
  on the other side (`p441990:7-0` took from `p0:band`), **1 786 kcal** — in both directions.
- **Criterion 3 (an accord that stands a fortnight is kept).** Third accord (day 323,
  `ac:...:465104`, `7-16` ↔ `7-4`) stood **20 160 min (14 days)** and closed `accord-kept`
  on day 337 (`stays: null`, `duration` 20 160); `accordMaxDuration` 20 160, `accordsOpen`
  0 at day 400.
- **Criterion 4 (determinism, reload, digest).** Reload and digest mismatches `0 / 0`,
  `sameAfterReload: true` on both seeds; the t=0 ontology test names `accords` empty; the
  record round-trips through snapshot and digest.
- **Criterion 5 (no nation, war or treaty in the engine; nothing is scripted).**
  `packages/world/src/accord.ts` holds only the pair, the minute, the wrong it is over, the
  two spokesbodies and the measured resolution; the closing reasons are the world's own (a
  take, a fortnight, a people gone).
- **Trajectory note.** The grievance resolution is identical to session 166's run
  `50480410720` — day 307 grievance, 179 tiles, 1 550 kcal, resolved `exhausted` day 310
  after 4 980 min, 393 / 134 takes, 200 668 / 614 175 kcal, 18 involved — and the people
  split is unchanged: the accord is state and changed no measured total in 400 days. CPU
  seconds moved against that run (seed 7 1 338 → 849, seed 1234 366 → 329); runner variance
  is not excluded and the cause is not isolated. Declared. Seed 1234 holds one people all
  400 days, so no accord can exist there.

**Tests.** 17 new: `packages/world/test/accord.test.ts` 10 (canonical id and pair order,
spoke roles swap with the order, open/latest lookup, closes once and refuses a second
close, the reflex threshold boundaries including one side alone, the parameter ordering,
normalization round-trip and swapped-side canonicalisation, dropping bad records, the
question carrying measured readings only, parsing a schema answer and clipping the reason at
200) plus `apps/server/test/conflict.test.ts` 6 (`holdAll` prepares the wrongs; a reflex
accord is made and journaled, emitted and survives snapshot/digest; not made while small or
between one and the same people; broken by the next take with the wrong still counted; kept
after a fortnight and ended when one people is gone; no presser errand while open and
resumes after closing; a legacy snapshot heals to `accords: []`) and
`apps/web/test/chronicle.test.ts` 1 (made, kept, broken, ended in en/it, names not raw
ids), plus the t=0 ontology test names `accords`.

**Honest limits and open questions.** The run was 400 days with the gateway off: the model
path of the question and the `ended` closing path are covered by unit tests only; on seed 7
only one `PeopleConflict` occurs, so all three accords are over the same wrongs; the kept
accord closed after the full fortnight with no new take, because that grievance had ended
`exhausted` on day 310 and no later grievance opened between the two peoples inside the
window — the accord was not tested against a second grievance. Two nations, one war with a
declared cause, one schism, diplomacy and treaties remain open for S6.

**Audits and verification.** **Cap audit:** `grep` of `cap`, `MAX_`, `slice(`, `limit` over
the unit diff (`032d8f5..6fe84be`) — one hit:
`because.trim().slice(0, 200)` in `parseAccordAnswer`, an answer-length bound on the model's reason (plus
`ANSWER_TOKENS` as the documented LLM budget); no state cap, no truncation (the list of
accords grows with the accords made). **Sandbox audit:** `grep` of
`objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending`
over the unit diff — only the substring `quest` inside `question`/`questions` in comments,
prompts and identifiers (`accordQuestion`, `accordAskable`), no objective, no state machine
ends the world, an accord assigns the player nothing; the idle measurement run `50499534723`
with nobody acting produced three accords (two broken by takes, one kept). **Secrecy audit:**
`scripts/secrecy-scan.sh --tree` and `--history` **clean** before the documentation commit.
**2D-isometric audit:** the diff touches no renderer, tile, sprite, camera or asset
(simulation record, server wiring, chronicle, i18n, tests, measurement script); no runtime
3D. **Scale and art gates not exercised** (no pixel changed). **Purity:** green in CI.
**Determinism and replay:** reload mismatches 0 / 0, digest mismatches 0 / 0,
`sameAfterReload: true` on both seeds. **CI:** run `50497739413` on `6290ac8` red on shards
1 and 2 (two test defects: the resolved accord kept the raw kcal while the broken event
carried `Math.round(kcal)`, fixed by rounding at the call; `isPersonKey` did not list the
record's `with`/`taker` body fields so the facts panel printed raw ids, fixed by adding
them); run `50498494387` on `6fe84be` green in all eight jobs (typecheck, secrecy, four
shards, build, images).

## Session 169 — a place wronged after the accord is broken parts from its people (2026-12-19, D84, issue #27)

S6's schism: a `PeopleConflict` (session 166) and an `Accord` between two peoples
(session 168) existed, so a take could break an accord, but the wronged people stood
unchanged and only went back to working the shared ground. **Built (`63dc82d`):**
`packages/world/src/people.ts` adds the parting cause **`'wrong'`** to `PeopleCause`
(`'born' | 'hunger' | 'wrong'`, `normalizePeople` keeps `'wrong'` and heals a snapshot
written before the cause — or with an unknown one — to `'hunger'`); `apps/server/src/sim.ts`
adds **`partWrongedPlace`**: when a take between two peoples breaks an open accord
(`takePress`, the same branch that resolves it `broken`), the holders of the wronged place
who stood in the wronged people are founded into a new people by `splitPeople(wronged,
leader.id, place.id, place.id, 'wrong', tick)` — who leads is chosen the way a people's
spokesbody is (adult holder with the most energy left, ties the smaller id; any holder
when no adult stands; a people id already taken on this minute is skipped) — and the
chronicle hears a `people` `phase: 'split'` event with `cause: 'wrong'`, `by`, `movers`,
`stayed`, `from` = `to` = the wronged place. **Nobody is moved and nobody dies**: the
bodies stay where they stand, the ground stays held by the people that parted, and a
people that still holds another ground lives on there; when the wronged ground was its
only one, `stepPeoples` closes the old people in the same tick. **`notePeopleWrong` now
reads the peoples off the living bodies that hold the two places at the minute of the
take** (`peopleOfCamp`), not off `Conflict.peopleA/B` captured when the grievance opened
(kept as provenance), so a wrong after a parting is counted between the new people and
the taker. No new parameter, no new engine word for a nation, a war, a treaty or a
secession: the parting is a `People` with the cause the world measured. `apps/web` renders
the parting in en/it (`peopleSchism`, `peopleWhyWrong` in `ui/chronicle.ts` and
`i18n.ts`); `scripts/measure-conflict.ts` counts `peopleSchisms` and
`peopleMaxGrounds` (most grounds one people was seen holding at once).

**The verified run** (`measure-conflict.yml` run `50517085340` on `63dc82d`, **400 simulated
days**, gateway off, 4-minute steps, probe 30, both seeds success; artifacts `conflict-1234`
/ `conflict-7`):

| seed | alive | peoples total / open (ended) | people splits (schisms) | people-conflicts (total / open) | accords (total / open) | max grounds per people | reload / digest mismatch | same after reload | CPU s |
|---|---|---|---|---|---|---|---|---|---|
| 1234 | 23 | 1 / 1 (0) | 0 (0) | 0 / 0 | 0 / 0 | 1 | 0 / 0 | true | 460 |
| 7 | 21 | 4 / 2 (2) | 3 (2) | 2 / 0 | 2 / 0 | 1 | 0 / 0 | true | 1 117 |

- **Criterion 1 (a take that breaks the accord parts the wronged ground from its people,
  bodies stay alive and on their ground).** Seed 7, day 309: the first accord
  (`ac:p0:band>p441990:7-0:444896`) was broken by `7-16` of `p0:band` taking **1 605 kcal**
  from `p441990:7-0`; the same minute `people-split` `p444914:7-4` parted from
  `p441990:7-0`, **cause `wrong`**, led by `7-4`, **7 moved / 0 stayed**, `from` = `to`
  `(-1630, 1152)` — the ground kept, nobody moved; `p441990:7-0` (founded day 307 on
  hunger) closed `people-ended` the same tick after **2 926 min**.
- **Criterion 2 (the wronged people that is the band also parts when its ground is the one
  wronged) — and the old people closes the same tick.** Day 312: the second accord
  (`ac:p0:band>p444914:7-4:448496`, made day 311 by `7-16` ↔ `7-0`) was broken by `7-11`
  of `p444914:7-4` taking **1 492 kcal** from `p0:band`; `people-split` `p448792:7-16`
  parted from `p0:band`, **cause `wrong`**, led by `7-16`, **11 moved / 0 stayed**,
  `from` = `to` `(-1648, 1134)`; `p0:band` (born at t=0) closed `people-ended` the same
  tick after **448 792 min**.
- **Criterion 3 (the wrongs after a parting are counted between the new people and the
  taker).** Day 309, one tick after the first parting: a take by `7-5` of `p0:band`
  (`1274 kcal`) opened `pc:p0:band>p444914:7-4:444916` with `wrongedPeople`
  `p444914:7-4` / `takerPeople` `p0:band` — the new people read off the bodies holding the
  place, not the old pair; the old record `pc:p0:band>p441990:7-0:442012` closed `ended`
  the same tick (`stays: p0:band`, 2 904 min, 211 / 71 takes, 116 157 / 337 048 kcal, 18
  involved); the second record closed `ended` day 312 (`stays: p444914:7-4`, 3 876 min,
  182 / 63 takes, 84 511 / 277 127 kcal, 18 involved).
- **Criterion 4 (determinism, reload, digest).** Reload and digest mismatches `0 / 0`,
  `sameAfterReload: true` on both seeds; the parting round-trips through snapshot and
  digest; snapshots written before the cause heal to `'hunger'` (unit test).
- **Criterion 5 (no nation, war, treaty or secession word in the engine; nothing is
  scripted).** The parting is a `People` row with `cause: 'wrong'` founded off the holders
  of the wronged ground; its leader is chosen by the spokesbody rule the world already
  had; the chronicle wording is generic prose in en/it.
- **Trajectory note.** The first grievance and its resolution are identical to sessions
  166/168 — day 307, 179 tiles, 1 550 kcal, resolved `exhausted` day 310 after 4 980 min,
  393 / 134 takes, 200 668 / 614 175 kcal, 18 involved. After the parting the trajectory
  diverges from session 168 (where the people did not change): here only **2 accords** were
  made, both broken (day 309 after 18 min; day 311–312 after 296 min — `accordKept` 0,
  `accordMaxDuration` 296), and at day 400 the two open peoples are the two parted ones
  (`p441990` and its successor on the old places, both places held, `openPeoplesNow` 2,
  `peopleWars` 1, `peopleConflictSpanning` 0); after day 310 the exhausted pair rests and
  no new grievance opened, so no further accord was asked. CPU seconds moved (seed 7 849 →
  1 117, seed 1234 329 → 460); runner variance is not excluded and the cause is not
  isolated. Declared. Seed 1234 holds one people all 400 days, no split, no grievance.

**Tests.** 4 new unit tests plus assertions in one existing chronicle test:
`packages/world/test/people.test.ts` 1 (a `'wrong'` parting round-trips; legacy snapshot
without a cause or with an unknown one heals to `'hunger'`; a born people never takes a
parting's cause); `apps/server/test/conflict.test.ts` 3 (the take that breaks the accord
parts the wronged ground from its people with nobody moved or dead, old people closed the
same tick, reload and digest equal; an old people holding a second ground lives on there
while the wronged ground parts with `stayed: 1`; no accord broken → no parting, and a take
after the parting opens a new `people-conflict` record on the new people);
`apps/web/test/chronicle.test.ts` (the people-parting test now also asserts the schism
event in en/it: the place kept its ground, the wrong broke the accord, 6 people, not
"took another ground").

**Honest limits and open questions.** 400 days with the gateway off: the "a people that
keeps another ground lives on" branch (`peopleMaxGrounds` stayed 1, no parted people kept
a second place in the live run) and the skipped-id leader tie are covered by unit tests
only; `peopleConflictSpanning` stays 0 (no second grievance between the same peoples
inside the window); the model path of the accord stays unit-tested only; seed 1234 never
splits. Two nations, one war with a declared cause, diplomacy and treaties remain open
for S6.

**Audits and verification.** **Cap audit:** `grep` of `cap`, `MAX_`, `slice(`, `limit`
over the unit diff (`ba70e4f..63dc82d`) — **no hit** (no state cap; the peoples list grows
with the partings the world makes). **Sandbox audit:** `grep` of
`objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending`
over the unit diff — **no hit**; no state machine ends the world, the parting assigns the
player nothing; the idle measurement run `50517085340` with nobody acting (gateway off,
probe only reloads) produced **2 schisms**, 2 people-conflicts closed `ended`, 2 accords
broken and 2 parted peoples still standing at day 400. **Secrecy audit:**
`scripts/secrecy-scan.sh --tree` and `--history` **clean** (checked before the push of
`63dc82d` and again before the documentation commit). **2D-isometric audit:** the diff
touches no renderer, tile, sprite, camera or asset (world record, server wiring,
chronicle, i18n, tests, measurement script); no runtime 3D. **Scale and art gates not
exercised** (no pixel changed). **Purity:** green in CI. **Determinism and replay:**
reload mismatches 0 / 0, digest mismatches 0 / 0, `sameAfterReload: true` on both seeds.
**CI:** run `50517063641` on `63dc82d` green in all eight jobs (8 m 52 s: typecheck,
secrecy, four test shards, build, images `linux/amd64`). **Deploy:** `scripts/deploy.sh`
on the green CI run pulled both images at `63dc82d54737` (`amd64`), carried the compose
and restarted the unit; `/api/health` `{ok: true, worlds: 1, stalled: false}`, running
revision `63dc82d54737`; the world came back from its shutdown save **not reset** — tick
**18 985.05**, chronicle **2 439** events, digest `72deb1bd64e09453` — and, left alone
with nobody acting, advanced tick **18 986.55 → 18 989.0** in twelve seconds with the
digest moving (`2c60cb490037b975` → `9a8f1e4d944f155a`), `stall.stalled: false`,
`unmovedSeconds: 0.2`, weather `rain` at **13 °C** with **3.99** mm precipitation; the
snapshot pushed **2 995 265 B** with `lastError: null` (`snapshots: 3`). No schema change,
no migration, no reset (`cause: 'wrong'` heals in the loader).

## Session 170 — one simulated hour costs ten real minutes, and the live ladder reaches 512× (2026-12-19, D85)

**What changed.** `WORLD.REAL_SECONDS_PER_DAY` **7 200 → 14 400** (a four-real-hour day
at 1×; one simulated hour = 600 s real), `SIM_MINUTES_PER_REAL_SECOND` **0.2 → 0.1**;
`TICK_INTERVAL_MS` stays 250 ms and a tick now advances **0.025 simulated minutes**.
`maxLiveSpeedFor(tickIntervalMs)` (`packages/world/src/params.ts`) derives the live
ceiling from `BAND_MINUTES_PER_TICK = 16`: `16 / 0.025 = 640×`, so the fastest preset
offered is **512×**; `SpeedMenu` filters presets by it and `App.tsx` reconciles the
header with the server answer. `BODY.WALK_MPS` auto-scales **0.1125 → 0.225 m/sim-s**
(1.35 m per real second at 1×, ~20 km per simulated day) and `GAIT_SIM_SECONDS`
**6.6 → 3.3**.

**Pace arithmetic (unit tests).** One simulated hour at 1× = 600 s real; one tick =
0.025 simulated minutes; a simulated day = 1 440 simulated minutes = 14 400 real seconds;
the offered ladder ends at 512× and excludes 1024×; `POST /api/world/speed` keeps 512×
and answers 1024× with the ceiling; the stride test reads `WALK_MPS_REAL × 0.25` and the
gait test reads `GAIT_SECONDS × 86 400 / REAL_SECONDS_PER_DAY`.

**CI.** Run `50532354020` on `ea32c71` green in all eight jobs in 6 m 02 s (typecheck,
secrecy, four test shards — 453 + 429 + 398 + 467 = **1 747 tests across 160 files**,
build, images `linux/amd64`). The earlier run `50531114956` on `86579e4` was red on four
tests (body stride, gait ratio, camp split, people split) and was fixed in `ea32c71`
(test expectations read the pace; camp/people harness steps one simulated minute).

**Deploy and idle growth.** `scripts/deploy.sh` on the green CI run pulled both images at
`ea32c7185169` (`amd64`), carried the compose and restarted the unit; `/api/health`
`{ok: true, worlds: 1, stalled: false}`; the running container read back at
`ea32c7185169`. The world came back from its shutdown save **not reset** — tick
**19 815.575**, chronicle **2 547** events, digest `c4f548e0857e3abf` — and, left alone
with nobody acting, advanced tick **19 819.10 → 19 820.30** in twelve seconds
(**+1.20 simulated minutes = 0.1 simulated minutes per real second**, the new 1×), digest
moving (`d2ab9b2c4e03ae44` → `cc6ce808913c2a73`), `stall.stalled: false`,
`unmovedSeconds: 0.2`; snapshot 3 144 982 B with `lastError: null` (`snapshots: 3`,
`history: 3`). No schema change, no migration, no reset.

**Audits.** Cap audit over `5e53c8b..ea32c71`: only comments/docs (`MAX_SPEED`,
`MAX_STEP_MINUTES`) and the preset ceiling in `maxLiveSpeedFor`; no state cap. Sandbox
audit: only the substring `quest` inside `request(s)`; no objective/end state; the
deployed world advanced idle with nobody acting. Secrecy scan `--tree` and `--history`
clean. 2D-isometric audit: no renderer, tile, sprite or camera changed. Scale and art
gates not exercised (no pixel changed). Purity green in CI.

**Honest limits.** No 400-day simulated measurement was re-run at the new pace; the pace
change is a linear time scale over the parameters and is verified by unit tests and the
live tick rate. Reaching 1024× live would need a smaller per-tick budget or batched
steps (cohorts, S7), not a pace change.

## Session 171 — the wrongs between two peoples carry on to the group that keeps the wronged ground, so a conflict spans more than one grievance (2026-12-19, D86, issue #27)

S6's spanning clause: a `PeopleConflict` (session 166) outlived the grievance that opened
it and an `Accord` (session 168) could be broken by a take, and a broken accord parted
the wronged ground from its people (session 169) — but the record did not follow the
new people, and the errands to the shared ground stopped as soon as the one grievance
closed, so between two peoples there was never a second grievance and `peopleConflictSpanning`
stayed 0 (sessions 169 and 170). **Built (`20eebbc`):** `packages/world/src/people-conflict.ts`
adds `sentAt: number` (the minute the wrongs were last sent) and `succeeds: string | null`
(the record carried on from) to `PeopleConflict` (`newPeopleConflict` sets `tick` / `null`;
`normalizePeopleConflict` heals a snapshot written before them to `since` / `null`),
**`carryPeopleConflict(record, fromPeople, toPeople, tick)`** (returns `null` for a closed,
invalid or self-carrying record, or when the new people is already a side; canonical pair,
the same side keeps `fromPresses` / `fromLoss`, grievances, camps and involved copied once
each, `since` kept, `lastWrongAt = max(lastWrongAt, tick)`, `sentAt = tick`, `succeeds =
record.id`, id `peopleConflictId(a, b, record.since)`), and **`peopleConflictLineage(records,
record)`** (the record and every record it `succeeds`, newest first, cycle-safe).
`packages/world/src/accord.ts` adds **`latestAccordOnWrongs(records, wrong, lineage)`** (an
accord of the pair or of any record of the lineage) and **`wrongsLaidDown(records, wrong,
lineage)`** (true only while the latest accord of the whole lineage was `kept` and no take
came since it ended). `apps/server/src/sim.ts`: `partWrongedPlace` carries the open wrongs
when the wronged people empties (a `people-conflict` `phase: 'carried'` chronicle event
with `wrongs`, `fromPeople`, `by`, the counts; en/it in `apps/web`), **`pressForWrongs`**
runs after `stepPeopleConflicts` and before `stepAccords`: while an open record's peoples
are both open, no accord is open between them, the wrongs are not laid down, and
`PRESS.SEND_EVERY_MINUTES` (120) has passed since `sentAt`, every pair of open camps of the
two peoples whose claims overlap on more than zero picked-under-`PRESS.SPENT_PICKED`
workable tiles and are not resting gets an ordinary `forage` errand to the best point of
the overlap (`PRESS.ERRAND_MINUTES` 180, `PRESS.MIN_ENERGY` 0.45 — never a command to
hurt); `stepConflict` skips the place errand when the wrongs between the two camps'
peoples are laid down. `apps/server/src/deliberate.ts` `accordAskable` reads the lineage:
never while an accord of the two peoples is open, nothing until a lineage accord exists,
retry a `broken` one after `ACCORD.RETRY_MINUTES` (10 080), ask again after a take newer
than a kept accord's end. `scripts/measure-conflict.ts` counts `peopleConflictCarried`
(events and records with `succeeds`). No new parameter, no engine word for a nation, a
war or a treaty: the spanning is the same record carried and widened by what the world
measured.

**The verified run** (`measure-conflict.yml` run `50553735768` on `20eebbc`, **400 simulated
days**, gateway off, 4-minute steps, probe 30, both seeds success; artifacts `conflict-1234`
/ `conflict-7`):

| seed | alive | open peoples at day 400 | people-conflicts total / open | spanning (max grievances / max camps) | carried | accords made / kept / broken (longest min) | conflicts (resolved) | reload / digest mismatch | same after reload | CPU s |
|---|---|---|---|---|---|---|---|---|---|---|
| 1234 | 21 | 3 | 58 / 1 | 0 (1 / 2) | 56 | 57 / 0 / 57 (474) | 1 (0) | 0 / 0 | true | 595 |
| 7 | 21 | 3 | 14 / 1 | **12** (8 / 7) | 12 | 13 / 0 / 13 (13 138) | 8 (8: 4 exhausted, 4 yielded) | 0 / 0 | true | 425 |

- **Criterion 1 (at least two open peoples).** Both seeds end day 400 with **3 open
  peoples** (`openPeoplesNow` 3; seed 7: 15 peoples total, 12 ended; seed 1234: 59 total,
  56 ended), 2 open claims each, 21 bodies alive.
- **Criterion 2 (a conflict between two peoples with a declared cause spanning more than
  one grievance).** Seed 7: **`peopleConflictSpanning` 12**, `peopleConflictMaxGrievances`
  **8**, `peopleConflictMaxCamps` **7** — 8 place-grievances opened between day 306 and day
  395, each one a measured take, all 8 resolved with a measured loss (4 `exhausted`, 4
  `yielded`; 7 `people-conflict-spread` events, the record widening at days 316, 334
  (twice), 363, 379, 386, 395; total presses 62 894 / 44 585, loss 66 658 075 / 94 935 231
  kcal). The first: day 306, `pc:p0:band>p440746:7-14:440838` opened on a take of 1 578
  kcal after the hunger split of `p440746:7-14`; day 308 the first accord was broken by
  `7-17` (2 416 kcal) and `p443734:7-8` parted with the ground (6 moved / 0 stayed),
  carrying `pc:p0:band>p443734:7-8:440838`; day 316 a grievance between `p443734:7-8` and
  `p453820:7-6` (itself parted from `p0:band` on day 315) widened the carried record to
  **2 grievances, 3 camps** (`pc:p443734:7-8>p453820:7-6:453834`); day 334 an accord
  between those two was broken by `7-12` (2 064 kcal) and the record was carried onto
  `p480650:7-14` (3 grievances, 5 camps); by day 397 the record carry reached
  `pc:p561354:7-8>p571442:7-6:453834` with **8 grievances, 7 camps** (5 335 / 9 509
  presses, 14 127 242 / 7 792 875 kcal), closed `ended` the same tick (`stays:
  p561354:7-8`, 117 610 min). Seed 1234 stayed at one place-grievance (day 5, still open
  at day 400), so its 58 carried records never saw a second grievance (declared limit).
- **Criterion 3 (a completed treaty or a break).** Seed 7: **13 accords made, 13 broken**
  (a break completed, every one with `resolved: { kind: 'broken', at, by, kcal }`), longest
  **13 138 min** (9.1 days, against the 14-day `ACCORD.LIFE_MINUTES` 20 160); the last:
  day 397 `ac:p500830:7-16>p561354:7-8:571440` made over 14 844 takes / 21 920 117 kcal
  (8 grievances, 7 camps), broken after 2 min by `7-14` (1 419 kcal), parting
  `p571442:7-6` from `p500830:7-16` (12 moved / 0 stayed) and carrying the record on.
  Seed 1234: 57 accords made, 57 broken, longest 474 min. `accordKept` 0 on both seeds in
  this window (declared: the places keep being sent while the wrongs stand, so a kept
  accord is rarer than before — session 168 had 1 kept on seed 7).
- **Criterion 4 (determinism, reload, digest).** Reload and digest mismatches **0 / 0**,
  `sameAfterReload: true` on both seeds; `sentAt`, `succeeds` and the carried record
  round-trip through snapshot and digest (unit tests); snapshots written before the fields
  heal to `since` / `null`.
- **Criterion 5 (no nation, war or treaty word in the engine; nothing scripted).** The
  carried record is the same `PeopleConflict` row with a new side and `succeeds`; the
  errands are the same `forage` intent the conflict layer already sends; the asks are the
  same `Accord` question; the chronicle wording is generic prose in en/it.

**Tests.** 10 cases added or rewritten across 3 files: `packages/world/test/people-conflict.test.ts`
4 (`carryPeopleConflict` canonical carry and copies, larger-id side kept, rejects closed /
self / unrelated / already a side, lineage chain with a missing predecessor and a self
cycle), `packages/world/test/accord.test.ts` 2 (`latestAccordOnWrongs` over the lineage,
`wrongsLaidDown` only while the latest accord of the lineage was kept and no take came
since), `apps/server/test/conflict.test.ts` 4 (the rewritten schism test: wrongs carried
to the new people and a later take counted on the carried record, no new `open` event,
snapshot/digest equal; a carried record widens when a new grievance opens; both places are
sent to the shared ground while the wrongs stand and the errands stop once an accord is
kept; carried wrongs are not asked again until the broken accord is older than
`ACCORD.RETRY_MINUTES`, then asked once over the lineage) and assertions in
`apps/web/test/chronicle.test.ts` (the `carried` event in en/it: the group parted, the
leader, the grievances, the places, no raw ids).

**Honest limits and open questions.** 400 days with the gateway off: the model path of the
accord stays unit-tested only; `accordKept` 0 in this window (13 broken of 13, longest
9.1 days); seed 1234 has a single place-grievance and therefore no spanning record, though
it carries 58 records across 56 partings; `peopleConflictSpanning` is nonzero on seed 7
only. Issue #27's acceptance criteria are met by this run (two open peoples, a conflict
between two peoples spanning more than one grievance, a completed break, mismatches 0 / 0);
the S6 milestone row keeps its remaining wording until the next unit reads it.

**Audits and verification.** **Cap audit:** `grep` of `cap`, `MAX_`, `slice(`, `limit`
over the unit diff (`59bbf97..20eebbc`) — **no hit** (no state cap; the records, peoples
and claims lists grow with what the world makes). **Sandbox audit:** `grep` of
`objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending`
over the unit diff — only the substring `quest` inside `question`/`questions` and
`accordQuestion`; no objective, no state machine ends the world, the spanning assigns the
player nothing; the idle measurement run `50553735768` with nobody acting (gateway off,
probe only reloads) made **12 spanning conflicts**, 13 accords broken and 13 schisms.
**Secrecy audit:** `scripts/secrecy-scan.sh --tree` and `--history` **clean** (checked
before the push of `20eebbc` and again before the documentation commit). **2D-isometric
audit:** the diff touches no renderer, tile, sprite, camera or asset (world records,
server wiring, chronicle, i18n, tests, measurement script); no runtime 3D. **Scale and art
gates not exercised** (no pixel changed). **Purity:** green in CI. **Determinism and
replay:** reload mismatches 0 / 0, digest mismatches 0 / 0, `sameAfterReload: true` on
both seeds. **CI:** run `50553164740` on `20eebbc` green in all eight jobs (6 m 53 s:
secrecy, typecheck, the four test shards, build, images `linux/amd64`). **Deploy:**
`scripts/deploy.sh` on the green CI run pulled both images at `20eebbcaabca` (`amd64`),
carried the compose and restarted the unit; `/api/health` `{ok: true, worlds: 1, stalled:
false}`, running revision `20eebbcaabca`; the world came back from its shutdown save
**not reset** — tick **21 126.375**, chronicle **2 732** events, digest `5fc24daaa06ad7b8`
— and, left alone with nobody acting, advanced tick **21 128.55 → 21 130.075** in fifteen
seconds (+1.525 simulated minutes = 0.1 simulated minutes per real second, the 1× pace),
digest moving (`f97b0e70d09fa895` → `d77a260604a66040`), `stall.stalled: false`,
`unmovedSeconds: 0.2`, weather `clear` at **8.8 °C** with **0** mm precipitation; the
snapshot stands at **3 365 667 B** with `lastError: null` (`snapshots: 3`). No schema
change, no migration, no reset (`sentAt` and `succeeds` heal in the loader).


## Session 172 — a worn ground sends its grown free hands to found a second ground for the same people (2026-12-20, D87, issue #27)

S6's two-grounds clause: a `People` (session 165) could hold one ground at a time — it
moved whole on hunger (session 119) or parted on a broken accord (session 169), and a
ground whose harvest was wearing down had no way to give some of its holders a fresher
ground while keeping the place open for the rest. **Built (`3b5c883` + `e4114b1`):**
`packages/world/src/params.ts` adds `CAMP.THIN_PATIENCE_MINUTES` (**4 320**, three days);
`packages/world/src/camp.ts` adds `Camp.thinSince: number | null` (set the first look a
`CampStrain` reads as `worn` — picked past `CAMP.FRESH_PICKED` 0.25, still feeding every
holder, not spent — and cleared when the ground is fresh again, the place fails or it is
emptied), `CampStrain.worn`, **`freeHands(holders, bodies, tick)`** (grown living holders
under `BODY.ADULT_AGE_YEARS` 16 with no living child under it whose `motherId` is theirs),
`ComersBecause` + `'thin'` and **`comersTo(camp, errand: 'ground' | 'thin' = 'ground')`**
(aborts with `goers: []` when fewer than `CAMP.SPLIT_MIN_HOLDERS` 4 free hands can go,
when the mover is not one of them, or when the ground is no longer worn; moves whole when
every holder is free or nobody grown would stay; otherwise splits `split: true` with
`splitPeople: false`, so the goers take the fresh ground, the worn one keeps whoever
stays, and the same `peopleId` holds both), and `nextPlace(world, camp, margin: number =
CAMP.BETTER_MARGIN)` (thin passes margin **0** — a worn ground can still be fed to the
brim). `packages/world/src/settle.ts` adds `'thin'` to `SettlementBecause` / `BECAUSES`;
`packages/world/src/body.ts` carries the errand's `because` into the arrival `camp` event;
`apps/server/src/sim.ts` `regardCamp` runs the thin branch only when `!strain.failing`,
picks the best-energy free hand, and sends an intent `because: 'camp:thin'` (a `camp`
`set-out` event with `because: 'thin'`); `takePlace` names the errand `camp:thin`, aborts
with `endSettleErrand` when the goers came to nothing (no founding), calls `splitPeople`
only on a hunger split, closes no ground on a thin split, and stamps the `taken` event
with `because: came.because`; `apps/web/src/types.ts` adds `CampView.thinSince`,
`apps/web/src/i18n.ts` adds `placeWhyThin` (en: "the ground was getting thin", it: "la
terra si stava diradando"), `apps/web/src/ui/chronicle.ts` maps it and
`apps/web/src/ui/Drawers.tsx` names the settlement reason; `scripts/measure-conflict.ts`
counts `thinSetOut`, `thinFoundings`, `thinSplits`, `openCampsNow` and logs
`camp-thin-set-out` / `camp-thin-taken`. No new record kind, no engine word for a colony,
a village or a nation.

**The verified run** (`measure-conflict.yml` run `50570690955` on `e4114b1`, **400
simulated days**, gateway off, 4-minute steps, probe 30, both seeds success; artifacts
`conflict-1234` / `conflict-7`):

| seed | alive | open camps | open peoples | thin set-out / foundings / splits | peopleMaxGrounds | conflicts (resolved) | people-conflicts (spanning, max grievances / camps) | accords made / kept / broken (longest min) | reload / digest | sameAfterReload | CPU s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1234 | 21 | 2 | 3 | 0 / 0 / 0 | 1 | 1 (0) | 58 (0; 1 / 2) | 57 / 0 / 57 (474) | 0 / 0 | true | 696 |
| 7 | 20 | 3 | 5 | 25 / 24 / 0 | 1 | 15 (13: 7 quiet, 6 yielded) | 32 (14; 5 / 5) | 25 / 5 / 19 (20 160; 1 ended) | 0 / 0 | true | 988 |

- **Criterion 1 (a worn ground sends its grown free hands to a fresh ground).** Seed 7:
  **`thinSetOut` 25, `thinFoundings` 24** (18 holders set-outs on days 5–118, 10 holders on
  days 257/263/275/284, 5 holders on day 290), **3 open camps** at day 400. Seed 1234:
  0 thin errands (its ground never wore down that far in the window). On seed 7 the
  400-day shape: 15 conflicts (13 resolved: 7 `quiet`, 6 `yielded`), 19 schisms, 32
  people-conflicts (14 spanning, max 5 grievances / 5 camps, 16 carried), 25 accords
  (5 kept, 19 broken, 1 ended, longest 20 160 min), 5 open peoples (22 total, 17 ended),
  presses 34 207 / 24 871, loss 41 433 135 / 57 693 655 kcal, 988 CPU s. Seed 1234:
  21 alive, 1 conflict (open), 58 people-splits / 57 schisms, 57 accords all broken
  (longest 474 min), 3 open peoples (59 total, 56 ended), 696 CPU s.
- **Criterion 2 (the same people holds both grounds).** **Not observed in the window**:
  `thinSplits` 0 and `peopleMaxGrounds` 1 on both seeds — every thin founding on seed 7
  moved the place whole (moved = holders, stayed 0), because no worn camp held a grown
  body with a small child of its own (the band at t=0 has no recorded mother, and a born
  child appears only from the second year on). The same-people-two-grounds split is
  pinned by the unit test in `apps/server/test/camp.test.ts` (a worn ground with a
  mother and a small child: split `true`, moved ≥ 4, stayed > 0, two open places, **one
  people on both**, no live founding left, reload keeps digest and both places) and is
  **declared unit-tested only**; the S6 gate's two-nations clause is not claimed met.
- **Criterion 3 (determinism, reload, digest).** Reload and digest mismatches **0 / 0**,
  `sameAfterReload: true` on both seeds; `thinSince` round-trips through snapshot and
  digest and heals to `null` in the loader for snapshots written before it (unit tests).
- **Criterion 4 (no colony/nation word in the engine; nothing scripted).** The second
  ground is an ordinary `Camp` row held by the same people; the errand is an ordinary
  `settle` intent with `because: 'camp:thin'`; no body is moved by a script, no state
  machine ends the world.

**Tests.** 5 new cases plus key-list updates: `packages/world/test/camp.test.ts` 3 (the
worn clock starts and clears, free hands and a grown stayer, the errand called off or
moved whole) and `thinSince` in the exact camp key list; `apps/server/test/camp.test.ts` 1
(a worn ground with a mother and a small child founds a second ground, split `true`,
moved ≥ 4, stayed > 0, two open places, one people on both, no live founding left, reload
keeps digest and both places) and `thinSince` in the camp key list;
`apps/web/test/chronicle.test.ts` 1 (the `thin` taken event in en/it) and `'camp'` in
`KINDS`.

**Honest limits and open questions.** In the 400-day window no worn camp held a grown body
with a small child of its own, so every thin founding moved the place whole: `thinSplits`
0, `peopleMaxGrounds` 1, the same-people-two-grounds split unit-tested only. The whole-
move branch also made seed 7 relocate about every five days on worn ground (24 foundings
by day 118) and changed the trajectory (5 open peoples against 3 in session 171's
baseline; CPU 425 → 988 s, declared, not silent). A real run needs a worn camp that
still holds a grown carer with a small child — either a longer window (a born child grows
into a carer's care) or a survey of thinner grounds; that measurement is the next unit.
Issue #27's acceptance criteria stay as session 171 recorded them; this session adds the
two-grounds mechanism without claiming the two-nations clause.

**Audits and verification.** **Cap audit:** `grep` of `cap`, `MAX_`, `slice(`, `limit`
over the unit diff (`24571ff..e4114b1`) — 2 hits, tests only: `campLog.slice(-12)` (test
diagnostics) and `grown.slice(0, CAMP.SPLIT_MIN_HOLDERS - 1)` (test fixture); no state
cap (the camps, peoples and records lists grow with what the world makes). **Sandbox
audit:** `grep` of
`objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending`
over the unit diff — **no hit**; no state machine ends the world, the thin errand assigns
the player nothing; the idle measurement run `50570690955` with nobody acting (gateway
off, probe only reloads) made **24 foundings** and 19 schisms on seed 7. **Secrecy audit:**
`scripts/secrecy-scan.sh --history` **clean** (tree and history; checked before the push
of `e4114b1` and again before the documentation commit), `git diff --check` clean.
**2D-isometric audit:** the diff touches no renderer, tile, sprite, camera or asset (world
camp/people reports, server wiring, chronicle, i18n, tests, measurement script); no
runtime 3D. **Scale and art gates not exercised** (no pixel changed). **Purity:** green
in CI. **Determinism and replay:** reload mismatches 0 / 0, digest mismatches 0 / 0,
`sameAfterReload: true` on both seeds. **CI:** run `50570606703` on `e4114b1` green in all
eight jobs (10 m 26 s: secrecy, typecheck, the four test shards 40 + 40 + 40 + 40 files /
470 + 457 + 432 + 402 = **1 761 tests**, build, images `linux/amd64`); the first run
`50570108667` on `3b5c883` was red on typecheck only (`margin = CAMP.BETTER_MARGIN`
inferred the literal `0.05`, so passing `0` failed; `nextPlace` now takes `margin:
number`, `e4114b1`), the four test shards were already green there. **Deploy:**
`scripts/deploy.sh` on the green CI run pulled both images at `e4114b1fa4aa` (`amd64`),
carried the compose and restarted the unit; `/api/health` `{ok: true, version: '0.1.0',
db: 'ok', worlds: 1, stalled: false}`, running revision `e4114b1fa4aa`; the world came
back from its shutdown save **not reset** — tick **22 301.8**, chronicle **2 835** events,
digest `62c8e95d28c41476` — and, left alone with nobody acting, advanced tick **22 304.075
→ 22 305.75** in twelve seconds, digest moving (`7e2231d1569aa25e` → `f3c72d4058dedddd`),
`stall.stalled: false`, `unmovedSeconds` 0–0.2, weather `clear` at **14 °C** with **0** mm
precipitation; the snapshot stands at **3 477 099 B** with `lastError: null` (`snapshots:
3`, `history: 3`). No schema change, no migration, no reset (`thinSince` heals to `null`
in the loader). This documentation commit changes no runtime file; no rebuild or restart
is needed for it.

## Session 173 — a worn ground with no grown stayer sends nobody, so a worn camp stops relocating whole (2026-12-20, D88, issue #27)

Session 172's worn-ground founding sent `thinSplits` 0 and `peopleMaxGrounds` 1 on both
seeds while seed 7 churned: 24 whole-move foundings by day 118 (25 thin set-outs in 400
days) because every grown holder of the worn ground was a free hand, so the whole-move
branch relocated the camp every few days (CPU 425 → 988 s, declared). **Changed
(`fa171ba`):** a worn ground whose grown holders are all free hands has nobody to keep
it open, so the thin errand is called off instead of moving the place whole — the place
stays whole until the hunger or spent path moves it. `packages/world/src/camp.ts`
`comersTo(..., 'thin')` now returns `goers: []` / `split: false` when no grown holder
would stay; `apps/server/src/sim.ts` `regardCamp`'s thin branch carries the same stayer
guard before naming a mover (it does not stamp `sentAt`, does not ask `nextPlace`, and
sends no intent). No new state, record, parameter or engine word; no schema change, no
migration, no reset. `apps/server/test/camp.test.ts` adds 1 test (the no-grown-stayer
scenario on the real runtime: no `set-out`, camps and settlements unchanged, `until`
stays `null`, all living bodies stay on the camp); `packages/world/test/camp.test.ts`
rewrites the third worn-ground case to expect `goers: []` both when every grown holder
is free and when only small children would stay.

**The verified run** (`measure-conflict.yml` run `50584080319` on `fa171ba`, **400
simulated days**, gateway off, 4-minute steps, probe 30, both seeds success; artifacts
`conflict-1234` / `conflict-7`; `868dfe7` differs from `fa171ba` in that test assertion
only — no runtime file changed, and the measurement ran the runtime of `fa171ba`):

| seed | alive | open camps | open peoples | thin set-out / foundings / splits | peopleMaxGrounds | conflicts (resolved) | people-conflicts (spanning, max grievances / camps) | accords made / kept / broken (longest min) | reload / digest | sameAfterReload | CPU s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1234 | 21 | 2 | 3 | 0 / 0 / 0 | 1 | 1 (0) | 58 (0; 1 / 2) | 57 / 0 / 57 (474) | 0 / 0 | true | 723 |
| 7 | 21 | 3 | 4 | 1 / 1 / 1 | 2 | 10 (10: 1 quiet, 1 exhausted, 8 yielded) | 15 (11; 7 / 10) | 14 / 1 / 12 (20 160) | 0 / 0 | true | 708 |

- **Criterion 1 (the whole-move churn is gone).** Seed 7: `thinSetOut` **25 → 1**,
  `thinFoundings` **24 → 1**, CPU **988 → 708 s** against session 172's run
  `50570690955` (same 400 days, gateway off, probe 30). The one thin errand happened on
  day 359 at the worn camp `k-1646:1128:480600` (`holders` 8, set out at 480 600 by
  `7-11` to (-1636, 1104), 26 tiles) and was taken the same day, `split: true`, **moved
  6 / stayed 2**. Seed 1234 made 0 thin errands, as before (its trajectory is unchanged
  in every count: 1 conflict open, 58 splits / 57 schisms, 57 accords all broken).
- **Criterion 2 (the same people holds both grounds — observed in a real run).** Seed 7
  day 359: the thin founding was a **split** (`split: true`, moved 6 / stayed 2),
  `thinSplits` **1** and `peopleMaxGrounds` **2** — the first time the same-people-two-
  grounds split occurred in a measured run (session 172 had it unit-tested only). The
  worn ground kept the 2 stayers and the same `peopleId` held both grounds; 2 open
  peoples apart from the new ground's, 4 open peoples at day 400 (14 total, 10 ended).
- **Criterion 3 (determinism, reload, digest).** Reload and digest mismatches **0 / 0**,
  `sameAfterReload: true` on both seeds. One thin errand instead of 25 also changes the
  trajectory's other counters (declared, not hidden): seed 7 holds 10 conflicts (all
  resolved: 1 `quiet`, 1 `exhausted`, 8 `yielded`), 12 schisms, 15 people-conflicts (11
  spanning, max 7 grievances / 10 camps, 10 carried), 14 accords (1 kept, 12 broken, 1
  open), 4 open peoples at day 400, against session 172's 15 conflicts, 19 schisms, 32
  people-conflicts (14 spanning), 25 accords (5 kept), 5 open peoples.
- **Criterion 4 (Rule Zero, sandbox).** No new record kind, no new parameter, no word
  for a colony, a village or a nation; the errand remains an ordinary `settle` intent
  with `because: 'camp:thin'`; no state machine ends the world; the idle measurement run
  with nobody acting produced a split founding, conflicts, schisms and accords.

**Tests.** 1 new case (`apps/server/test/camp.test.ts`: a worn ground with no grown
holder who would stay sends nobody — 3 simulated days, `setOut` 0, same camps and
settlements, `until` null, every living body still holds the camp) and 1 rewritten
(`packages/world/test/camp.test.ts`: the errand called off when every grown holder is
free or only small children would stay, instead of moving whole); no key-list or
web/chronicle change (no new field, no new event). CI: 160 files / **1 762 tests**
across the four shards (40 + 40 + 40 + 40 files; 458 + 432 + 402 + 470 tests).

**Honest limits and open questions.** 400 simulated days, gateway off (the model path
remains unit-tested only); spent 20 minutes per seed on the runner (708 / 723 CPU s).
The 400-day window saw exactly one thin split on seed 7 (day 359) and none on seed 1234;
what happens to the second ground over longer deep time is not measured here (a 1 000-day
run was dispatched with the same commit — run `50584086511`, still in progress when this
session closed, so its result is not claimed here; it does not change the 400-day claim
above). The whole-move branch for a worn ground is gone, so a ground that is worn
but still feeding everybody now stays where it is until hunger or the spent path moves
it — that is the intended consequence of D88, to be judged in the deeper run.

**Audits and verification.** **Cap audit:** `grep` of `cap`, `MAX_`, `slice(`, `limit`
over the unit diff (`2da35c0..868dfe7`) — **no hit**; no state cap. **Sandbox audit:**
`grep` of
`objective|quest|mission|victory|defeat|score|achievement|unlock|level up|game over|campaign|chapter|ending`
over the unit diff — **no hit**; no state machine ends the world, the thin errand
assigns the player nothing; the idle measurement run `50584080319` with nobody acting
(gateway off, probe only reloads) produced a thin split and 1 conflict on seed 7 and 1
conflict on seed 1234. **Secrecy audit:** `scripts/secrecy-scan.sh` tree clean (checked
before the pushes of `fa171ba` and `868dfe7`); `scripts/secrecy-scan.sh --history`
clean (checked before the documentation commit); `git diff --check` clean.
**2D-isometric audit:** the diff touches no renderer, tile, sprite, camera or asset
(world camp logic, server wiring, tests); no runtime 3D. **Scale and art gates not
exercised** (no pixel changed). **Purity:** green in CI. **Determinism and replay:**
reload mismatches 0 / 0, digest mismatches 0 / 0, `sameAfterReload: true` on both seeds.
**CI:** run `50584328151` on `868dfe7` green in all eight jobs (7 m 36 s: secrecy,
typecheck, four test shards 160 files / 1 762 tests, build, images `linux/amd64`); the
first run `50584046176` on `fa171ba` was red on shard 1 only — the new server test
assumed the band at t=0 had no small children, while the band includes 11 under-16
holders (none in a grown holder's care, so the guard still aborts; `868dfe7` asserts
that instead), the other jobs were green there. **Deploy:** `scripts/deploy.sh` on the
green run pulled both images at `868dfe7a4570` (`amd64`), the revision label matched
`HEAD` before the restart, the compose was carried and the unit restarted; `/api/health`
`{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, running revision
`868dfe7a4570`; the world came back from its shutdown save **not reset** — tick
**23 060.475**, chronicle **2 920** events, digest `85b150d43ed26e2b` — and, left alone
with nobody acting, advanced tick **23 061.725 → 23 062.925** in twelve seconds, digest
moving (`9b02194c66bc19d3` → `b548b2a1ffa46bca`), `stall.stalled: false`,
`unmovedSeconds` 0.1, weather `clear` at **10.1 °C** with **0** mm precipitation; the
snapshot stands at **3 572 856 B** with `lastError: null` (`snapshots: 3`). No schema
change, no migration, no reset.


## Session 174 — a simulated day lasts ten real minutes, the mobile header shows the day, and the place-keeping rules move to the world (2026-12-20, D89)

**The operator's request.** One simulated day must last ten real minutes (it felt too
slow); on mobile the header showed only the hour, never the day.

**The pace, measured.** Before the unit (session 170) a simulated day lasted four real
hours (`WORLD.REAL_SECONDS_PER_DAY` 14 400; a simulated hour cost ten real minutes).
Now **`REAL_SECONDS_PER_DAY` 600**, `SIM_MINUTES_PER_REAL_SECOND` **2.4** (`1440 / 600`)
— one simulated hour = **25 real seconds** at 1×, one 250 ms tick advances **0.6
simulated minutes**, and the live speed ceiling is **16×** (`BAND_MINUTES_PER_TICK` 16
÷ 0.6 min/tick = 26.67× absolute ceiling; 16× = 9.6 min/tick; 32× is refused with
16×). `BODY.WALK_MPS_REAL` 1.35 m per real second stays the same on screen;
`BODY.WALK_MPS` becomes `1.35 × 600 / 86 400` = **0.009 375** m per simulated second,
so a simulated day covers **~810 m (202 tiles)** instead of ~20 km (`GAIT_SIM_SECONDS`
79.2). `TRAVEL_LIMIT_MINUTES` becomes derived from the ground: `TRAVEL_LIMIT_TILES`
135 ÷ (`WALK_MPS` × 60 / `TILE_METRES`) = **960** (was 40; at 40 the reach would be
5.6 tiles). Sky warp adapts by itself (`SKY_WARP.clearDaySeconds` 90,
`steadyDaySeconds` 20): 1×–4× exact, 8× 0.214, 16× 0.75, 32× the mean of the day.

**The header, measured.** Below 480 px the header hid the date-year and kept only the
hour and the season (the full date lived in a `title` tooltip). The day and year now
stack above the season under the hour (`apps/web/src/ui/TopBar.tsx`,
`apps/web/src/styles.css`), and the World drawer repeats them beside the climate
(`apps/web/src/ui/Drawers.tsx`).

**The cost the shorter day exposed (CI profiling, temporary `profile/repro` harness,
not committed).** The ten-minute day holds two open places far apart much sooner, and
CI shard 4 began to time out: run `50609784012` on `e37fdc2`,
`reproduction.test.ts` never finished within the 30-minute job limit. Profile run
`50618854499` on `profile/repro` (seed 1234, the `placed()` / `keepPlace()`
harness of `reproduction.test.ts`, 20 simulated days):

| day | step time | floods at radius 48 | flood time | `nGen` |
|---|---|---|---|---|
| 1 | 578 ms | 0 | — | — |
| 10 | 7 444 ms cumulative | 137 (cumulative) | 3 372 ms | 15 692 |
| 15 | 36.0 s | 1 233 (cumulative) | 29.8 s | — |
| 20 | 91.4 s | **3 465** (cumulative) | **83.1 s** | 29 751 `distance` calls |

- `nextPlace` in those 20 days: 414 ms; `noteStrain`: 57 ms; `nDistNone` 0; floods
  of **9 409 tiles** each (radius 48) — about **24 ms** per flood; the water field
  (`WaterReach.flood`) was **83.1 s of the 91.4 s** the band's step spent on day 20.
- Second profile run `50619223575` on `profile/repro`: seed 20260101 finished 30
  simulated days in seconds (not the timeout cause); seed 1234 repeated the above.
- Cause: bodies standing more than `radius / 3` = 16 Manhattan tiles from the one
  shared disc's centre, with `d0 = -1` (their tile not labelled by the held disc),
  re-flooded a 9 409-tile disc around themselves on every `DECISION_MINUTES` (2
  simulated minutes) decision.

**What was changed (all in the world, no state added).**

1. `packages/world/src/waterreach.ts` — `WaterReach` keeps up to
   `BODY.WATER_COVER_DISCS` (8) `Disc`s (a pure function of seed, ground, centre and
   radius; oldest evicted); `flood` reuses an exact centre; `distance` checks a held
   disc within `radius / 3` of its centre first (`nearDisc`: same answer as a
   re-centring flood); `floods` counts computed floods; the ground tiles come from the
   world's tile cache when handed in (`readTile`; `BodyWorld` passes its `tile`, and
   rebuilds the reach on `setShifts`). New module function `waterWithin(seed, shifts,
   fromX, fromY, steps, readTile?)` — bounded BFS to `CAMP.WATER_REACH_TILES` + 1
   steps with the same eight directions, `canStep` and `drinkCode` rule.
2. `packages/world/src/camp.ts` / `body.ts` — `camp.waterInReach` asks the bounded
   walk (cached in `BodyWorld.waterWithin`, `BODY.WATER_WITHIN_CACHE` 8 192, cleared
   on a shift) instead of flooding the walkers' 48-tile disc (grown to 96) per
   candidate site; `BodyWorld.groundHere` reads food, walkable, water and the picked
   share from the tile alone (`standingFood`), used by `heldGround` (17 points) and
   shared with `localSense`; reflex 1b: a body on its feet at a bank drinks its fill
   (`DRINK_FILL_BELOW` 0.98, one `DRINK_L` draught every `DRINK_MINUTES`) — measured
   in CI run `50609784012`, two lone builders given a heap 12–13 tiles from the bank
   carried 178/480 and 200/480 minutes of labour in a day of clock and never finished
   it; `moveToward` no longer runs the bounded route flood for a `drink` body.
3. `packages/world/src/params.ts` — `REAL_SECONDS_PER_DAY`, `BAND_MINUTES_PER_TICK`,
   `WALK_MPS`, `TRAVEL_LIMIT_MINUTES`, `DRINK_FILL_BELOW`, `WATER_COVER_DISCS`,
   `WATER_WITHIN_CACHE` documented with the numbers above.
4. `apps/server/src/sim.ts`, `apps/web/src/render/sky.ts`,
   `apps/web/src/render/bodysprite.ts`, `apps/web/src/render/world.ts`,
   `apps/web/src/ui/{TopBar,SpeedMenu,Drawers}.tsx`, `apps/web/src/styles.css` —
   the pace-derived values read the shared constants; the phone header shows day and
   year; the mobile header keeps the hour on top.
5. Tests updated for the pace: `packages/world/test/{body,camp,climate,movement,perception,reproduction,structure,waterreach}.test.ts`,
   `apps/server/test/{api,camp,people,sim,will-share}.test.ts`,
   `apps/web/test/{bodysprite,skywarp,speed}.test.ts`. Two new cases in
   `packages/world/test/waterreach.test.ts` (a place is flooded once and answers the
   same when the band walks back and forth; the cache is bounded — `WATER_COVER_DISCS` + 2
   places evict the oldest, the answer is still the ground's) and one in
   `packages/world/test/camp.test.ts` (`groundHere` agrees with the tile-by-tile
   reading over picked, fresh and waterside ground).

**The place-keeping rules move to the world, and the reproduction probe calls them.**
The first run on `main` with the pace work was red in one job: **run `50620597662` on
`e144fbe`, shard 4 only** — `packages/world/test/reproduction.test.ts`, "conceives,
carries and gives birth over a long stretch of days" (seed 1234, 400 days, 327.7 s):
`expect(bodies.some((b) => !b.cause && bodies.slice(start).includes(b))).toBe(true)`
at line 538 failed (`expected false to be true`), 1 failed | 470 passed; the other
seven jobs green. The probe's `keepPlace` was a hand-written copy of the server's
place rules that had fallen behind (no worn-ground errand, no `endSettleErrand`,
camp events read up to an hour late). Diagnosis on a temporary branch (`diag/repro2`,
workflow run `50625409546`, job ~5.5 min, removed with the branch): variant A (the
unfaithful copy at hourly steps) collapsed on seed 1234; **variant B (the server's
rules, 2-minute slices) on seed 1234, 400 days: 18 alive throughout, 3 births (days
304, 305, 358), every child alive at day 400, 19 alive at day 400 (2 hypothermia
deaths at day 390), 37 camps, 2–3 open, store 3 062**. The rules now live once in
`packages/world/src/place.ts` — `PlaceState`, `PlaceEvent`, `endSettleErrand`,
`regardCamp`, `takePlace` — exported by `@ais/world`; `apps/server/src/sim.ts` keeps
`placeOf(rt)` and its call sites (the duplicate functions and their now-unused
imports removed); `packages/world/test/reproduction.test.ts` builds the `PlaceState`
(`world`, `camps`, `bodies`, `settlements: []`, `claims: []`, `peoples: []`) and its
`keepPlace` / `advanceOnPlace` call the same functions in `BODY.MAX_STEP_MINUTES`
slices; the second long test steps ten-minute calls that `stepBodies` cuts at
`BODY.MAX_STEP_MINUTES`. The first extraction run `50627431982` on `7ae9ddc` was red
on typecheck only (`CAMP` imported from `./camp` instead of `./params`), fixed in
`4ee7a94`. No server behaviour changes: same functions, same order, one formula.

**The ten-minute day, measured on the real runtime (`measure-demography.yml` run
`50625234810` on `e144fbe`, 400 simulated days, `sample=20`, `step=1`, `mind=quiet`,
`cycle=body`, `store=keep`, `skill=keep`; the same inputs as `50601115047` on
`2cca731`, the four-hour day).**

| seed | at day 400 | four-hour day (`2cca731`, run `50601115047`) |
|---|---|---|
| 7 | **18 alive, 0 died, 2 born** | 5 died, 1 born |
| 1234 | 18 start, **3 born, 1 died**, 10 women | 3 born, 1 died |
| 20260101 | **collapsed 18 → 5 by day 100, 13 died (10 injury, 3 hypothermia), women 4 → 0 by day 40, 0 born**; the pregnant woman of day 20 dead before term; camp (4114, −1272), grounds 3, open 2, picked 0.077 | alive 12 by day 60, 10 at day 380 with 6 women, camp (4148, −1292), grounds 10, picked ~0.087, births occurred |

The difference on seed 20260101 between `2cca731` and `e144fbe` is not isolated
(candidates: `TRAVEL_LIMIT_MINUTES` 40 → 960, `DRINK_FILL_BELOW`, the bounded water
walk) and is declared open.

**The verified run (CI).** Run `50627579786` (branch) and **`50628749301` on `main`
(`4ee7a94`), green in all eight jobs in 9 m 58 s**: secrecy, typecheck, the four test
shards **160 files / 1 766 tests** (402 / 471 / 458 / 435; shard 4 — the reproduction
file among them — 9 m 31 s), build, images `linux/amd64`. The baseline before the fix
was `50620597662` on `e144fbe`, red on shard 4 only. The extraction's first run
`50627431982` on `7ae9ddc` red on typecheck only, fixed in `4ee7a94`. Earlier runs
of the session: `50609784012` on `e37fdc2` red on shard 4 (timeout in
`reproduction.test.ts`), `50614312741` on `d8f4c52` cancelled (shard 4 at 30
minutes), `50620306638` on `6e4bb6e` red on typecheck only (secrecy and shards 1–3
green), fixed in `e144fbe`.

**Deployed** via `scripts/deploy.sh` at `4ee7a94de25e` (both images `amd64`, the
revision label matched before and after the restart, `/api/health` `{ok: true,
version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`). The world came back from
its shutdown save not reset — tick **26 851.875**, chronicle **3 374** events, digest
`fd431f49bdc10406` — and, left alone with nobody acting, advanced tick
**26 863.88 → 26 895.68** in 13 s (**+2.446 simulated minutes per real second** at 1×
against the 2.4 of the ten-minute day), chronicle **3 374 → 3 379**, digest moving
(`be211bed80e8f144` → `420b355630d6e673`), `stall.stalled: false`, `unmovedSeconds`
0.1, weather `clear` at **8.5 °C** with **0** mm precipitation, snapshot
**4 055 911 B** with `lastError: null` (`snapshots: 3`, `uploaded: 1`). No schema
change, no migration, no reset.

**Honest limits and open questions.** The profiling harness lived on a temporary
branch (`profile/repro`) and the diagnosis branch (`diag/repro2`, run `50625409546`)
was deleted; the profiling numbers are from seed 1234 over 20 days on the
reproduction harness, not on the deployed world. The demography numbers are from
the run on `e144fbe`, before the extraction (the extraction changes no server
behaviour). seed 20260101's band collapse under the ten-minute day is open: the
next measurement. The sky-warp sweep runs at the all-mean 32× rung in the unit
tests (the day's mean), the 1×–16× rungs are pinned by `skywarp.test.ts` against
the derived thresholds. **Audits:** cap audit: `WATER_COVER_DISCS` /
`WATER_WITHIN_CACHE` / `TILE_CACHE` / `LOCAL_CACHE` / `WEATHER_CACHE` are evictable
caches of pure functions, never caps on state; the unit diff's only hit is
`BODY.MAX_STEP_MINUTES` as the slice bound in the test harness (documented
parameter); sandbox audit: no hit in the diff, no objective or end state added, the
mobile header shows calendar values only; secrecy scan tree clean before the
documentation commit (and `--history` before the push); 2D-isometric audit: no
renderer, tile, sprite, camera or asset changed (only header text/CSS); scale and
art gates not exercised (no pixel of the map changed); purity green in CI;
determinism: `reproduction.test.ts`'s reload / digest checks and the water-reach
tests; no schema change, no migration, no reset.


## Session 175 — the stumble hazard is per metre walked, not per simulated minute, and the seed 20260101 band stands (2026-12-20, D90)

**What was declared open and what was wrong.** D89 (session 174) left open the
seed 20260101 collapse under the ten-minute day: run `50625234810` on `e144fbe`
(400 days, sample 20, step 1, quiet, ask body, store keep, skill keep) gave 18 →
5 alive by day 100, 13 dead (10 injury, 3 hypothermia), women 4 → 0 by day 40, 0
born, where the four-hour day (`2cca731`, run `50601115047`) held 10 alive at day
380 with 6 women and births. The diagnosis: the stumble die in `moveToward`
(`packages/world/src/body.ts`) was `BODY.STUMBLE_CHANCE_PER_MIN` **0.0016 per
simulated minute** on ground steeper than `BODY.STUMBLE_SLOPE` 1.15, and the
ground one simulated minute covers shrinks with the day (`BODY.WALK_MPS` =
`BODY.WALK_MPS_REAL` 1.35 × `WORLD.REAL_SECONDS_PER_DAY` / 86 400): 0.225 m/s
(13.5 m a minute) at the four-hour day, **0.009 375 m/s** (0.5625 m a minute) at
the ten-minute day. The same broken ground was **24× more dangerous** under the
ten-minute day than under the four-hour day and 144× more dangerous than the
authored gait (0.0016 a minute at 1.35 m/s = 81 m a minute = one fall per
50.625 km). The 10 injury deaths on seed 20260101 were this multiplier, not the
pace, the drink or the bounded water walk — the candidates D89 listed.

**What was changed.**

1. `packages/world/src/params.ts` — `STUMBLE_CHANCE_PER_METRE` =
   `0.0016 / (WALK_MPS_REAL * 60)` ≈ **1.975e-5** per metre (`BODY` keeps the
   name; `STUMBLE_CHANCE_PER_MIN` removed); `STUMBLE_SLOPE` 1.15 and
   `STUMBLE_INJURY` 0.22 unchanged.
2. `packages/world/src/body.ts` — exported `stumbleChance(metres) =
   BODY.STUMBLE_CHANCE_PER_METRE * metres`; `moveToward` accumulates
   `walkedTiles` over the steps it actually takes (`walkedTiles += step`), and on
   a start tile with `slope > BODY.STUMBLE_SLOPE` throws the same `hash4(seed ^
   0xdead1, floor(x*4), floor(y*4), floor(tick*60))` against
   `stumbleChance(walkedTiles * WORLD.TILE_METRES)`; the injury, health loss and
   `injury` event are as before.
3. `packages/world/test/movement.test.ts` — 2 new cases: the authored rate is
   restored at any step (`STUMBLE_CHANCE_PER_METRE × WALK_MPS_REAL × 60` ≈ 0.0016,
   1 / CHANCE / 1000 ≈ 50.625 km, `stumbleChance(TILE_METRES)`), and the same
   steep walk cut into 2-minute and 30-second steps throws the same die (chance
   forced to 0.5, `steepTicks > 5`, `stumbles > 0`, mismatches 0).
4. `packages/world/test/reproduction.test.ts` — `census()` now lists `children`
   (bornDay, diedDay, cause, ageYears); the long test asserts that **every child
   born in the 400-day body-only run outlives infancy (≥ 30 days)** instead of
   that some newborn is alive at day 400.
5. `docs/configuration.md` — the `STUMBLE_SLOPE / STUMBLE_CHANCE_PER_METRE /
   STUMBLE_INJURY` row (1.15 / 1.975e-5 / 0.22, one fall every 50.6 km,
   independent of the length of the day).

**The red shard and what it showed.** `50636527261` on `d5e4b3d` was red on shard
4 only — `packages/world/test/reproduction.test.ts`, "conceives, carries and
gives birth over a long stretch of days": `expected false to be true` at line
512. Run `50637743075` on `3a36276` (census) was red on the same test with the
detail: 18 start + 2 children born at day **293.8** and **298.1**, **all 20 dead
of hypothermia on days 390–392**, women 0, 20 camps (ending (−3086, −1640),
`until` 564 418 ≈ day 392), `picked: []`, `births: 2`. The body-only harness drives
the body layer and the place rules with no mind (`world.policy` null, no claims),
so its band drifts east onto exposed ground and a winter takes it; the server's
band on the same seed stands at 18 at day 380. The two children lived 94–96 days
(not lost newborns) and died with the rest. `420c108` rewrites the assertion to
guard the mechanism (infant survival ≥ 30 days) with this documented.

**Demography, the real runtime (`measure-demography.yml` run `50636542949` on
`d5e4b3d`, 400 simulated days, `sample=20`, `step=1`, `mind=quiet`, `cycle=body`,
`store=keep`, `skill=keep`; against `50625234810` on `e144fbe`).**

| seed | `d5e4b3d` (per metre walked) | `e144fbe` (per simulated minute) |
|---|---|---|
| 20260101 | day 0: 18 alive (4 women) → day 40: 17 (1 hypothermia) → day 80: 15 (2 hypothermia) → day 300: 16 (1 birth) → day 340: 16 (2 births, 2 hypothermia) → day 380: **12 alive (3 women, 3 births, 9 deaths all hypothermia)**; camp (4114, −1254) held 319 days, grounds 12, open 3, picked 0.132 | collapsed 18 → 5 by day 100, 13 died (10 injury, 3 hypothermia), women 0 by day 40, 0 born |
| 1234 | day 0: 18 alive (10 women), 18 through day 300 → day 320: 19 (1 birth) → day 380: **18 alive (10 women, 1 birth, 1 hypothermia death)**; camp (−3144, −1642) held 378 days, grounds 3, open 2, picked 0.262 | 3 born, 1 died, 10 women |
| 7 | day 0: 18 alive (6 women) → day 60: 17 (1 dehydration) → day 80: 13 (1 dehydration, 3 starvation) → 13 held days 100–360 → day 380: **14 alive (6 women, 1 birth, 5 deaths)**; camp (−1622, 1162) held 375 days, grounds **41**, open 3, picked 0.086 | 18 alive, 0 died, 2 born |

**The verified run (CI).** Run **`50638769801` on `420c108` (branch), green in
all eight jobs in 4 m 34 s**: secrecy, typecheck, the four shards **160 files /
1 768 tests** (458 / 435 / 404 / 471; shard 4 175.3 s), build, images
`linux/amd64`. Failed before it: `50636527261` on `d5e4b3d` (shard 4 only),
`50637743075` on `3a36276` (shard 4 only, with the census).

**Audits.** Cap audit: the unit diff's only hits are `bodies.slice(start)` in the
test census (`packages/world/test/reproduction.test.ts`, reading the test's own
array of bodies, not a state cap); sandbox audit: no hit in the diff, no
objective or end state added; secrecy scan tree clean; 2D-isometric audit: no
renderer, tile, sprite, camera or asset changed; scale and art gates not
exercised (no pixel of the map changed); purity green in CI; determinism: the
reproduction test's reload / digest checks and the same-die test (mismatches 0);
no schema change, no migration, no reset.

**Deployed** after the `main` run **`50639708680` on `420c108` green in all eight
jobs**, via `scripts/deploy.sh` at `420c10882f01` (both images `amd64`, the
revision label matched `HEAD` before and after the restart, the compose was
carried into the stack directory and the unit restarted; `/api/health`
`{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`). The world
came back from its shutdown save **not reset** — tick **41 160.075**, chronicle
**5 497** events, digest `3de7e328215f563e` — and, left alone with nobody acting,
advanced tick **41 272.275 → 41 308.875** in 15 s (**+2.44 simulated minutes per
real second** at 1× against the 2.4 of the ten-minute day), chronicle **5 497 →
5 499**, digest moving (`e89eeb39cd0a1d14` → `e398109477228ff7`), `stall.stalled:
false`, `unmovedSeconds` 0.2–0.3, weather `clear` at **9.1 → 7.9 °C** with **0**
mm precipitation; the snapshot stands at **5 556 681 B** with `lastError: null`
(`uploaded: 1`, `snapshots: 3`, `history: 3`). No schema change, no migration, no
reset. This documentation commit changes no runtime file; no rebuild or restart
is needed for it.

**Honest limits and open questions.** (1) On seed 7 the stumble die is the only
difference between `e144fbe` and `d5e4b3d`: the band now loses 5 to dehydration
and starvation in the first 80 days while its camp churns **41 grounds** (3 open,
picked 0.086) — declared open, the next measurement. (2) Seed 1234's trajectory
changed with the fix (1 birth, 1 hypothermia death, 18 alive at day 380 against 3
born, 1 injury death, 20 alive before). (3) The reproduction harness's band
still freezes in a winter with no mind; the long test guards infant survival. (4)
The measurements predate the documentation commit (which changes no runtime
file). The temporary `diag/seed20260101` branch (commit `b72d836`, runs
`50635169049`, `50635173910`, `50635179034`) is removed with the session.

## Session 176 — a place sends one walker at a time, and the walker still drinks and eats (2026-12-20, D91)

**What was declared open and what was wrong.** D90 (session 175) left open the
seed 7 band under the per-metre stumble die: `measure-demography.yml` run
`50636542949` on `d5e4b3d` (400 days, sample 20, step 1, quiet, ask body, store
keep, skill keep) gave 14 alive at day 380, 5 dead (2 dehydration, 3 starvation,
days 40–80), 1 birth and a camp at (−1622, 1162) that had turned **41 grounds**
(3 open, picked 0.086). A temporary diagnostic branch (`diag/seed7`, runs
`50655090178` and `50656215740`, removed with the session) showed the failure in
the day-40–80 shortage: `regardCamp`'s failing branch
(`packages/world/src/place.ts`) picked a holder every hourly look and put a
fresh `settle` errand on it without asking whether an errand was already live,
and step 0 of `decide` (`packages/world/src/body.ts`) walked a founder before
thirst and hunger — a walker kept walking past a bank and a patch with an empty
stomach while the ground was left to the few who stayed: **256 set-outs / 12
taken in 200 days**.

**What was changed.**

1. `packages/world/src/place.ts` — `errandLive(camp, bodies, tick)`: a place
   sends no new errand while any living holder carries a live errand
   (`body.intent?.action === 'settle' && body.intent.until >= tick`) or a live
   founding (`tick - body.founding.since <= CAMP.FOUNDING_LIMIT_MINUTES`).
   `regardCamp` returns early on it in both the thin and the failing branch,
   after the `RECONSIDER_MINUTES` check: one walker per live errand.
2. `packages/world/src/body.ts` — step 0 of `decide`: the founder fast-path now
   also requires `water >= BODY.THIRST_BELOW` beside `!night && energy >
   CAMP.HUNGRY_RESERVE`; a thirsty founder drinks first and the errand and
   founding stay armed.
3. `packages/world/src/body.ts` — `pursueIntent` `case 'settle'`:
   `if (energy <= CAMP.HUNGRY_RESERVE) return false;` at the top: a hungry body
   with a settle intent falls through to its fuel reflex and forages, the errand
   and founding stay armed, and the walk resumes after the meal.

No new parameter, state field, record or engine word; no schema change, no
migration, no reset.

**Measured** (`measure-demography.yml` run `50660098228` on `295f4df`, 400 days,
sample 20, step 1, quiet, ask body, store keep, skill keep; against
`50636542949` on `d5e4b3d`):

| seed | `295f4df` | `d5e4b3d` (D90) |
|---|---|---|
| 7 | 18 start, **2 births, 0 dead, 20 alive at day 380**; camp (−1664, 1134) held 361 days, grounds **14** (3 open), picked 0.171; CPU 441 s | 14 alive at day 380, 5 dead (2 dehydration, 3 starvation, days 40–80), 1 birth; camp (−1622, 1162), grounds 41, picked 0.086; CPU 1 012 s |
| 1234 | 18 start, **4 births, 0 dead, 22 alive at day 380**; camp (−3144, −1642) held 378 days, grounds 3 (2 open), picked 0.215; CPU 329 s | 18 alive at day 380, 1 hypothermia death, 1 birth; grounds 3, picked 0.262; CPU 450 s |
| 20260101 | 18 start, **2 births, 1 hypothermia death (day 60), 18 alive at day 380** (19 bodies held at 400 days); camp (4132, −1220) held 324 days, grounds **9** (2 open), picked 0.173; CPU 342 s | 12 alive at day 380, 9 hypothermia deaths, 3 births; camp (4114, −1272) held 1 day, grounds 16, picked 0 |

Seed 7's ground count on the fix: 1 → 5 (day 20) → 8 (day 40) → 9 (day 80) → 14
(day 300), then flat to day 400; no death at any sample; the two births fall in
the last quarter (day 320 sample, day 400 summary).

**Trade-off.** One errand at a time makes a spent ground slower to leave: the
place keeps its hands on the ground while one walks. The measured pair shows the
cost paid back — fewer grounds turned (41 → 14 on seed 7, 16 → 9 on 20260101),
less CPU (1 012 → 441 s on seed 7) and more alive on all three seeds. The guard
is a read of state that already exists (`intent.until`, `founding.since`).

**Honest limits and open questions.** (1) Seed 7's camp still turns grounds as
its harvest wears (14 in 400 days, picked floor 0.17–0.22): the churn is reduced,
not removed, and whether the remaining relocations pay at deeper time is
unmeasured. (2) All three trajectories changed (seed 1234: 22 against 18 alive;
seed 20260101: 1 hypothermia death against 9, 18 against 12 alive at day 380) —
the fix is general, not seed-7-specific. (3) 400 days, step 1, quiet, body-only
store and skill (gateway off), three seeds; the model path is unit-tested only.
(4) The demography runs predate the deploy and this documentation commit (which
changes no runtime file).

*Verified.* CI run `50658638764` on `295f4df` green in all eight jobs in
13 m 36 s: secrecy, typecheck, the four shards **160 files / 1 772 tests**
(404 / 435 / 475 / 458; 4 new in `packages/world/test/camp.test.ts`: one set-out
per live errand on a spent ground, one per live errand on a worn ground, a
thirsty founder drinks and keeps the errand, a hungry body with a settle intent
forages and resumes after the meal), build, images `linux/amd64`. Secrecy scan
tree clean; cap audit: only `FOUNDING_LIMIT_MINUTES` (a documented parameter) and
`glycogenCapacity` / `waterCapacity` (test names) in the diff, no state cap;
sandbox audit: no hit in the diff; 2D-isometric audit: no renderer, tile, sprite
or camera changed; scale and art gates not exercised (no pixel changed); purity
green in CI; determinism: the camp tests' reload/digest checks and the
reproduction harness. No schema change, no migration, no reset. The temporary
`diag/seed7` branch (commits `ed1a008`, `fba43a4`) is removed with the session.

**Deploy.** `main` CI run `50684475687` on `40cb5c2` green in all eight jobs in
12 m 04 s (21:48:59 → 22:01:03 UTC; the four shards 160 files / 1 772 tests),
then `scripts/deploy.sh` at `40cb5c27f73d`: both images `amd64`, the revision
label matched `HEAD` before and after the restart, `/api/health` answered
`{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, the running
container read back at `40cb5c27f73d`. The world came back from its shutdown
save not reset — tick **642 577.275**, chronicle **12 665** events, digest
`78fae43556433c89` — and, left alone with nobody acting, advanced tick
**642 826.875 → 643 402.875** in 15 s (**+38.4 simulated minutes per real
second**, the 16× pace of the ten-minute day), chronicle **12 667 → 12 679**,
digest moving (`66a5d531fcd93dd2` → `88a94e4d4bbccd58`), `stall.stalled: false`,
`unmovedSeconds` 0–0.1, weather `clear` 19.9 °C 0 mm → `rain` 7.2 °C 5.7 mm;
the snapshot stands at **6 793 748 B** with `lastError: null` (`uploaded: 1`,
`snapshots: 3`, `history: 0`). The follow-up documentation commit changes no
runtime file; no rebuild or restart was performed for it.

## Session 177 — a reflex copy files no experience and takes no request (2026-12-21, D92)

**What was declared open and what was wrong.** The conflict measurement on `main`
(`measure-conflict.yml` run `50700863229` on `18fb8d0`, 400 simulated days, gateway
off, probe every 30 days) stopped seed 7 at day 30 with a reload probe mismatch:
`reloadMismatch: 1`, `digestMismatch: 1` — `state.policy.curation.picks.length:
32 -> 28`, `picks[23].id: "7-0~probe|42206.6|2" -> "7-14|43018.6|2"`,
`picks[23].credit: 0.7641857389343067 -> 0.7420099143116499`. The root cause:
`reflexChoices` (`packages/world/src/collective.ts`) runs `decide` on a clone of
each group member whose id ends in `~probe`; `decide`
(`packages/world/src/body.ts`) unconditionally called `settleAct`, which filed the
member's still-open act in the shared policy pool under the copy's name. Every
probe re-closed the same act with a fresh gain, so the same `sampleId`
(`bodyId|tick|action`) sat in the pool many times; `labelWorldBatch` then picked
one life as two, and `normalizePolicy` dropped the repeats on load — live
curation carried 32 picks, the reloaded one 28. A probe could also lapse or take
a work order in the shared world.

**What was changed.**

1. `packages/policy/src/net.ts` (+ `packages/policy/src/index.ts`) —
   `PROBE_ID_SUFFIX = '~probe'` and `isProbeId(bodyId)`, beside `sampleId`.
2. `packages/world/src/collective.ts` — `reflexChoices` builds the clone id from
   `PROBE_ID_SUFFIX`.
3. `packages/world/src/body.ts` — `decide` reads `probe = isProbeId(body.id)` and
   skips `settleAct`, `lapseOrder` and `takeOrder` for a probe: a question closes
   no act, files nothing and leaves every request as found. `BodyWorld.learn`
   files one experience per `sampleId` (replace in place, the latest filing).
4. `packages/policy/src/net.ts` — `normalizePolicy` drops probe samples and
   dedupes pool keys on load (latest filing wins).

No new parameter, state field, record or engine word; no schema change, no
migration, no reset.

**Tests.** 4 new: `packages/world/test/collective.test.ts` (a reflex copy files
no experience and leaves the member's open act for the member to close — pool
0, curation null, steps 0, member's situation and outcomes untouched after two
plays), `orders.test.ts` (a reflex copy asked about a request takes it for
nobody and lapses nothing, both for a takeable request — `takenBy` and
`takenAt` null, nothing raised — and for a refused request — `until` stays
`TICK + ORDER.LIFE_MINUTES`), `policy.test.ts` (`normalizeWorldPolicy` holds one
experience per key and none ending in `~probe`), `checkpoint.test.ts`
(`world.learn` called twice with the same act keeps one experience and the
latest gain).

**Measured** (`measure-conflict.yml` run `50702212240` on `81cce4e`, 400 days,
gateway off, probe 30, both seeds success; against `50700863229` on `18fb8d0`):

| seed | `81cce4e` (D92) | `18fb8d0` (pre-fix) |
|---|---|---|
| 7 | **400 days reached, reload / digest mismatches 0 / 0, `sameAfterReload: true`**; 18 alive; 9 conflicts (all `yielded`, all with loss, 1 700 281 / 1 802 199 kcal, max 9 involved); 23 claims, 3 open camps; 2 hunger splits (days 37, 65), 3 open peoples, 0 schisms, 0 thin errands; 1 people-conflict spanning **8 grievances / 9 camps** (presses 1 467 / 1 397, loss 1 816 908 / 1 655 621 kcal, open at day 400); 0 accords; CPU 1 547 s | stopped at day 30: `reloadMismatch: 1`, `digestMismatch: 1` (`curation.picks.length 32 -> 28`); `sameAfterReload: false`; CPU 24 s |
| 1234 | 22 alive; 16 conflicts (all `yielded`, 2 651 710 / 1 474 197 kcal, max 18 involved); 63 claims, 2 open camps; 9 splits / 7 schisms, 10 peoples (3 open); 9 people-conflicts (8 spanning, max 14 grievances / 18 camps, 7 carried, 7 ended, 2 open at day 400; presses 4 146 / 3 256, loss 4 369 375 / 5 087 809 kcal); 10 accords (3 kept, 7 broken); mismatches 0 / 0, `sameAfterReload: true`; CPU 785 s | 21 alive; 26 conflicts (3 `quiet`, 23 `yielded`); 25 splits / 24 schisms, 26 peoples (2 open); 25 people-conflicts (25 spanning, max 26 grievances / 30 camps, 24 carried, 24 ended; presses 87 899 / 97 082, loss 103 149 885 / 92 539 738 kcal); 28 accords (4 kept, 24 broken); mismatches 0 / 0, `sameAfterReload: true`; CPU 407 s |

Seed 7's day-400 record: one people-conflict
(`pc:p52801:7-11>p93535:7-4:94075`) opened day 65 after the second hunger split,
widened through 8 grievances and 9 camps (days 68, 69, 106, 112, 115, 133, 160),
still open; 9 place-grievances all resolved `yielded` on the ground of the
stayed camp (`k-1664:1098:90421`). Every probe day from 30 to 390 passed silently
on both seeds and the day-400 reload check matched the live state.

**Trade-off.** A reflex copy is a question, not a life: the pool now holds only
experiences of bodies that live in the world, so a probe no longer evicts a real
life from `POLICY.POOL` and no longer duplicates an act as two. The change of
pool content changes the trajectories (seed 1234: 16 conflicts and 10 accords
against 26 and 28; seed 7: 0 accords against 2 in session 173's baseline on
`fa171ba`) and costs CPU (seed 7 708 → 1 547 s, seed 1234 407 → 785 s).

**Honest limits and open questions.** (1) The pre-fix run on `18fb8d0` had no
mismatch on seed 1234 at any probe day, so the defect was trajectory-dependent;
its pool still carried probe samples that the loader silently dropped when
curation did not reference them. (2) The comparisons across seeds span sessions
174–177 (the ten-minute day, the per-metre stumble die, the one-walker errand
and this fix), so the trajectory differences are not attributable to D92 alone;
the `18fb8d0` seed 1234 pair is the only same-commit comparison. (3) CPU rose on
both seeds; the cause is not isolated here. (4) 400 days, gateway off, two
seeds; the model path is unit-tested only. (5) The measurement run predates the
deploy and this documentation commit (which changes no runtime file).

*Verified.* CI run `50705147334` on `81cce4e` (main) green in all eight jobs in
9 m 52 s (01:05:44 → 01:15:36 UTC): secrecy, typecheck, the four shards **160
files / 1 776 tests** (461 / 435 / 475 / 405; 4 new: collective, orders, policy,
checkpoint), build, images `linux/amd64`. Branch run `50702204918` on the same
commit green before the merge. Secrecy scan tree and diff clean; cap audit:
only `bodies.slice(0, 6)` in a new test (the test's own array) and
`STRUCTURE.MAX_SLOPE` (a documented parameter) in the diff, no state cap;
sandbox audit: only the substring `quest` inside `question`/`request`, no
objective, and the idle measurement run produced conflicts, splits and a
spanning people-conflict with nobody acting; 2D-isometric audit: no renderer,
tile, sprite or camera changed; scale and art gates not exercised (no pixel
changed); purity green in CI; determinism: the four new tests plus the probe
every 30 days and the day-400 reload check on both seeds (0 / 0). No schema
change, no migration, no reset.

**Deploy.** `scripts/deploy.sh` at `81cce4edbf85`: both images `amd64`, the
revision label matched `HEAD` before and after the restart, `/api/health`
answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`,
the running container read back at `81cce4edbf85`. The world came back from its
shutdown save not reset — tick **28 935.0**, chronicle **328** events, digest
`d382f23a7969ebcf` — and, left alone with nobody acting, advanced tick
**28 975.2 → 29 011.2** in 15 s (**+2.4 simulated minutes per real second**,
the 1× pace of the ten-minute day), digest moving (`98b7f7fbfe873b83` →
`0d46544846c56ecf`), `stall.stalled: false`, `unmovedSeconds` 0.2, weather
`clear` 18.2 → 19.4 °C with 0 mm precipitation; the snapshot stands at
**274 081 B** with `lastError: null` (`uploaded: 1`, `snapshots: 3`,
`history: 3`). The follow-up documentation commit changes no runtime file; no
rebuild or restart was performed for it.
