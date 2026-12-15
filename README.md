# A Society — a persistent world simulator

[![CI](https://github.com/blastbeng/ai-society-game/actions/workflows/ci.yml/badge.svg)](https://github.com/blastbeng/ai-society-game/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/node-22-43853d.svg)](https://nodejs.org/)
[![Sponsor](https://img.shields.io/badge/sponsor-%E2%9D%A4-ff69b4.svg)](https://github.com/sponsors/blastbeng)

**A 2D isometric planet in the browser in which civilisation is not written by
anyone.** The world is generated from a seed (elevation, climate, hydrology,
weather, biomes, flora and fauna), simulated on the server by a deterministic
tick, and drawn by a WebGL2 sprite pipeline. At `t=0` there is a planet, a
biosphere and no humans: everything else — words, techniques, institutions,
conflicts, cultures — has to be born *inside* the world, invented by the people
who live in it.

![A band of people and the isometric world at the default zoom](docs/verification/band-1x-1600.png)

**What this is.** A sandbox simulation: an infinite, Minecraft-like world (made
of tiles and height levels, never cubes) with real climate and weather, bodies
with needs, minds that decide and learn, and a chronicle that grows whether or
not anyone is watching.

**What this is not.** Not a game with a plot. There is no level, no mission, no
objective tracker, no score, no unlock, no win or lose condition, no campaign and
no ending, and no authored content that assigns anything to anyone. You observe,
you talk to people, and you act on the world only through physical and indirect
means. Doing nothing is a legitimate way to play.

> **Live demo.** The reference deployment is private to its author. To run one,
> see [§2 *Run it*](#2-run-it) — the whole stack is a `docker compose up` with
> your own `.env`.

<details>
<summary><strong>Quickstart</strong></summary>

```sh
git clone https://github.com/blastbeng/ai-society-game.git
cd ai-society-game
cp .env.example .env          # fill in your own secrets; every default is a placeholder
docker compose up -d          # web on :18090, api on :8080
```

Nothing is built locally: CI builds the images, tests, and publishes them. See
[§2](#2-run-it), [§3](#3-environment) and [`docs/ops/game-host.md`](./docs/ops/game-host.md).

</details>

If you are going to change something, read [`project_vision.md`](./project_vision.md)
first: it holds the constitution's binding decisions and the dated decision log,
and [`docs/art/style-bible.md`](./docs/art/style-bible.md) is the referee for
anything visual.

**If you found a security problem, do not open an issue** — follow
[`SECURITY.md`](./SECURITY.md).

**Project site**: <https://blastbeng.github.io/ai-society-game/> — the same
documentation, published from [`site/`](./site) by
[`.github/workflows/pages.yml`](./.github/workflows/pages.yml).

## Where things are written

This file describes the project: what it is, how to run it, which parameters
govern it, what is still open. It is not the journal of the sessions.

- [`project_vision.md`](./project_vision.md) — the constitution's binding
  decisions, the dated decision log, the open questions. Read it before changing
  anything.
- [`CHANGELOG.md`](./CHANGELOG.md) — what each session changed, why, and the
  defect it found; newest first.
- [`MEASURE.md`](./MEASURE.md) — the numbers: what was measured, what each
  session's cap/sandbox/isometric/scale audits found, and on which host each
  verification ran.
- [`docs/art/style-bible.md`](./docs/art/style-bible.md) — palette, scale chart,
  lighting, forbidden shortcuts.
- [`docs/verification/`](./docs/verification) — the screenshots taken as
  evidence, one named file per claim.

---

## 1. Milestones

| Milestone | State | Notes |
| --- | --- | --- |
| **S0 — naked planet** | **closed 2026-11-10** | monorepo, auth, deterministic engine, infinite 2D isometric terrain, hydrology, weather, snapshot/reload, minimal UI. The gate is closed by the audits in MEASURE.md (session 4), with the art debts of §8 declared. No humans, no cultural records. Session 82 deepened the hydrology: the sea's floor is the deposit the sea lays (`SEA_BED_LIFT_M` / `SEA_BED_RUN_M`), so every coast has shallows a body can wade (first step wadeable 91.7 % → 100 %) and the water's tint is a gradient instead of a wall. Session 96: **the rain is visible and the ground is wet under it** — a precipitation the header names is drawn at a documented visible floor, the streaks lean on the wind's own air vector, a splash marks where a drop lands, `Weather.wetness` darkens the ground it falls on, and the whole layer is placed from the seed instead of `Math.random` (CHANGELOG.md, `precip.ts`). |
| **S1 — naked human** | **closed 2026-11-12 (session 14: unit 4 closed, the walk repaired at the tick the server runs)** | a band of 18 bodies with real physiology (energy, fat, water, core temperature, fatigue, injury, health, death), weather-driven reflexes, deterministic survival over 30 days on 10 seeds, persisted in the snapshot and served on `/api/world/state` and the WS tick; 2D isometric bodies with human proportions, 8 directions, a gait, a lying pose and a per-object shadow; selection and the Follow camera. Unit 2 (session 10): a body grows with the clock, a fertile woman conceives in her window, a 280-day pregnancy ends in a body that inherits stature and temperament, a nursing mother feeds her child at her own cost, an infant that cannot walk is carried. Unit 3 (session 11): **perception** — a sight line walked over the elevation field, a cry carried over a crest, attention of six bodies, and the first social act of the world, a mother answering her child's cry (800 days: 20 of 23 alive, 5 births, 3 hypothermia deaths, 4 650 answered cries). Unit 4 (session 13): **relations and affect** — a directed **bond** toward every person a body has actually met (trust, attachment, fear, resentment, a debt in kcal), moved only by measured outcomes (heat received from a huddle, split among the bodies whose skin it came from; milk given; a cry answered; a way blocked), faded to nothing in a month of silence and dropped when nothing is left; a two-dimensional **affect** (distress from what the body's own physiology is failing at, fear that only the world pushes up) smoothed over hours and read by the reflex layer; a cold body walks to the one it trusts instead of the nearest one, a body whose preference is below −0.35 is passed over while another is in reach, a body it fears is given more room on the map; grief, once, when a known body is found dead, after which the bond is a memory that never moves again; the sheet shows the mood and the bodies it knows. Verified: 400 simulated days on seed 1234 unchanged at 23/23 alive and 5 births, 313 bonds (13.6 per body, max 18), 251 asymmetric, 540 ms of CPU per simulated day; 17 new tests. **Not yet**: the decision journal (S2). Session 14: the reflex layer was dead at the production tick — a step shorter than a tile was discarded, fourteen of eighteen died of thirst beside water, and the walk now carries what it cannot walk (CHANGELOG.md). Session 32: **the last declared thirst gap is closed** — the water disc grows once to 96 steps when the 48-tile horizon comes up empty, so a body told "no water here" is 384 m from a bank and not one tile past a search budget (arrival 92.5 % → 99.3 % of the sampled ground, MEASURE.md) |
| **S2 — will and open ontology** | **closed 2026-11-12 (session 15: the will; session 17: the ontology)** | Unit 1: a deliberation outside the tick through `packages/llm` (LiteLLM only), validated by zod into an intention over the body's own primitive verbs, journaled in the snapshot with the normalized input, delivered to the same reflex layer that may refuse it. Unit 2: **the open ontology** — `ConceptRecord` + `RuleRecord` on the body that holds them (`Body.techniques`, in the snapshot and in the digest), a predicate over the closed core facts, effects that are *modifiers on one measured outcome* and *costs paid out of the body's own store*, an **interpreter** (no `eval`, no generated code, `move`/`transform`/`create`/`bind`/`destroy` refused until they have a consumer), a **trial** per firing decided against the body's own baseline (`gained − baseline·n − spent`), adoption/rejection by measurement, forgetting by time, a **Codex folded out of the holders**, and two proposers (a model's claim, or the body's own measured history) through the same validator. With the gateway off `apps/server/test/invent.test.ts` shows a band inventing unnamed records on its own in four simulated days. Named concepts need a working gateway — the *mechanism* does not. Session 48: **a record says what it says** — the property bag of an invented concept is a gate, not a filter: a claim outside `PROPS_MAX`, `PROP_KEY_MAX` or `PROP_VALUE_MAX`, with a value that is not a quantity, or with a bag that is not a bag, is refused with the reason instead of being quietly trimmed, which was the last place where the interpreter stored a shorter record than the mind said |
| S3 — learning and transmission | **closed 2026-11-13 (sessions 21–22 and 26 built it; session 27 measured the generational clause)** | a record is copied between bodies by showing or by watching, with drift and no inherited proof; the Codex groups copies by the signature of the idea (`1 concept, 4 holders` after three generations); the archive of ideas that have existed makes a return a **rediscovery** in the chronicle. A **word** is now a record of its own, held by the mind that says it: invented by a claim, said in a lesson and not visible to a bystander, copied with one sound lost, dropped when the technique is forgotten, and folded into the Codex per idea — so two groups can name one idea differently (`1 concept, 2 words`). Session 26: **loss and rediscovery are measured, not just possible** — a hypothesis is about the failing need (`FAILING_NEEDS`), so the same problem reaches the same shape again, and a learned copy no longer blocks the mind that holds it from inventing; over 200 simulated days on seeds 1234 and 7 the band produced 63 / 75 ideas, 611 / 603 holders, 9 / 7 ideas lost and **4 / 2 rediscoveries** with `lostAt` and `rediscoveredFrom` in the chronicle (`npx tsx scripts/measure-ideas.ts`). Session 27 ran the gate's **generational** clause on the x86 host: 20 000 simulated days on two seeds in parallel (23 min of CPU each) gave 1 363 / 1 402 copies, 903 / 780 adoptions, 20 / 14 ideas lost and **25 / 19 rediscoveries** — a record outlives the bodies that worked it out. Still open by design: transmission decided by the policy (S5), and a second group whose lexicon can diverge (S6: it takes a model to name an idea and a migration to make two groups) |
| S4 — the collective | **in progress (session 27: a decision taken together; session 100: exchange)** | a group is the bodies that share the same failing need within `COLLECTIVE.REACH_TILES`; it is asked one question outside the tick (a model's validated answer) or agrees on what most of its own reflexes were about to do (no model, no network); the answer binds every member as one intention with `sharedBy`, and changes the *place* of an action the body is taking anyway, never the action; the decision is chronicle history with the minds it bound, the intention is state, a model's answer is journaled. Measured: 194 / 117 groups in 30 days, 7.2 / 4.8 minds each, 28 % diverted, 9–11 tiles moved. From session 97 a decision **travels**: a body acting on a shared decision tells whoever stands within `CARRY_REACH_TILES` of it and has no plan of its own, one hand per step, up to `CARRY_HOPS`; the joiner inherits the action, the place, the need and the expiry, and the chronicle records the carrier. Measured: 36 / 80 carried orders in 20 days, 130 / 259 bodies told, 10 carriers, 2 hops. From session 98 a decision **outlives itself**: a body that has taken part in the same agreement (need + verb + place) `NORM.REPEATS` times holds a **practice** — it walks back to that place when the need fails again, without anybody convening — remembered for `NORM.FORGET_DAYS` and only within `NORM.REACH_TILES`, and spread by the carried order a body sees happen. Measured: 9 / 16 practices born in 30 days (5 / 15 of them by falling in), 17 / 18 of the band holding one, 10 212 / 13 060 body-minutes walked to a practised place. From session 99 a practice is an **expectation**: two people who already know each other and keep the same place for the same need in the same hour grow a little trust, and a companion that shares the practice, fails the same need, stands within reach and does not come is *felt* as a let-down (a little trust withdrawn, a little resentment laid down, chronicled once a day) — nothing is taken from the body that stayed away. Measured on the reference host (Node 22): 60 / 23 co-keepings and 47 / 17 let-downs in 30 days, at a mean of 5.7 / 8.1 tiles, and the demography unchanged in kind (400 days, seed 1234: no extinction, 17 alive at day 200, one hypothermia death). From session 100 there is **exchange**: a body that picks a meal divides it at the patch when another stands within `SHARE_REACH_TILES` with its store under `SHARE_RECEIVER_BELOW`, the eater's bond records the kcal it received and the trust being fed is, and the giver eats less — conserved to the calorie, nothing carried, nothing created. Measured (30 days, gateway off, Node 24 — the reference host was offline): seed 1234 → **166 shares, 18 327 kcal (35.9 per body-day, 1.7 % of intake), 16 of 17 living bodies owing a meal**; seed 7 → 3 shares; no survival gain measured on these seeds, and the unit's value is the debt and the record. From session 102 a debt has **two sides**: the matter a body hands to somebody it already owes cancels its own debt before it becomes the eater's (`exchange`), so a meal can pay a meal back; a body this one owes takes a share at `SHARE_CREDITOR_BELOW` (its own hunger) instead of waiting to be failing — never ahead of a hungrier body, and above the failing threshold paid **at most what is owed**. Measured (30 days, gateway off, Node 24): seed 1234 → **192 shares and 76 meals that paid a debt (7 009 kcal) against 168 and 29 (2 785 kcal)** with the claim removed, the debt standing **11 935 → 5 487 kcal** and the energy spread 0.056 → 0.048; seed 7 stays quiet (3 shares either way). **No survival gain is claimed**: on that seed the trajectory ends with 15 alive after 30 days instead of 17, and the two extra dead are 48-year-olds lost to cold, not to hunger (energy 0.31–0.39) — feeding changes whom a body trusts, and trust changes whom it huddles with. 400 days, no extinction on either seed: seed 1234 15 alive at day 200 and 1 birth (17 and 2 without the claim), seed 7 18 alive, 0 deaths and 3 pregnant. From session 111 there is **leadership**: a decision with no language was a majority, and a majority is nobody. The carried order already hands a decision to the hands that see it, so a body that **falls in** with another's placed order adds to that body's **standing** (`lead.ts`, `LEADER.MIN_FOLLOWS` 3, `LEADER.FORGET_DAYS` 30) — earned by being followed, forgotten in silence, never a rank or a title. When a group convenes and **no model answered**, its highest-standing member's own *placed* answer is carried for everyone instead of the majority's, and the chronicle says who was followed (`ledBy`, `ledFollows`); a model's answer still wins. From session 112 standing is a **headcount of people, not a tally of events**: the record holds one entry per distinct person, a person who follows ten times is one follower, a dead follower is dropped at the next pass, and a carrier is credited only when the follower actually **adopted** the order's action and place on its own step — being handed an order is not following it. Measured (20 days, gateway off, Node 24): seed 1234 → **4 of 8 divided groups followed one of their own** (`ledOfDivided` 0.5), 2 distinct leaders followed, mean 4.5 distinct followers, 11 of 18 adults crossing `MIN_FOLLOWS`; seed 42 → 4 of 18; seed 7 → 6 of 18. The day-20 distribution on seed 1234 is `[11, 8, 6, 5, 5, 5, 5, 5, 5, 4, 4, 2, 2, 2, 1, 1, 0, 0]` — the band is still densely connected, but the threshold now excludes a large minority and the relative order still picks the group's most-followed member. **Honest limit:** in a small band most adults earn *some* standing (16 of 18 had at least one follower); what discriminates a leader is the order and the threshold, never a title. From session 113 food can be **carried for a debt**: a body that owes somebody and is not itself going under keeps part of a picked meal **in its hands** (`Body.handKcal`, a store beside the stomach, conserved and in the digest) and hands it over wherever the two actually meet — the account is settled away from the patch the food grew on, which before this unit it could never be. What is kept is at most what is still owed, at most `HAND_KEEP_FRACTION` of the handful and never more than `HAND_KCAL_MAX`; a debt is not a claim on a hungry body, so a carrier that falls under `SHARE_RECEIVER_BELOW`, or that owes nobody any more, eats what it carries before the step's metabolism is paid; the dead carry nothing. A payment is a share (`SHARE_MAX_KCAL` per step, never past the debt or the creditor's room) and moves through `exchange`, so what settles the account is exactly the matter that reached the mouth. Measured (30 days, gateway off, Node 24, **carrying on vs off**): seed 1234 → **162 meals carried and handed back (15 669 kcal), 17 carriers, the fullest hands 415 kcal, the debt still standing 636 kcal against 5 574 without carrying** (12 of 18 bodies still owing a meal against 16); seed 7 → 4 carried (338 kcal), 3 carriers, debt **0 against 47** (0 debtors against 1). Demography unchanged in kind (18 living and no deaths on either run; mean energy 0.946 on / 0.950 off on seed 1234, 0.965 / 0.978 on seed 7). **No survival gain is claimed**: on these seeds the band is well fed, and the unit's value is that an account can now be paid. From session 114 **a mind can ask for a meal to be given**: the will's closed vocabulary has `share`, it names the *place* of the person to be fed (refused as `no-place` without one), and the body walks there and hands over part of its own store — at most `SHARE_MAX_KCAL` per order, only above its own `SHARE_RECEIVER_BELOW` floor, only to a body that is failing, through `exchange` so the account moves as the matter does; the order is spent at the handover, a group is never asked for it (`not-a-group-act`), and with no mind answering the path never fires. Measured (20 days, gateway off, Node 24, a harness asking one body an hour to carry a meal to the emptiest body in sight): seed 1234 → **17 of 480 hours with somebody failing in sight of a body with something to spare, 5 meals (1 475 kcal), debt 107 → 46 kcal, mean energy 0.775 → 0.811**; seed 42 → 0 gifts (nobody ever failing in sight); seed 7 → 1 meal (259 kcal), debt 5 → 2, mean energy 0.971 → 0.931 (the giver eats less). From session 115 **a mind names the person to feed, not the place they stand**: the observation reads every visible person's condition (`energy`, `water`, `warmth`, `health`, `injury`, `failing`, from the same body the world steps; `null` for somebody only heard), a `share` may name one of them (`of`, refused as `unknown-person` if the observation never carried the id), and the body walks to **that** person — re-reading their position each step — and hands the meal to them and nobody else: a named person already fed receives nothing, one who is gone ends the errand instead of becoming a gift at the old place, and the three limits stay the body's. Measuring it found and closed a second defect: an agreement written on the same turn replaced a member's own live order (`applyCollective`), so the group now keeps a member that already holds an order of its own, as `carry.ts` already did. Measured (20 days, gateway off, Node 24, a harness asking one body an hour): **12 offers, 5 meals handed to the person the mind named (2 000 kcal), 0 wrong mouths** — seed 1234 4 meals to the named person, seed 99 1, seeds 42 and 7 none offered (nothing failing in sight). **No survival gain is claimed** (seed 1234's minimum energy is slightly lower with the mechanism, seed 99's 0.071 higher); what is proven is the aim. From session 116 **a carried meal is taken to the one it is owed**: the hands filled for a debt (session 113) were emptied only where a forage or a meeting happened to bring the two together, so a debt owed to somebody across the band waited in the hands until chance. A body that owes, is not itself failing and has nothing more urgent on it now turns its walk toward the creditor (`HAND_SEEK_TILES`, 24 tiles — beyond that the meal waits as before, so nobody abandons the ground they live on for a creditor who has gone far), re-reading the creditor's position each step; within `REACH_TILES` it stops and the post-step hand pass pays through `exchange`, exactly as before — no new store, no new transfer, nothing given that the ledger did not already allow, and no order needed from a mind. On screen the walk has a badge, a sheet label and a chronicle verb in both languages. Measured (30 days, gateway off, Node 24, **seeking on vs off on the same seeds**): seed 1234 → **17 bodies walked a meal to a creditor**, the standing debt **636 → 353 kcal**, the fullest hands **415 → 373 kcal**; seed 7 → 2 walking, debt 0 → 22 kcal on 6 carried meals against 4 (a quiet band, and three meals are not a signal). A carrier whose creditor's store is full is not walked to at all (the hand-over pass would refuse every step and the body would stand beside it re-deciding), which the test pins. **No survival gain is claimed**: the walk costs the band — seed 1234 ends with 17 living and one hypothermia death against 18 and none, and the carrier's own minimum energy is 0.836 against 0.850. The unit's value is that an account no longer waits for a coincidence. From session 117 **a mind can ask for a meal to be picked for the person it named**: a `share` with `"pick": true` does not open the giver's own store — the body walks to a patch, keeps part of the handful in its hands (`Body.handFor`, the name on the hands; runtime state, in the snapshot and the digest) and carries it to that person, who is walked to first (within `HAND_SEEK_TILES`) and handed the meal before any creditor's account; the name is dropped the moment the person is dead, recovered or the hands are empty, so it can never hold a meal hostage, and one pair of hands carries one person's meal. Measuring it found and closed two defects: the post-step pass cleared the name on the very first step (the hands are still empty while the body gathers, so the handful was kept for nobody — 3 of 3 errands delivered nothing) and a reflex dividing the handful at the patch left nothing for the person the mind had named. Measured (60 days, gateway off, Node 24, a harness asking one body an hour, pick vs the session-115 store gift on the same seeds): seed 1234 → **35 offers, 2 meals picked (173 kcal), both to the named person, 0 to a wrong mouth**, the errands closing `fed-gathered 2`, `target-recovered 4`, `expired 3`, `still-walking 1`; the store control on the same seed → 7 gifts (2 413 kcal), 7 named mouths, 0 wrong. Seeds 42, 7 and 99 offer little (4 failing-in-sight hours each) and pick nothing: the pick is slower by nature (a `FORAGE_MINUTES` gather plus the walk), so the person often eats on their own first, which is the rule. **No survival gain is claimed**: the picked run on seed 1234 ends with 17 living and one hypothermia death against 18 and none for the store run, and the mechanism's value is that a gift no longer has to cost the giver its reserve. Still open: obligation (a let-down is a feeling, not yet a duty), property, and companion choice by what is owed — each at least one mechanism, none of them written |
| S5 — individuals that learn | **in progress (sessions 49 and 91: the mechanism, and the chain as its curator)** | `packages/policy`: one shared network (28 physical features → 12 ReLU → the body's 4 quiet verbs), one REINFORCE step with a running baseline and a documented exploration floor, a rollback that keeps the last good weights, a digest in the state hash, a training pool that is a window of a mind. Experiences are born only from a measured window of the body's own stores (`gainOf`), the step is taken once per hour of simulated time after the whole band has acted, and the proof is per body: its first `PROOF_WINDOW` outcomes against everything since, with a Welch confidence interval. Measured: 30 simulated days on seeds 1234 and 7 → **3 and 6 of 18 bodies "learning demonstrated"**, all four verbs still lived, the shared policy on the verb that pays (gathering, −0.06/h against −0.19 for idling), and the band's mean outcome turned from −0.22/h (collapsed weights) to +0.05/h at 60 days on seed 1234. Since session 91 the batch itself is chosen by **the chain, asked outside the tick** (`curationObservation` → zod → `BatchCuration` in the policy record, read once by the next step and journalled), with the world's own outcome-derived label (`labelBatch`: advantage × novelty × low-read × recency → credit) as the batch when the chain is off, late or refused. Still open: per-body checkpoints beyond the shared record, and the S5 clause "two individuals diverge" beyond outcomes (their *situations* differ; the weights are one by design) |
| S6 — widening world | **in progress (session 119: a place can split, so the world holds more than one)** | the primitive under it — a **place**, the ground a group keeps its life on, a record with a lifetime (taken at a minute, left at a minute) and the people whose `campId` names it — has existed since the place mechanism; what session 119 adds is that a place whose ground is failing only *some* of its mouths **splits** instead of moving whole: the hungry holders, the body that walked the errand and the children of those who go take the new ground, the fed keep the old one open, and the world now holds two places at once (`comersTo`, `openCamps`, `currentCamp`, `SPLIT_MIN_HOLDERS` 4). Every open place is regarded on its own clock (`stepCamp` → `regardCamp` per record), and a reload gives every body back the ground its own `campId` names instead of walking half the world onto the last open camp. Measured on the real runtime: a hunger strain over 18 holders → **10 moved / 8 stayed / 2 places open**, and the split survives the save. The milestone gate itself (3 settlements, 2 nations, 1 war with a cause, a schism) is **not met**: there are still places, not settlements — founding, specialization, exchange, conflict and diplomacy remain to be built on top of the plural-place primitive |
| S7 — deep time | not started | 1 000-year runs |
| S8 — observability and beauty | not started | Codex/Atlas, follow camera, art gates |
| S9 — persistence, scale, MCP | **in progress (sessions 108–110: the journal split, its two paginated readers)** | the decision journal lives in its own append-only table; a boot reads a documented window (`WORLD.JOURNAL_TAIL_ENTRIES`, 128) and folds the rest into the digest in pages, so memory is a function of the window and never of the world's age; the chronicle (`CHRONICLE_PAGE_ROWS`, session 109) and the will (`WILL_PAGE_ROWS`, session 110) are read page by page with a keyset cursor, the record's own length and an exact `hasMore`, so no payload cut is mistaken for the end of a record. From session 118 there is the **MCP client** (`packages/mcp`): the streamable-HTTP transport (JSON or `text/event-stream`, `Mcp-Session-Id`, `initialize` + `notifications/initialized`), a timeout, a read-only retry budget, a circuit breaker with half-open re-entry, a fact cache, a local allowlist checked before the wire, and failures **as values** so every caller keeps its deterministic fallback; the server reaches it outside the tick (the backup's warnings leave through `AdminAlerts`), `/api/status` publishes its health, Admin → Diagnostics shows it, and with `MCP_ENABLED=0` nothing is constructed. From session 134 the **journal's durable shape is compressed** — `decision_journal.entry` stores an entry's JSON gzipped when smaller and reads it back to the byte, the digest fold hashing the decoded text so a replay is unchanged; it is lossless and forward-only. **Session 136 closes the forward-only boundary**: `Store.reclaimJournal` rewrites the plaintext history a window of `WORLD.JOURNAL_RECLAIM_ROWS` (512) rows per save, cut at `WORLD.JOURNAL_RECLAIM_MS` (120 ms) between chunks of 32, behind a cursor that is a row of `settings`; measured on the deployed journal's shape in a container, the record goes from **378.9 MB to 7.8 MB** (−97.9 %, `entry` column 371.4 → 6.9 MB, −98.1 %) in **421 passes / 124 s of CPU**, mean 294 ms and worst 579 ms per save, with **the digest unchanged** and `integrity_check ok`, because the fold hashes the decoded text. Still open: a streaming/columnar restore (its single `JSON.parse` is declared in §8), cohorts, validated external feeds (the client exists, no feed is consumed yet). Deployed at `367fffc` on 2026-12-09 via the owner-authorized one-off host build (README §2, session 135) — the default remains CI → GHCR → deploy |
| S10 — the player in the world | **in progress (session 43: the hand acts where the world is pointed at)** | `WorldAction` with provenance, audit and a reversible flag; one-to-one chat on the fast chain with a deterministic body-layer fallback and two guards (out-of-world, echo); matter handed to one body and metabolised by its own stores; a per-body cooldown, a daily kcal budget and a real-time rate, all in `PLAYER`. Session 39: **the air of a place can be pushed** — a parametric perturbation of temperature, humidity, precipitation or wind that is state (snapshot, digest, body layer), read by the one weather function everywhere, previewed on the map, journaled, audited, expirable and revocable. Session 40: **the ground itself moves** — a `GroundShift` record (a bowl that goes down, the same volume laid downhill, exactly conserved on the lattice, with no border) that the tiles, the water, the walk, the air, the chunk streamer, the body layer and the digest all derive their elevation from; journaled, audited, cooldowned, budgeted and revocable. Session 41: **the water walk reads the moved ground and stops where the feet can drink** — the step `stepTowards` offers is now judged on the records the flood walked, and `atWorkHere` is the one predicate the walk and the action layer read, so a body that reaches a bank on its way to a farther one drinks there instead of oscillating between two tiles until it dies (12/219 labelled places refused a step and 5/40 sampled bodies stranded before; 0 and 40/40 after). Session 42: **the ground itself can burn** — one spark, and the front moves at the rate the air and the ground allow (wind, humidity, rain, wetness, fuel), stops at water, dies in the rain, leaves a scar the body layer forages around for `FIRE.REGROWTH_DAYS` and burns a body that stands in it; state, digest, journal, chronicle, audit, cooldown, budget and take-back, and the map paints the scar per tile. Still open: catastrophes that *spread* further (a flood as a wave, an epidemic needing contagion), construction of what the society invented, and the rest of §"The player in the world" Session 43: **the hand acts where the world is pointed at** — the three means left the World drawer and became a **context menu** on the map (right button, held finger, menu key) that names what is under the pointer (a person, a place, a record to take back), shows an act it cannot take with the server's own reason, opens its form docked clear of the ground it will change, and never covers the thing it is about. Every label rewritten in both languages. Session 79: **the ground is made of something** — nine physical substances derived from the planet's own fields, stated by the act that takes them and laid as the earth it took, carried on the tiles, painted from the substance where an act laid it, named under the hand before the act, and read by the walk as the bearing of the surface (`material.ts`, `MATERIAL`, `Tile.material`/`Tile.earth`, `MATERIALS`). Closed by the session-80 face rework and audited in session 138: a moved terrace's vertical face is drawn from the substance it exposes and its brim from the cover over it — `faceOf(MATERIALS)` and `art.body(tile.material)` for the body, `coverOf(biome, earth)` for the brim, in both the play band (`world.ts`) and the overview map (`farmap.ts`); the old `WALL_GROUPS`/`wallGroupFor` are gone.  Session 149: **the hand can ask the band for work, and still cannot invent anything** — a `WorkOrder` record (an idea matched by `ruleSignature`, a place, an author, `ORDER.LIFE_DAYS` 10) in the snapshot and in the digest, heard by a body only within `ORDER.SEEK_TILES` (32), only with nothing failing and nothing of its own in force, and only for the shape of idea its own hands already carry; raised through the same `startRaising`→`planStructure`→`completeBuild` an invented rule uses, one pair of hands at a time, the ground able to lapse the ask instead of charging the band's rule with the hand's mistake; the world closes it once in the chronicle (`raised`/`expired`), the hand pays `ORDER.STANDING_MAX` 3 requests and `ORDER.COOLDOWN_MINUTES` 30 between asks, and the isometric map draws each standing ask at its own elevation level (gold ring and pin, mint once taken) with a take-back in the same menu. Still open on S10: catastrophes that spread, and the rest of §"The player in the world". |

The sandbox rule is already enforced in CI: see the audits in MEASURE.md.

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
   (2026-11-17, session 56, CHANGELOG.md): the ground is now **painted by dragging**, with
   dig and raise, a brush width, the depth, the distance the matter is laid, and
   the moved volume, the resulting heights, the level and the area shown before
   the act, on a desk and on a phone (held finger, then drag). **Still to come in
   this line, as the owner asked**: the five verbs (**dig**, **raise**, **level**,
   **fill**, **smooth**) shipped in session 61, and **the material** the ground is
   made of — what the hand takes and what it lays, so a causeway and a basin are
   not the same earth — **shipped in session 79** (`material.ts`): the act states
   the earth it took, the ground it lays wears it, the map paints the substance,
   and the walk feels the bearing. The *face* of a moved terrace was the last
   piece and **shipped in session 80** (a wall is drawn from the earth it is
   made of; `WALL_GROUPS` and `wallGroupFor` are gone). The line is complete.
   What is open about the ground is not its paint but its *shape under water*:
   the sea now has the shelf its own deposit lays (session 82), and a lake's is
   declared in §8.

**Next units, requested by the owner (2026-12-07) — a real world: people who grow,
things that are built, animals that live.** Each session keeps Rule Zero —
capability, never content. The canonical programme — the five units in order, the
files each one touches, the proof each one owes and the anti-patterns that would
falsify it — is
[`project_vision.md` §"The real-world programme (canonical, 2026-12-07)"](./project_vision.md#the-real-world-programme-canonical-2026-12-07);
the audit behind it is the same file's §"Session 120", and the two roadmaps it
consolidates keep their original wording for provenance.
**Status (2026-12-07, session 123):** units 1 and 2 are closed — unit 1's verdict
is **equilibrium** and unit 2's fauna **exists, grazes, is eaten, is a danger and
is drawn** (items 1 and 2 below carry both); units 3–5 are open and the
**construction capability** is the next session's work. The fauna did not close on
the first commit: CI found four defects that reading had not, and they are fixed
in this session — a herd lookup handed over **unbound** (every sense threw), a
home test that had assumed "workable" meant plants, a sense rank that weighed game
in a unit of its own (a hare outranked a meadow five to one; now
`BODY.SCAN_KCAL_PER_TILE` 1750, one currency for both foods — and, re-measured, it
had **not** moved the conception date), and a body layer that could be **stepped by a slice
longer than its own** — `stepBodies` now cuts anything over
`BODY.MAX_STEP_MINUTES` (2) into slices of that length, so the same seed is the
same life however a caller chops the clock (pinned by
`packages/world/test/body.test.ts` §"a slice is a length of simulated time, not a
knob of the caller").
**Status (2026-12-09, session 142 — verified on the fallback build host, see §7):** **the
feed carries what a screen draws, and a mind's records are fetched when its sheet is
opened.** The standing rule of session 141 (the game must stay lightweight) had left one
cost declared: the per-second `tick` payload still carried each body's full `techniques`
list — about 250 records per mind in the live world, 4 241 in all — for a panel that is
open on one body at most. Measured with `scripts/measure-bodysheet.ts` (gateway off, the
band stepped as the server steps it): at 100 days (18 bodies, 181 records) the records are
**169.2 kB of a 212.8 kB view — 79.5 % of the feed**; at 200 days (17 bodies, 233 records)
**221.6 kB against 30.2 kB of live view (88.0 %)**, built at **0.55 ms/call** on top of the
live view's **0.54 ms** — and the cost grows with the age of the world. **D60**: `bodyView`
now carries `techniqueCount` and never the list; `bodySheetView` (same derived function,
same state) adds it, served by **`GET /api/world/body/:id/sheet`** with zod params and
`404 NO_BODY`; the web reads the sheet when a body is selected and again when its count
moves (`BodySheetLive`), so the panel is still live while a section of hundreds of records
costs nothing until somebody opens it. `/api/world/state` is lighter for the same reason
(the first screen is still answered in full in one request). No behaviour changed and no
test's meaning did: one test was adapted because the panel now receives its records as a
prop (`panel-names.test.ts`), which is also what makes the whole sheet renderable and
readable in a test. A duplicated `.sort` in `practices` (run twice over the same array)
was removed while there. **Verified on the fallback build host** (CI billing-refused — run
`48388102127`, this session's own push: every job `failure` in 2–3 s with 0 steps,
`build`/`images` skipped): typecheck `EXIT=0` across the seven projects, whole suite **143 files / 1 521 tests /
0 failed**, run twice (266.31 s, then **271.35 s on the final tree this session commits**).
See `MEASURE.md` §"Session 142".
**Status (2026-12-09, session 140 — verified on the fallback build host, see §7):** **the
band was one of a handful of templates, and unit 5's clause is still not met.** The
1 000-day eight-arm matrix could not be trusted until the draw was fixed: `makeBody`
drew every property with `hash4(seed ^ 0xb0d1e5, index, n, 7)`, whose inputs collapse
when seed, ordinal and channel are all small — **seeds 2 and 3 gave the same eighteen
draws up to a permutation**, 20 of the 780 pairs among seeds 0..39 were exact multiset
duplicates, and 43 of 80 small seeds put 12 of 18 bodies on one side of a coin. `mix3`
(`noise.ts`, D57) folds the ordinal and the channel in separate avalanche rounds:
**0** duplicates among seeds 0..3999, p(female) 0.496, sd of women per band 2.13 against
the binomial's 2.12. While measuring, a second defect: a newborn started at the constants
`HEIGHT_AT_BIRTH_M`/`MASS_AT_BIRTH_KG` while the growth law at age 0 is 0.3 × the adult
height, so it **jumped onto its own curve on its first three-minute step** — it is now
born on the law's own point and its mass follows from it (D58). **The matrix, re-run**
(8 arms × 1 000 simulated days, gateway off): the mind raises heaps on **two seeds of
three** (57 and 15 standing against **0** in every quiet arm, adoption 8 worth / 49
costly) and the band is not worse for it (seed 1234: 21 living / 6 born / 1 dead against
19 / 5 / 4), but **the population does not rise above its quiet control on any seed**
(21.33 against 20.67) and **on seed 7 the raising condition never fires in 1 000 days**
(`lee` 4 kcal) — it is seed-fragile, declared in §8 (*closed in session 146: the lee is now
proposed from the measured wind burden, and seed 7 raises its first heap on day 50 — D65*).
**Unit 5 stays open.** Ten test files
were adapted (every one a draw-dependent precondition read through the world's own
predicate); the climate test now compares person by person, where the means had hidden 17
of 18 bodies colder. **Verified on the fallback build host** (CI billing-refused, run
`48280676212`, 5 s): typecheck `EXIT=0` across seven projects, the ten affected files
**147 tests / 0 failed / 207.89 s** on the exact committed tree, the full suite when the
fixes landed **143 files / 1 519 tests**, and re-run whole on the committed tree
(**264.22 s, EXIT=0**). Idle run: tick **250 199.999 → 250 839.550**,
chronicle **26 429 → 26 541** with nobody logged in. See `MEASURE.md` §"Session 140".
**Status (2026-12-08, session 129 — verified on the fallback build host, see §6):**
**the last constant inside the birth interval is gone, so unit 5's clause is at last
reachable.** Session 122 had named the brake as arithmetic — 280 days of gestation plus
730 of lactational amenorrhoea — but the 730 was a **constant in `params.ts`**
(`WEAN_DAYS` read as *the length* of the amenorrhoea), so no abundance of food, no heap
and no better-fed mother could shorten it. The amenorrhoea is now a **state of the
body** (`amenorrhoeaOver`, read by `fertileNow`): not nursing, or past the weaning, or
**`AMENORRHOEA_MIN_DAYS` (365) of nursing gone by *and* `reserveFraction ≥
AMENORRHOEA_RESERVE` (0.55)**. Both numbers are measured human figures (the median
return of ovulation in a well-nourished nursing mother; suckling suppresses ovulation
only while the mother is in energy balance), and **no fertility constant was moved**
(D7) — the only thing that shortens the interval is food reaching a mother's own store,
so a starving band now breeds **slower** than under the old law. The birth the rule needs
is **derived** from the weaning date (`nursedSince`), so no field and no snapshot
migration were added (D33); tandem nursing is allowed and there is no second store of
milk (D34). The demography harness splits `amenorrhoea` / `cycleBack` and takes
`--old-cycle`, which puts the old law back on the same tree — the control that makes the
claim falsifiable. **Measured** (gateway off, 1 000 days, seed 1234, both arms side by
side): identical to day 600, then **8 births / 24 living / 2 dead** with the body's cycle
against **5 / 22 / 1** with the calendar's, from the same 18 bodies and the same ground,
at the same CPU cost. The extra life cost one, and it is named: **an infant of 1.15 y
with its energy store at 0** (starvation, then cold), taken in the very window in which
three of the five nursing mothers conceived again — the mechanism is allowed and not
priced, and the run does not attribute the death to a named mother, so it is declared
as a hypothesis with a date and handed to the next measurement. **Unit 5's clause is not
closed**: one seed, one control, and whether the curve rises *with the ground* across
seeds is the next measurement.
**Status (2026-12-08, session 130 — verified on the game host, in a throwaway
container, see §6):** **a pregnancy that overlaps a lactation now has a price.**
Session 129's declared defect — a nursing mother who conceived again still gave
her older child a full day's milk, so the overlap was paid by the body alone — is
closed. `milkYield(body, tick)` reads the pregnancy record and returns a fraction
that falls linearly from 1 at conception to `LACTATION_PREGNANCY_FLOOR` (0.2) at
term: the day's milk a mother can give her older child drops **520 → 312 → 104
kcal** across the gestation, because progesterone and oestrogen suppress the
prolactin that makes milk. `nurse()` applies the same fraction to the kcal and the
water it hands the older child, so less matter moves and the child draws on its own
store sooner. It is a state of the body, never a stored field and never a fertility
constant (D7 untouched: `CONCEPTION_*`, `FERTILE_*` are unchanged). The demography
harness prints `overlap` / `milkMin` and takes `--old-milk` (floor 1 = flat yield),
the control that makes the claim falsifiable on the same tree. **Measured** (game
host container): the yield curve 1.0000 → 0.6000 → 0.2000 at conception / mid /
term, and one step of the same pair shows the child's recorded debt from its mother
shrinking as the pregnancy runs. **Not run this session**: the 1 000-day controlled
demography (the fallback build host is offline and the game host is capacity-bound),
declared as the next measurement — **unit 5 stays open**.
**Status (2026-12-08, session 128 — verified on the fallback build host, see
§6):** a `create` rule is now adopted on the **energy it returns**, not on the
fact that the ground accepted the heap. Yesterday's declared debt — "adoption
still judges 'the heap stood', not 'the lee was worth the hours'" — is closed.
A heap that is finished **opens a trial on itself** (`RaisingTrial` on the
builder, `STRUCTURE.LEE_TRIAL_DAYS` 3 → `LEE_TRIAL_MINUTES` 4 320), and the two
sides of that trial are both energy in kcal: the metabolic fuel the errand's
hours cost above resting (`labourKcalOf` = `BMR × (ACTIVITY.work − idle)`, the
same book the physiology uses), against the **dry heat loss the bodies standing
in its lee did not suffer**. The second is booked by the physiology itself
(`Structure.savedKcal`), as the counterfactual of the one formula that already
computes the loss — `windNoLee` is `wind` with the heap taken out of `shelter` —
so a wood or a hillside that already broke more of the wind than the heap credits
the heap with nothing, and no second formula exists to drift. At the end of the
window the ontology gets the verdict (`noteRaising`): `savedKcal ≥ costKcal ×
STRUCTURE.LEE_WORTH_RATIO` (1) is *worth the hours*, anything less is a **loss**,
and the chronicle records the two energies with the heap's place
(`worth-the-hours` / `not-worth-the-hours`), while the raising event now carries
`costKcal` and `trialUntil` so the two can be read. Because a verdict is a
`structure` event like a raising, the server's ground-cut application skips it
(`data.state`) and `measure-ideas` no longer counts it as a heap; the demography
harness prints `leeKcalReturned`, `raiseWorth`, `raiseCostly` and
`raiseAdoption`, which is the column this session exists to produce.
**How it was verified:** not in CI — GitHub Actions refused every job on
2026-12-08 with a billing notice — but on the **fallback build host** (owner's
decision of that date; address in memory): `1af5cb8` passes `typecheck` across all
seven projects and the whole suite (**140 files, 1 475 tests, 0 failed, 274.77 s**);
the `npm run build` step was launched and the host stopped answering on port 22
while it ran, so the bundles are declared unconfirmed. The first run of the code
(`48029044909`) had been red on shard 1 for two assertions of the new tests, both
fixed in `d7ae398` (the measurement hour froze its subject; a body retrying a
refused heap realises the rule again). See `MEASURE.md` §"Session 128".
**Status (2026-12-08, session 127):** **unit 5 is open, and the instrument that
measures it now lets the world answer.** The demography harness drove only the
ticker's `maybeConvene`, never the deliberation turn, so every previous run was a
band **with no mind at all**: no hypothesis, no heap, no name, and every capacity
number a unit-5 measurement would print was zero *by construction*. The harness now
asks the world's own `Deliberator.turn` (the server's cadence, the clock gating only
real time), with `--quiet` as the same world with the questions switched off, and
prints `heaps`, the `lee` bodies stand in, heaps built, herds taken and game kcal;
the workflow takes a `mind` input so both arms are one dispatch. Two defects the
measurement then exposed, both fixed: a lee cost **one read of every heap the world
had ever raised per body per step** (filed by the ground each can shelter now,
`STRUCTURE.INDEX_CELL_TILES` 8: 1 000 heaps **1 033 → 32 ms** for 20 000 reads,
0 mismatches, and the ask run's CPU **5 448 → 3 684 s**), and a body worked its
heap's errand **through thirst, hunger and cold** (the hands now come down on the
four thresholds the reflex layers already use, the minutes kept on the errand).
Gateway off, 1 000 days, three seeds: the quiet arm is **identical in every column
but CPU** before and after that fix — the control — while the ask arm on seed 1234
goes from **18 → 10 alive, 11 dead, 5 448 s** to **18 → 23 alive, 0 dead, 914 s**,
still standing 164 heaps. **Unit 5's own clause is not met**: a curve that rises
because the world changed is not yet demonstrated — the brake is still the pool of
fertile women (session 122) and a heap cuts the wind, not the hunger. See
`project_vision.md` §"Session 127" for D26–D28 and the verdicts.
**Status (2026-12-08, session 126):** **unit 4 is closed, both halves.** The band
now *invents* the heap it raises: a body whose cold is its failing need, standing
in the open with wind above `ONTOLOGY.SHELTER_RAISE_WIND_MPS`, works out a
`create` rule for a heap of earth from its own measured outcomes (the
deterministic proposer, which is production with the gateway off) and the same
effect is offered to the mind's invention prompt (the LLM, when it answers). What
the rule asks for is what the body then raises — the ledger, the 480-minute
errand, the lee `structureShelterAt` derives — and the trial is measured on the
outcome (`noteRaising` → `settleAdoption`), so the idea spreads to the band and
to the Codex with its author, place and date. Two measurements made the session:
`Deliberator.maybeInvent` now asks the body **with a problem** and not the next
one in the cursor (of 2 878 asks in 120 days the cursor alone reached a cold body
16 times; by problem 410), and — the bigger one — the elevation field stopped
walking every act of the world to answer one tile (`groundAt`, `groundMovesAt`,
`groundSignature` are filed by the acts' own boxes and by the list, session 126),
which took the harness from **77 s to 33 s at 30 days with 52 heaps** and made
the **120-day run finish at all: >900 s (abandoned) → 138 s with 104 heaps**. See
`project_vision.md` §"Session 126" for D23–D25 and the verdicts.
**Status (2026-12-08, session 125):** unit 3 (construction) is closed and the
**first half of unit 4** is closed — a heap now **digs the hole it was raised
from** (a `GroundShift` *cut*, matter conserved on the lattice) and is **drawn**
as a true 2D isometric sprite (footprint, height in metres, per-object shade from
the one ephemeris, y-sorted). The **second half of unit 4 — a band that *invents*
a `create` rule from a failing need — is the next session's work**; unit 5 (the
policy) stays open after it. See `project_vision.md` §"Session 125" for D21/D22 and
the verdicts.
The owner watched the deployed world and named three things: the band **grows
little**, it **builds nothing**, and there are **no animals at all — only flora**;
the band, in his words, is "just walking around looking for food, interacting,
talking, nothing else". Those are not three tuning misses but three *capability
gaps* — the last sentence is their symptom — and the difference between a planet
with a band standing on it and the real world the constitution asks for
(`project_vision.md`, §"Flora and Fauna", S0's *minimal flora/fauna*, the
Definition of done). Read against the code:

- **Fauna does not exist.** The tile carries `tree/rock/shrub/tuft/flower/reed/
  pebble` and `groundFood` is plant productivity (`packages/world/src/biomes.ts`);
  `INTENT_ACTIONS` has no verb that touches an animal (`will.ts`); `BodyWorld`
  senses no animal (`localSense`); the renderer paints none; and the only wolf in
  the repository is a line of a memory test (`packages/memory/test`). A biosphere
  with no consumer is half a biosphere: nothing grazes the grass the band eats,
  nothing is prey, nothing is a danger, and the food chain has one link.
- **Reproduction exists and is uncapped** but conservative (a fertility window, a
  conception hazard that needs a fertile man in reach, lactational amenorrhoea,
  health/reserve gates), and births roughly offset deaths → a flat band at ~17.
  That is either a legitimate carrying-capacity equilibrium or a bug, and the
  difference is a **measurement**, not an opinion.
- **Construction does not exist at all.** There is no `Structure` record and no
  `build`/`make`/`work` verb; `shelter` seeks *natural* cover and `wall` is a
  terrain palette. The interpreter refuses `create`/`bind` **until they have a
  consumer**, and the consumer — the build verb — was never written, so even an
  invented rule has no way to make anything.

The order below is binding until a session writes down why it should change:
**measure first, then the biosphere, then building, then invention, then growth as
evidence.**

1. **Demography diagnosis (first) — done, session 122: the verdict is
   equilibrium.** `scripts/measure-demography.ts` now reports deaths by cause *and
   band*, the stores as stress, the exact `conceived` count and the pool a birth
   can come from (`adultWomen`/`fertileWomen`), and the run is a dispatch-only CI
   workflow (three seeds × 1 000 days, gateway off, Node 22). The numbers: **no
   extinction, 10 conceptions and 10 births, 3 deaths all hypothermia, no
   starvation and no thirst**, the band 18 → 20 / 22 / 19 by day 900 (a 1 000-day run). What keeps it small is
   arithmetic, not a defect: **2–5 adult women at t=0**, and each birth takes a
   woman out of the pool for 280 days of gestation + 730 days of lactational
   amenorrhoea ≈ 2.8 years, so after the first births the pool is 0 at every
   sample and `withMan ≈ 0` is a 1.5-day window sampled once per 100 days over an
   empty pool — the one sample with an open pool had `withMan` 1 and produced 4
   conceptions in the next 100 days. **No fertility constant was touched**; the
   composition finding is recorded for the owner rather than acted on
   (`MEASURE.md` §"Session 122").
2. **Fauna: the biosphere has consumers — done, session 123.** A population that is
   **simulated, never a sprite layer**. Species are a *physical* classification
   with a climate and productivity envelope — the same rule as `TreeSpecies`:
   biology, not culture — over 11 species in two guilds and 7 body plans, gated per
   territory cell by that cell's own temperature, moisture and ground cover
   (`packages/world/src/fauna.ts`, `FAUNA` in `params.ts`). Herds exist only where
   the climate and the ground can feed them and never on water, ice or a bare
   summit; they **graze** the flora a body also eats (so a meadow a herd is on is
   thinner *for the body*, one formula, `grazeLoss`), they are **food and danger**
   (a take of small game, fear from a predator, a bite, a charge from a disturbed
   grazer) and they are **perceived**: they enter `LocalSense`, the sense rank and
   the single `workable` predicate, so the reflex, the will and the group all see
   them. Deterministic from the seed and the minute like flora and weather — the
   world is infinite, so a herd is *derived* where the camera or the band reaches it
   and only what the band **took** is state (`FaunaMark`, regrown in 90 days) — and
   drawn in the 2D isometric world at true scale from `BODY_PX_PER_M`, 8 directions,
   three views, a four-frame walk and the animal's own plan-view shadow; no runtime
   3D, no population cap (`DRAWN_MAX` bounds sprites, not animals), LOD on detail
   only. The "done" clauses hold in `packages/world/test/fauna.test.ts` (15 cases)
   and `apps/server/test/sim.test.ts` (the marks across a save and a reload, same
   digest, a pre-`herds` snapshot reading as `[]`); the audit fixed six defects on
   the way and CI found four more afterwards (§"Session 123" in
   `project_vision.md`, and the status note above). Declared limits: no fauna
   policy yet (danger is reflex-only, nobody chooses to hunt), fire does not kill
   animals, the sensed herd is up to `REFRESH_MINUTES` stale, and `camp.ts` still
   counts only plant productivity as "fed".
3. **The construction capability — done, sessions 124 (matter and lee) and 125
   (the hole and the sprite).** Give `create`/`bind` their first consumer: a
   generic `work`/`make` verb, a `Structure` state record (an invented `kindId`,
   never a code enum), matter taken from the tiles + body-minutes as cost, and one
   **measurable physical effect hook** at its footprint (e.g. exposure/insulation
   that cuts heat loss). Placement is validated on the isometric world (footprint,
   slope, elevation, water, matter conservation). Done = a body with a validated
   rule erects a structure that **measurably** changes what it feels (fewer cold
   deaths / energy lost), with no hand-written object.
4. **Make it visible and let the world invent it — done, sessions 125 (sprite)
   and 126 (invention).** Render the structure as a true
   2D isometric sprite (footprint, elevation, depth-sort, per-object shadow; no
   runtime 3D), and let the ontology invent the first construction on its own from
   a failing need (cold → "a thing that cuts the wind"): hypothesis → trial →
   measured adoption → transmission.
   **How it closed.** The mind is offered one effect of two kinds — a modifier on
   forage, or a **heap** (`{op:'create', record:'structure', matterKg, spanTiles}`,
   its cost the labour the world already charges) — and the deterministic proposer
   reaches the same heap from the body's own history when no model answers: a cold
   failing need, open ground (`ground.shelter < BODY.SHELTER_MIN`) and wind above
   `ONTOLOGY.SHELTER_RAISE_WIND_MPS`. The record names no object and carries no
   kind or label of the world's: the test asserts both are empty and that the
   effect is exactly the `create` the world then watches happen. Measured with the
   gateway off, seed 1234 (`scripts/measure-ideas.ts`): **2 create rules conceived,
   52 heaps standing at day 30, 17 holders**, and at day 120 **2 conceived, 104
   heaps, 14 holders** — the band raises one and the rest learn it. The trials are
   the world's: a heap that clears `BODY.SHELTER_MIN` is a win, a site the
   physics refuses is a loss, and a rule that loses too often is dropped.
5. **Then, and only then, growth becomes evidence.** Carrying capacity rises
   through invented shelter/storage and through a biosphere that can be eaten, and
   the population curve — not a constant — is the proof. Re-measure demography
   after every step: growth must arrive because the *world* raised its capacity,
   the honest way.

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
# Nothing is built locally: push, let CI verify and publish, then
./scripts/deploy.sh         # the game host pulls :latest from GHCR, the unit restarts
```

**Since 2026-12-02 nothing of ours builds or tests the project** (session 101).
The old split — an x86 build host that typechecked, ran the suite and built the
images, a third machine that carried them over `ssh` — is gone, and with it the
whole class of "the build host is offline" sessions:

1. a push to `main` starts `.github/workflows/ci.yml`: `npm run typecheck`, the
   whole suite on four shards, the two bundles, the two `linux/amd64` images, and
   a boot check of both images (the server bundle runs; nginx serves the SPA and
   proxies `/api/health` to a stub `game-server`);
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

Deployment is **only** through the systemd unit; `docker compose up -d` is not
the supported path. The unit runs `docker compose up --abort-on-container-exit`,
so there is never a second copy of the world, and its `ExecStartPre` pull is the
host's own independent auto-update (compose declares `pull_policy: always` for the
same reason: the game host has no toolchain and trusts the registry, not a stale
local image).

The game host is `root@192.0.2.10` (LibreELEC, Docker 28, stacks under
`/storage/docker/stacks/`, systemd template `docker-compose@.service` mounted by
`docker-stacks.target`). It runs the two containers and nothing else: no Node, no
`npm`, no `docker build`.

**A private package needs a credential to pull.** `ghcr.io/blastbeng/*` is
private, because the repository is, so the game host logs in once with a token
that has `read:packages` — **into the directory the unit pulls with**, because the
unit runs with `Environment=DOCKER_CONFIG=/storage/.docker`:

```bash
ssh root@192.0.2.10 'DOCKER_CONFIG=/storage/.docker docker login ghcr.io -u blastbeng'   # token typed at the prompt
# or, from a machine that already holds the token:
GHCR_TOKEN=... ./scripts/deploy.sh                          # logs in there, then deploys
```

`scripts/deploy.sh` names that directory (`HOST_DOCKER_CONFIG`, default
`/storage/.docker`) for **every** docker call it makes on the host — the login, the
manifest checks, the pulls, the image and container inspects — so a deploy cannot
leave behind a credential the next boot will never see. Nothing about that
credential lives in this repository; it lands in `/storage/.docker/config.json` on
the host, beside the Docker Hub one.

**The credential is one 1.9 kB mutable file, and the boot no longer depends on it**
(measured 2026-12-09, session 137: the world was **down for 44 minutes** after a
reboot). In the six hours before that reboot the file was rewritten without the
`ghcr.io` entry — the deploy went on working, because the daemon still held the
token, and the boot answered `unauthorized` in `ExecStartPre`, created no container
at all, and nothing else looked. Two host-side pieces now close the class of
failure, both documented file by file in
[`docs/ops/game-host.md`](./docs/ops/game-host.md): a **registry guard**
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
- **What it does not prove**: that a world boots, restores and ticks. That proof
  is the deploy's (`/api/health`, `/api/status`, the running container's revision),
  so a green run means "this commit can be deployed", never "this commit is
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
  own table in [`docs/ops/game-host.md`](./docs/ops/game-host.md) and the
  sandbox/cap greps in [`MEASURE.md`](./MEASURE.md#session-137--the-boot-path-that-kept-the-world-down-2026-12-09).
  The next session that touches `packages/` or `apps/` owes the suite again.
- **2026-12-09 (session 138): CI is still refused**, identically — the run on
  `fc7c543` (`48238750017`) failed at 3 s with *"the job was not started because
  recent account payments have failed or your spending limit needs to be
  increased"* on every job, no step executed. This session's unit also touches **no
  TypeScript** (documentation only — two current-status claims the code had outgrown
  were corrected), so the suite was not staged on the game host either; the evidence
  is the four closure audits plus the live idle reading in
  [`MEASURE.md`](./MEASURE.md#session-138--the-audits-on-the-tree-and-the-live-world-and-the-two-stale-declarations-2026-12-09),
  all run without a build. The baseline therefore remains the last green CI run, and
  the next session that touches `packages/` or `apps/` owes the suite again.
- **2026-12-09 (session 139): CI is still refused**, identically — at the start of the
  session the run on `cc7e6a5` (`48259080409`) failed at 3 s with the same billing
  annotation on `typecheck` and all four `test` shards, no step executed, and the
  session's own push (`d222a05`, run `48261230920`) failed the same way in 5 s. This session's unit is a
  **shell script plus a systemd timer on the game host** and touches no TypeScript, so
  the suite was not staged anywhere; its evidence is the delivery table in
  [`docs/ops/game-host.md`](./docs/ops/game-host.md) §4 (a real Telegram message id, the
  suppression, the recovery) and the four closure audits in
  [`MEASURE.md`](./MEASURE.md#session-139--the-watcher-that-says-the-world-is-down-2026-12-09).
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
  [`MEASURE.md`](./MEASURE.md#session-140--a-band-is-a-sample-of-a-population-not-one-of-a-handful-of-templates-2026-12-09).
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
| `DATA_PATH` | `./data` | the **host** path compose mounts at `/data`. On the hybrid host it is the tmpfs mount `/storage/docker/ram/ai-society-game` (1.5 GB, `storage-docker-ram-ai\x2dsociety\x2dgame.mount`), so the live database is in RAM and only the snapshots leave |
| `TMPDIR` | `/data` | where SQLite would put a temporary b-tree that spills, and where everything else in the process would put a temp file. The image's `/tmp` is the overlay on the card, so the default would have been the one path by which database bytes could still reach the disk. **Measured 2026-11-27**: `node:sqlite` keeps its temp database **in memory** (`PRAGMA database_list` reports `temp` with an empty file, and no `etilqs*` file is open while a 500 000-row temp table is alive), so this is belt-and-braces, not a fix — it costs nothing and survives a future driver that spills |
| `SECRETS_DIR` | `/opt/docker/compose/.secrets` | the host directory compose mounts at `/secrets:ro`, holding `ai-society-game.users.seed.json` (mode 600, never in the repo) |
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
| `ECOTONE.RADIUS_TILES` | `1` | the window a biome boundary is *drawn* over (`packages/world/src/ecotone.ts`): the 3 × 3 the chunk's halo carries, so a tile on a chunk edge is mixed over the same nine world positions its neighbour sees. Widening it costs a wider halo on every chunk; it bounds a smoothing window, never the state (session 107) |
| `JOURNAL_TAIL_ENTRIES` | `128` | the tail of the decision journal a runtime keeps **in memory** (`WORLD`). The table is the record and is never truncated; a boot reads the last 128 entries and folds the rest into the digest in pages of 64 rows, so a boot's memory is a function of this number and never of the age of the world (session 108: 12 967 entries and 276 MB read whole put the container past its 1.28 GB cgroup). It bounds the process, never the state |
| `JOURNAL_RECLAIM_ROWS` | `512` | rows of the decision journal one save may **rewrite** from the plaintext form a world written before session 134 has to the gzip session 134 writes (`WORLD`). A storage budget, never a limit on the record: SQLite never shrinks a page by itself, so the history gets lighter only if it is rewritten, and only the backup's `VACUUM INTO` turns the freed pages into a smaller file. Behind a cursor that is a row of `settings` (`journal.reclaim.cursor.<world>`), so a boot resumes instead of rescanning the record, and a row a gzip cannot shrink is passed over once (session 136) |
| `JOURNAL_RECLAIM_MS` | `120` | the wall-clock ceiling of one such pass (`WORLD`): the pass runs inside a save, on the thread that also steps the world, and commits what it did when the clock runs out, the cursor moving to the last row examined (session 136) |
| `CHRONICLE_PAGE_ROWS` | `100` | rows of the chronicle one response carries (`apps/server/src/app.ts`, clamped at the store's own 500). A **budget of a payload**, like a chunk or an atlas, never a limit on the record: the reader walks the rest with the cursor (`?before=`, the oldest row shown, exclusive), and `total`/`hasMore` are answered by the store, so a page that is the size asked is not mistaken for the end of the world's history (session 109) |
| `WILL_PAGE_ROWS` | `25` (max `100`) | decisions one `/api/admin/will` page carries (`apps/server/src/app.ts`), the same budget class as the chronicle page: the record is `decision_journal` and is never cut, the cursor is `?before=` (the oldest `seq` shown, exclusive), `page.total` is the table's length and `page.inMemory` the tail the runtime holds. The live head (entries since the last save) is merged into the first page so the panel is never stale between saves (session 110) |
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
| `REAL_SECONDS_PER_DAY` | `7200` | one simulated day at 1× lasts two real hours |
| `SPEED_PRESETS` / `MAX_SPEED` | `1, 2, 4, 8 … 524288` / `524288` | the observation ladder (20 rungs, doubling), read by the UI dropdown and by the API schema (which accepts `0.25 … MAX_SPEED`). A rung is a *request*: the world answers it with the fastest one it can live (`maxLiveSpeed`, session 83) |
| `BAND_SLICES_MAX` | `8` | physiology slices the band may live in one tick — the pace a tick can pay for a body's life |
| `BAND_MINUTES_PER_TICK` | `16` | the most simulated time one tick may advance the calendar (`BAND_SLICES_MAX × BODY.MAX_STEP_MINUTES`): the one clock never runs ahead of the people. At the 250 ms tick this makes 256× the fastest rung a host lives, and 524288× is stored as 256× |
| `BAND_` outcomes | — | `world.band` publishes `atMinutes`, `lagMinutes` and `skippedMinutes`; all three are 0 since session 83 — a non-zero `skippedMinutes` now means a misconfigured tick interval, not a fast-forward |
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
| `DRY_LOSS_W_PER_K` / `WIND_COUPLING` / `SHELTER_WIND_CUT` / `SHELTER_MIN` | `6.5` / `0.11` / `0.85` / `0.28` | the one dry-loss formula: watts per kelvin of skin-to-air difference, the factor the wind multiplies it by (`w = 1 + coupling × wind^1.15`), the fraction of the wind a lee of full `shelter` breaks, and the `ground.shelter` a body needs before it is out of the wind |
| `WIND_MEASURE_MINUTES` | `720` | the time constant of `Body.windKcal` — the heat the moving air takes from a body, kcal per simulated day, held as a race over half a day (a shivering night and a moving afternoon). It is the burden a lee is proposed from (`windPaysForALee`, against `heapLabourKcal` over `STRUCTURE.LEE_TRIAL_DAYS`), so the question and the trial that judges it share one yardstick |
| `CORE_DEATH_LOW_C` / `CORE_DEATH_HIGH_C` | `30` / `42.5` | the core temperature a body does not come back from |
| `THIRST_BELOW` / `HUNGER_BELOW` | `0.7` / `0.45` | needs as fractions of capacity |
| `HYPOTHERMIA` / `HYPERTHERMIA` / `DEHYDRATION` / `STARVATION_DECLINE_PER_H` | `0.02` / `0.03` / `0.02` / `0.006` | health lost per hour in each failure mode |
| `WALK_MPS_REAL` | `1.35` | a person's pace in **real** metres per second at 1×; `WADE_SPEED` 0.5 through `WADE_DEPTH_M` 1.1 |
| `WALK_MPS` | `1.35 × 7200/86400` = `0.1125` | the same pace in the world's own time (a day is two real hours), so a body covers ~10 km a day |
| `CLIFF_STEP_M` | `6` | a step higher than this is a cliff, not a slope (6 m over a 4 m tile = 56°) |
| `SLOPE_SLOWDOWN` / `SLOPE_MIN_SPEED` | `0.55` / `0.25` | snowballing cost of a climb |
| `STUMBLE_SLOPE` / `STUMBLE_CHANCE_PER_MIN` / `STUMBLE_INJURY` | `1.15` / `0.0016` / `0.22` | a steep walk can hurt |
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
| `INJURY_FAILS_ABOVE` | `0.45` | above this injury health drains; below it the body carries the bruise and heals |
| `DECISION_MINUTES` / `WANDER_MINUTES` / `SHELTER_MINUTES` / `FORAGE_MINUTES` / `DRINK_MINUTES` | `2` / `9` / `30` / `20` / `2` | the reflex clock, in simulated minutes |
| `SHELTER_MIN` | `0.28` | the shelter (0..1) a place must give for a body to count it as out of the wind: one threshold shared by the reflex (stop seeking) and by the proposed windbreak-rule (a heap below it is not worth a day of hands) |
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
| `MOURN.MINUTES` | `120` | how long a body stands by one of its own dead: two simulated hours, ten real minutes at the world's pace. Every need ranks above it, so it never starves anybody |
| `MOURN.STAND_TILES` | `1.6` | how close the mourner stands (6.4 m — a body's length and a half), approached from its own side so several mourners spread around the body instead of piling onto it |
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
| `HUNGRY_RESERVE` / `HUNGRY_SHARE` | `0.3` / `0.25` | a body below 30 % of its reserve is hungry; a quarter of the holders hungry strains the place today |
| `PATIENCE_MINUTES` / `SPENT_PATIENCE_MINUTES` | `720` / `4 320` | how long a place may fail before the band sends somebody to look: half a day of hunger, three days of a ground eaten down — a hunger is an emergency, a spent ground is a season turning |
| `REGARD_MINUTES` | `60` | how often the ground is read (kept as `Camp.regardedAt` in the state, because the band's clock advances in fractions of a minute and `tick % 60` is never even) |
| `RECONSIDER_MINUTES` | `360` | after a search that found nothing, the next look is six hours later — a dry horizon is not looked at twice an hour |
| `FOUNDING_LIMIT_MINUTES` | `4 320` | a body walking to another ground gives up after three days: an errand is not a wandering |
| `ARRIVE_TILES` | `1.5` | how close the walker must stand for the place to be taken |
| `BETTER_MARGIN` | `0.05` | the new ground must feed better than the old one by this share: a band does not cross a valley for a rounding error |
| `SPLIT_MIN_HOLDERS` | `4` | how many people it takes to make a new place. A place whose ground is failing only *some* mouths sends those (the hungry holders, the body that walked the errand, and the children of those who go) and keeps the old ground open for the fed — the world then holds more than one place at once. Fewer than this many goers, and the place moves whole as it always did: a floor on a founding, never on the state (session 119) |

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
## 5. Changelog

What each session changed — the defect, the mechanism, the number that proves it
— is in [`CHANGELOG.md`](./CHANGELOG.md), one entry per session, newest first.
The milestone row above keeps the running summary; this file does not grow with
it.

## 6. Measurements and audits

The measurements of every unit (the `scripts/measure-*.ts` runs, the idle runs,
the cap / sandbox / 2D-isometric / scale audits, the determinism checks) are in
[`MEASURE.md`](./MEASURE.md), one block per session in the order the sessions
closed.

**Session 151 made the endpoint every gate reads tell the truth, and stopped a rename from
rewinding the world's clock (2026-12-15) — verified on the fallback build host (second tier of §7):
baseline at `7b7cdc4` typecheck clean across the seven projects and **144 files / 1 559 tests / 0
failed / 264.25 s**, the committed tree typecheck clean and **144 files / 1 561 tests / 0 failed /
262.80 s**; CI still billing-refused (`49385151322`, every job `failure` in 2 s with 0 steps).**
`/api/status` answered from `store.getInitialWorld()` — the row written by the last **save** — so
its clock stood still between two saves and then jumped. Measured on the deployed world before the
change, fourteen probes one second apart: **`348 441.299 954 9355` five times, then
`348 443.349 954 935` nine times** (a **+2.05 min** jump = the save cadence × the documented
0.2 min/s); an eight-second probe had read healthy because it lands on a save each time. The
endpoint now answers from `rt.row` — `tick`, `speed`, `paused`, `name`, and the weather of that same
minute, so the deploy gate's own line becomes a real reading. **The same family in the rename
route**: it replaced the living runtime row with the last saved one, so renaming a world rewound its
calendar by up to one cadence (and restored the `speed`/`paused` of that older moment); it now moves
only the name. No behaviour of the simulation changed, no state, no digest, no pixel: **D68**;
`api.test.ts` pins both (**17 tests**, from 15). **No deploy** — images come from CI or the owner's
word (D66), so the site still serves `b1a77e4655f2` and session 149's ask-marker screenshot stays
owed.

**Session 148 judged a heap on the rate its lee pays, over the life a heap really has, instead of
three days against a whole day of labour (2026-12-11) — verified on the game host (third tier of
§7): typecheck `EXIT=0` on the seven projects, the whole `packages/world` suite `55 files / 722
tests / 0 failed / 3 470.50 s`, and the four server files this change reaches `54 tests / 0
failed`; CI still billing-refused (`48624970372` on `72762ff`: every job `failure` in 4 s with 0
steps).**
D65 taught the world to *propose* a windbreak from a measured burden and left the **verdict** on
the wrong yardstick: `settleRaisingTrial` compared the warmth a heap booked inside its three-day
window against the **whole** fuel its hours cost, i.e. it asked a capital good to repay itself in
three days. **Measured first** (`scripts/measure-lee.ts`, new this session, seed 1234, 150 days,
gateway off): **38 trials closed, 5 worth the hours; read again at the end, 19 of those same 38
(52.8 %) had returned more warmth than their hours cost** (median **30 kcal** booked at the
verdict, **650** by the end, against a heap's labour of **703**). Two defects were separated and
only one was the culprit: the **attribution** — a body in a lee is paid for by the heap with the
largest shelter, never a sum — was measured and **kept** (39 heaps, 1–4 reaching a body, winner's
share **0.52–0.74**, 17–18 of 18 bodies in a lee at every sample; each heap is the winner
somewhere); the **window against the life** was the defect and is fixed. `leePaysForItsHours`
(`structure.ts`) is now the one expression: the warmth booked **per day the heap stood** against
its labour spread over `STRUCTURE.LIFE_DAYS` (**120**, a season — a **declared assumption**, since
nothing erodes a mound yet, and a parameter precisely so that erosion can replace it), with
`STRUCTURE.MIN_WINDOW_DAYS` (**1**) under the divisor so a displaced trial is never made generous
by measuring five minutes. The trial event now carries `windowDays` and `lifeDays`. **Measured
after** (same seed and run): **38 trials, 33 worth / 5 not** — the loss branch still fires — and,
scored against the truth the run itself can tell (each heap's own rate over its whole standing
life; 40 heaps, 35 worth, mean standing life 20 days): the 3-day **total** reading was right
**27.0 %** of the time (**27 false negatives**), the 3-day **rate** reading **91.9 %** (1 false
positive, 2 false negatives); 7 days 94.3 %, 14 days 100 % of 27 — the window was kept at three
days because a season is what the world can wait. **400-day demography on the fixed tree** (seed
1234, gateway off): **18 → 19 alive, 1 birth, 0 deaths, 70 heaps**, the rule adopted early (**61
heaps in the first 100 days, 44 worth**) and no longer raised once the camp's ground is picked
0.38–0.41. Decision **D66**; unit 5's clause (a population curve) stays open. The **save path**
was audited in the same session and **kept, priced**: 79 ms per `JSON.stringify` of the 11.5 MB
hot state on a cadence bounded by `WRITE_BUDGET_MB_PER_DAY` is **≈ 0.013 % of a core** and changes
no observable behaviour. **No deploy** (CI billing-refused): what is proven is what the tree does.

**Session 146 closed the seed-fragility of the windbreak: the lee is proposed from the heat the
air has actually taken, against the heap's own labour (2026-12-10) — verified on the game host
(third tier of §7): typecheck `EXIT=0` on the seven projects, whole suite `139 files / 1 440
tests / 0 failed / 4 792.25 s`; CI still billing-refused.**
Session 140 declared the debt in §8 with the numbers: the raising condition fired only in the
minute a body was *cold at that instant*, so **seed 7 raised nothing in 1 000 days** (`lee`
4 kcal). Measured again on this session's tree, the two quantities were never the same thing:
over 40 simulated days on seed 1234 the band is **cold-failing in 1.05 % of its body-minutes**
while the moving air takes a mean **279 kcal/day from each body** — a naked body defends its
core and pays for the wind in *fuel* long before its core crosses `COLD_SEEK_BELOW_C`. **What
changed:** `Body.windKcal` is that burden, measured as an exponential mean over
`BODY.WIND_MEASURE_MINUTES` (**720**, half a day) with a rational smoother, so it is
deterministic and needs no clock; `metabolize` computes the dry loss **once** (`dryAt(windEff)`)
and reads it three times — the air as it is, the air of its own lee, still air — so the
measurement and the counterfactual cannot drift; `windPaysForALee` compares the burden over
`STRUCTURE.LEE_TRIAL_DAYS` (3) against `heapLabourKcal(massKg)`, i.e. the labour the largest heap
really costs *this* body, so the question and the trial that judges it share one yardstick;
`proposeFromHistory` asks that question instead of the cold minute and `deliberate.ts`'s ask pool
(`windPaysForALee`) admits a body that pays for the wind even while it is at ease, without
displacing a hunger, a thirst or a wound. The rule's `when` is unchanged: what changed is **who
works the idea out**. **Measured after** (gateway off, 120 days, `scripts/measure-heaps.ts` now
printing the burden and the first-heap day): seed 1234 — first heap **day 10**, **34 heaps by
day 110**, median **1.51 m**, **0 under 0.30 m**, **18 alive, no deaths**; **seed 7** — first
heap **day 50**, **15 standing by day 110**, median **1.38 m**, **17 alive**, one hyperthermia
death (a lee is built for the cold and is worth nothing in a heat wave). The measure is on the
inhabitant sheet (`BodyView.windKcal` → `windCost`, en/it). Decision **D65**; unit 5's clause
itself — a population curve — stays open, and the 1 000-day matrix is to be re-run on this tree.
Idle run read from the deployed world meanwhile (nobody logged in): tick **271 811.65 →
273 259.45**, events **29 834 → 30 043**, digest moving on every sample. **No deploy** (CI
billing-refused, and the deployed image is still `bf5d90924a40`): what is proven is what the tree
does, and the deploy plus the live §"Beautiful graphics" shots stay owed by the next green CI run.

**Session 145 gave the healed heap its picture and gated the pushed tree as a whole (2026-12-10) — verified on the game host (third tier of §7), CI billing-refused (`48438745995`: every job `failure` in 4 s with 0 steps, `build` and `images` skipped).**
Sessions 143–144 pushed the fix and could not deploy it, so the deployed world still runs `bf5d90924a40` — the pancakes of D61 — and the art gate they declared had no site to be taken on. Two things were closed instead. **The gate:** session 144 verified 4 files, and neither the whole `packages/world` suite nor the web suite (which holds the heap sprite's own `structureart.test.ts`) had run on the final tree; on `git archive HEAD` of `37c585d` (hard-linked `node_modules`, `--cpus=2 --memory=2500m`, never the stack) `npm run typecheck` is **`EXIT=0` on the seven projects** and `npx vitest run packages/world apps/web apps/server/test/invent.test.ts` is **98 files / 1 126 tests / 0 failed / 4 911.86 s**, nothing adapted. **The picture:** new `scripts/heap-sheet.mts` + `heap-sheet.page.mjs` measure with `@ais/world` and paint with the shipped `heapFrame` + `paintHeap` in a real browser — **400 kg → 0.52 m on a 1.50 m base (18.8 px at 1×), 9 600 kg → 1.51 m on 4.32 m (54.4 px)**, i.e. the largest heap a rule can raise is a head shorter than an adult, against the slot's 0.01–0.15 m pancake — written to `docs/verification/heap-shape-145.png`. **No deploy**: what is proven is what the shipped painter draws, not what the site serves (D64), so the deploy of `37c585d` and the live §"Beautiful graphics" screenshots stay owed by the next green CI run. Idle run read from the deployed world meanwhile: tick **261 450.65 → 261 467.05**, events **28 230 → 28 235**, digest moving, `paused: false`.

**Session 144 made a record's trail a cache instead of a log (2026-12-10) — verified on the
game host (third tier of §7), CI billing-refused and the fallback host unreachable.**
The hot state's biggest single member was not the world, it was the **measurement log every
record carried**: `Concept.evidence[]` was appended once per settled window behind a literal
`24`, and nothing reads past the sixth entry (`techniqueViews` showed `slice(-6)`; adoption is
decided by its counters and open windows). Read from the live save (read-only, `world.db`,
tick 259 403): **11 506.3 kB of state, 4 326 records, 85 703 entries (19.8 per record) — the
trail was 6 171.9 kB, 53.6 % of the whole state**, stringified on every save, uploaded in every
snapshot and hashed into every digest. `ONTOLOGY.EVIDENCE_KEEP` (**6**) is now the one number
two writers read (`trimEvidence` in the settlement, `techniqueViews` in the view), and
`normalizeBody` runs the same heal at load — deterministic, keeping the newest — so a snapshot
written with 24 comes back at 6 with no migration. **At 6 the same world is 6 987.7 kB:
−39.3 %**, and the sheet shows what it showed. Gate: typecheck `EXIT=0` on the seven projects,
`ontology` + `purity` + `apps/server/test/sim` + `structure` **4 files / 93 tests / 0 failed /
310.63 s**. Not a cap on the world: the record keeps its rule, concept, adoption counters and
trial windows; D63 declares the trade-off.

**Session 143 made a heap a heap and one idea one copy (2026-12-10) — verified on the game
host (third tier of §7), CI billing-refused (`48434730962` for this commit: every job failure
in 4 s with 0 steps) and the fallback host unreachable this session.**
Two shape defects, both measured on the **deployed** world (tick **259 685**, 17 living
bodies), not on a hypothesis. **The heap was a pancake:** its height came from the footprint
the invented rule *claimed* (`spanTiles`, 1–3 tiles) instead of from its own mass, so the same
earth spread into a disc metres wide — **124 heaps, median 0.10 m, 121 under 0.30 m** — and
`shelterOf`, which weighs the lee by height, broke almost no wind, so the cold rule kept
firing. **One idea was held many times:** **4 319 records against 715 distinct shapes, 1 119
copies (25.9 %), worst 15 in one mind, `techniques` 9.69 MB of the 11.19 MB state** — the
invention door appended a duplicate and transmission compared the **teacher's** signature
instead of the copy's. **What changed:** `heapBaseM` — a heap is a cone of its own volume at
the angle of repose, always inside the claimed ground — and `shelterOf`, the cell range and the
sprite all read that base; `planStructure`/`normalizeStructure` re-derive the height on every
read, so the shipped heaps heal on the next boot (**median 0.71 m, 0 under 0.30 m**,
median base 2.03 m); `holdsSignature` is the single door for "this mind holds this shape"
(invention delivery refuses and journals `reason: 'known-idea'`; the history draw falls through
to the general draw; transmission compares the copy's own signature and shares one `sayWord`);
`collapseTechniques` reads a legacy snapshot back as one copy per shape (working copy, then
adopted, then first). **Measured after the fix** — fresh 400-day band, gateway off, seed 1234,
new `scripts/measure-heaps.ts`: from day 15 to day 395 **every one of the 79 samples has zero
heaps under 0.30 m**, **50 heaps standing for 12 living bodies at median 1.51 m**, and **12 of
the founding 18 alive at day 395** — the band is not worse for it. Two alternatives were written, measured and rejected: a
lee guard (4 alive at day 180 against 12) and raising at the camp (one heap in 170 days, the
whole band of 18 dead of hypothermia). **Verified** (game host, `node:22` container,
`--cpus=3`): typecheck **`EXIT=0` on the seven projects**, **9 files / 151 tests / 0 failed**
(structure 31, ontology 30, invent 14, transmit 10, lexicon 11, structureart 14, purity 8,
body 26, follow 7). **No deploy**: GHCR `:latest` cannot be rebuilt while CI is refused and the
fallback host refused its key, so the screenshots of the healed heaps are owed by the next
deploy. Decisions D61/D62 in `project_vision.md`; tables in `MEASURE.md` §"Session 143".

**Session 141 measured the deployed world's CPU and made the picture free when nobody is
looking (2026-12-09) — verified on the fallback build host; CI still billing-refused.** The
server was costing **32.2 % of one core** (`/proc/<pid>/stat`, 9.65 CPU-s / 30 s; `docker
stats` 22 %; RSS 388 MB; hot state **11.5 MB**; 17 bodies). A V8 profile of the **live**
process (20.6 s / 14 961 samples) put **35.9 %** of the wall in JS, and inside it
**`broadcast` 10.2 % inclusive**, **`bodyView` 14 % self** (the band's per-second sheet),
**the naming scan 5.3 %**, **`ruleSignature` 8.2 % self** and **GC 2.9 %** — while the tick
itself (`stepSlice`) was **4.1 %**. The band is **4 241 technique records against 35
distinct signatures** and **2 697 lexemes**, so every view rebuilt a signature per record
and rescanned each mind's lexicon once per record, **even with no socket open**, then
JSON-ified it to zero screens. Three changes, none of the simulation: `broadcast` returns
before encoding when `sockets.size === 0` and the tick site skips `bodiesView` (the first
open screen gets `/api/world/state`, then the feed); `ruleSignature` memoises per record in
a `WeakMap`; a new `wordIndex` resolves a mind's words in one pass (`techniqueViews`,
`maybeNameConcept`). On the live state **body view 19.616 → 8.392 ms/call (2.34×)**, **naming
scan 7.740 → 1.940 ms (3.99×)**. **Verified** (fallback host, `git archive 2017598`):
`npm run typecheck` **`EXIT=0` on all seven projects**, whole suite **143 files / 1 519
tests / 0 failed / 262.32 s**, no test adapted. **No deploy** (GHCR `:latest` cannot be
rebuilt while CI is refused), so the "after" CPU is the sum of the hot spots the profile
named that are now zero or memoised. **The optimisation is now deployed** (owner-authorized,
same session, D59 in `project_vision.md`): with CI still billing-refused the owner asked to
compile on the **fallback build host `192.0.2.12`** and deploy to `192.0.2.10`. The
committed tree was built with CI's own commands (native amd64, no QEMU), the two images pushed
to GHCR (`sha-bf5d909…` + `:latest`, revision label = HEAD), and `scripts/deploy.sh` ran
unchanged — both containers now run `bf5d90924a40`, `/api/health {"ok":true}`, the served
bundle is `assets/index-CN6aOu7c.js`, the world was **not reset** (tick 251 755→251 811). Live
CPU with no browser open is now **18.93 % of one core** (`/proc`, 568 ticks / 30 s), down from
**32.2 %**, RSS **248 MB** (was 388 MB). Not a CI run; the default stays CI→GHCR→deploy. The
standing rule is now written down: **the game must stay lightweight and well optimised**
(`project_vision.md` §"Session 141", and §8 below).

**Session 136 was verified on the game host, in a throwaway container (2026-12-09) —
the last resort of §7, not CI.** The run on the pushed commit `26031d1`
(`48211758235`) was **refused again**: `typecheck` and all four test shards went
`completed / failure` in **2 s with no step executed**, and `build`/`images` were
skipped — the same billing refusal as `48200772269` and the runs before it, not a red
test; the fallback build host is still unreachable (`No route to host`). The gate then
ran on `192.0.2.10` in a `node:22-bookworm-slim` container (`--cpus=2 --memory=2g`,
`/storage/build/ais136`, never the stack, whose uptime was 81 minutes and whose world
was not touched):
`npm run typecheck` **exit 0 on all seven projects**; `apps/server` **41/42 files,
308/315 tests, 0 failures** — the one file a vitest worker `onTaskUpdate` RPC timeout
dropped under the 2-thread cap (`digest.test.ts`) re-run with `journal-compression` +
`journal-reclaim` + `persistence`, **4 files / 31 tests / 0 errors** — and the new
`journal-reclaim.test.ts` alone **7/7 in 2 147 ms**. The **server bundle was built from
the patched tree** (`esbuild`, **3 005 129 B**, `reclaimJournal` present; the earlier
doubt was `ls` inside the container reporting UTC). The measurement
(`scripts/measure-journal-reclaim.ts`, live database on a tmpfs, `VACUUM INTO` copies on
the SSD) walked the deployed journal's shape to **378.9 MB → 7.8 MB (−97.9 %)** in **421
passes / 124 s of CPU**, digest unchanged, `integrity_check ok`. **Idle run, read from
the deployed world with no action of this session:** over 70 s it advanced
**245 998.80 → 246 004.95** ticks on its own, its digest moved
`7d484af894ec4d91` → `36053919363b75ea`, while its chronicle stood at **25 831 events**
(25 725 at the session-135 deploy) and the journal at **17 105 rows** (15 099 when
session 134 measured the record) — the world kept writing while nobody touched it.
Nothing was deployed: the numbers are the deployed journal's shape, not the deployed
file.

**Session 133 was verified on the game host, in a throwaway container (2026-12-08) —
the last resort of §7, not CI.** The owner repeated the same report a session later (*"gli
animali sembrano brutti, intendo graficamente"*), which is the diagnosis: a rework asked for
twice was not finished. This session gave the trunk a **chest width** (`Morphology.width`,
0.30–0.66 of a shoulder height — head-on, every animal had been a pipe), rebuilt the
foreshortened **end views** (`END`: `axis` 0.14, `rise` 0.34, `headGrow` 1.22, `nearLeg`/
`farLeg`, `HEAD_BIAS` 0.35), fixed the **painting order** that left the ink stroke of one mass
lying across another (neck before trunk, cheek before skull, ears and horns before the head,
chest over all four legs), made the trunk share **one** lit ramp and each mass lit along its
own minor axis, and gave the **lion and the boar their tails** back (`bushy` is fat, not
existence). A test caught a real bug: the far pair of legs was drawn 0.6–1.5 px **below the
ground**. End views measure **0.83–1.16** of the profile height and front width/height
**0.41–0.93** (was 0.15 — a totem). CI is still billing-blocked (the runs on the two previous
sessions' commits, `48159462250` and `48137510087`, were refused with *"recent account payments
have failed or your spending limit needs to be increased"*), so the gate ran on
`192.0.2.10` in a `node:22-bookworm-slim` container (`--cpus=3 --memory=2g`,
`/storage/build/ais-check-133`, never the stack). On the final tree: `npm run typecheck` **exit
0 on all seven projects**, `faunaart.test.ts` **17 passed / 0 failed**, and the **whole web
suite — 42 files, 400 tests, 83 s, exit 0**. The whole-repo suite was started three times and
never finished on one 3-CPU container (CI shards it into four); the third run was stopped at 32
minutes with **197 test files green and no failure**, which is a partial run and is **not
claimed**. `faunaart` is imported by `world.ts` and by its own test only (`grep`), so the web
suite is the complete gate for this diff. Five sheets painted by the **real modules** are in
`docs/verification/fauna-sheet-133.png`, `-front-`, `-closeup-`, `-meadow-1x-`, `-meadow-2x-`.
**No deploy**: no image of this commit exists on GHCR until CI runs. See `MEASURE.md`
§"Session 133". Declared limits of the drawing: no fur texture (coats are smooth ramps, and
`dapple` is the only pattern), and the camel's profile is the weakest silhouette of the eleven.
**Session 132 was verified on the game host, in a throwaway container (2026-12-08) —
the last resort of §7, not CI.** The owner's second report from the live game (*"gli
animali sembrano brutti"*): the fauna painter was rewritten as pure geometry painted
twice — one fused ink silhouette, end views foreshortened instead of llama-tall, the
texture frame measured from the drawing — and a 14-test contract was added
(`apps/web/test/faunaart.test.ts`). CI is still billing-blocked (the run on the docs commit
`637c2ec`, `48159462250`, was refused in 3 s with *"recent account payments have failed or
your spending limit needs to be increased"* — `typecheck` and the four shards `failure`,
`build` and `images` `skipped`), so the gate ran on `192.0.2.10` in a
`node:22-bookworm-slim` container (`--cpus=3 --memory=2g`,
`/storage/build/ais-check-130`, never the stack). On the final tree: `tsc -p apps/web`
**exit 0**, `faunaart.test.ts` **14 passed / 0 failed**, and the **whole web suite — 43
files, 398 tests, 46 s, exit 0**. End views measure **0.77–0.98** of the profile height
(was ~1.5); four sheets painted by the **real modules** are in
`docs/verification/fauna-before-after-132.png`, `-views-`, `-closeup-`, `-herd-`. **No
deploy**: no image of this commit exists on GHCR until CI runs. See `MEASURE.md`
§"Session 132".
**Session 131 was verified on the game host, in a throwaway container (2026-12-08) —
the last resort of §7, not CI and not the fallback build host.** The owner reported the
half-moons on the map; they are the inhabitants' heaps and the sprite drew a dome instead of
a pile. CI is still billing-blocked (the run on the delivering commit `7d8f524`, `48137263760`,
was refused in 2 s with *"recent account payments have failed or your spending limit needs
to be increased"*; so were `48124345141`, `48118329107`, `48085979421`), so the gate ran on
`192.0.2.10` in a `node:22-bookworm-slim` container
(`--cpus=2 --memory=2g`, `/storage/build/ais-check-131`, never the stack). On `c681f63`:
`npm ci`, `typecheck` **green on all seven projects**, `structureart.test.ts` **12 passed / 0
failed, 4.51 s**. On `060af16` (the frame fix the screenshots forced): `typecheck` **green**,
the same file **14 passed / 0 failed, 4.67 s**; the first run of that fix was **red** —
`error TS2304: Cannot find name 'baseHalfH'` and 6 of 14 tests failing — and that is recorded
because the gate caught a real bug. The **whole suite was started and stopped after 32 min**
without finishing on two cores: not claimed. The art evidence is two screenshots painted by
the **real modules** in Chromium (`docs/verification/heap-before-after-131.png`,
`heap-range-131.png`). **No deploy**: no image of this commit exists on GHCR until CI runs.
See `MEASURE.md` §"Session 131".
**Session 130 was verified on the game host, in a throwaway container (2026-12-08) —
the last resort of §7, not CI and not the fallback build host.** CI is still
billing-blocked (it refused every job in 4–8 s on 2026-12-08: `48085979421`,
`48085849599`, `48085215837`, `48081640045`), and the fallback build host
`ops@192.0.2.12` refused the key this session (`Permission denied (publickey)`),
so the gate ran as the documented last resort: `node:22-bookworm-slim`, `--cpus=2
--memory=2g`, over `/storage/build/ais-check-130`, never the running stack. On the
tree of `c1f370a`: `npm ci` **270 packages**, `npm run typecheck` **green across all
seven projects**, and the reproduction file filtered to the four tests this session
is about (`npx vitest run packages/world/test/reproduction.test.ts -t "overlap|passes
energy and water"`) → **3 passed / 19 skipped, 43.7 s, exit 0**: the two new tests of
`describe("a pregnancy and a lactation overlap at a price")` and the pre-existing
conservation test that pins the milk transfer. The harness itself is not in any
`tsc` project, so it was exercised end-to-end (`npx tsx scripts/measure-demography.ts
--days 4 --seeds 1234 --sample 1 --quiet`, exit 0): the rows carry the new `overlap`
/ `milkMin` columns and the totals `milkLaw: "body"` and `lactationPregnancyFloor:
0.2`; a `tsx` probe printed the yield curve **1.0000 → 0.6000 → 0.2000** at
conception / mid / term. The **whole suite and the bundles were not run** here (the
host is ~10–20× a CI runner and shares four cores with the live world). The
**1 000-day controlled demography was not run** — declared as the next measurement,
with the reason, in §8. See `MEASURE.md` §"Session 130".
**Session 129 was verified on the fallback build host (2026-12-08) — not in CI,
which is blocked for this repository.** CI refused every job of the run on the pushed
commit `c645dfd` (`48081640045`, 14:27 UTC) in 1–2 s, before a runner started, with the
same billing notice as the runs before it (`48042981003`, `48039108690`), and the two
documentation commits that close this session were refused the same way in 4 s and 8 s
(`48085215837`, `48085849599`). On the exact
tree of `7c3c3d7`: `npm run
typecheck` **green across all seven projects**, and
`packages/world/test/reproduction.test.ts` **run whole — 20 tests, 2 877 s, exit 0** — in
the same invocation as `packages/world/test/purity.test.ts` (**8 tests**, 314 ms):
`Test Files 2 passed (2) / Tests 28 passed (28)`. That file carries the three new tests
of `describe("a nursing body's cycle returns from her own store, not from a date")`, the
pre-existing test this session edited (`-t "in the days after a birth"`), and the three
band simulations the new fertility rule had to leave standing — 400-day renewal, the
day-by-day conception loop, and two identical 120-day runs that must agree.
`packages/world/test/reserve.test.ts` also **6 tests passed**. The **whole suite was not
run here**: the host is ~10–20× a CI runner and the 117 files did not fit in a session
(12 files in 40 min, `body.test.ts` alone 707 s, `reproduction.test.ts` alone 48 min). The
unit is **the end of the constant inside the birth interval** — the amenorrhoea is now a
predicate on the mother's own store, with `--old-cycle` as a control on the same tree —
and the measurement is 1 000 simulated days on seed 1234 in two arms: **8 births / 24
living** against **5 births / 22 living**, at the same CPU cost, with the price declared
(an infant of
1.15 y that starved in the window where three nursing mothers conceived again). See
`MEASURE.md` §"Session 129". No image was built and nothing was deployed: the game host
keeps running the revision session 119 deployed.
**Session 128 was verified on the fallback build host (2026-12-08) — not in CI,
which is blocked for this repository.** CI refused every job of run `48032005619`
(`d7ae398`) and of the documentation commit after it, in under five seconds each,
before a runner started, with a billing notice; the fallback host was used instead,
per the owner's decision of 2026-12-08 (README §"Continuous integration", the
machine's address is in memory, not here). Commit `1af5cb8` (tree identical in code
to `d7ae398`): `npm ci` **271 packages**, `npm run typecheck` **green across all
seven projects**, `npx vitest run --reporter=dot` → **140 files / 1 475 tests
passed, 0 failed, 274.77 s**. The `npm run build` step was launched on the same
tree; the host stopped answering on port 22 while it ran and could not be asked for
its exit code, so **the bundles are unconfirmed** and are declared so. The two
`linux/amd64` images were not built: nothing is deployed from this session, and the
registry is the only source of a deployed image.
**Why CI could not run.** Every job of run `48032005619` (commit `d7ae398`) was
refused in under two seconds with *"The job was not started because recent account
payments have failed or your spending limit needs to be increased"*; a re-run at
09:41, the run on the documentation commit and a `measure-demography` dispatch were
refused the same way, while a **public** repository of the same account kept running
its workflows — so the block is an account/plan state, not the workflow. Nothing is
built or tested on the worker or on any project machine; the gate moved to the
**fallback build host** named in memory, and the result above is that reading. What
the one CI run that really executed (`48029044909`, `838a564`, 09:24) reported is
still worth keeping: `typecheck` green, shards 2, 3 and 4 green, shard 1 red on
exactly two assertions of the new tests, both fixed in `d7ae398`. The demography
dispatch that would print `raiseWorth` / `raiseCostly` / `savedKcal` is **still
pending** — it needs Actions — and nothing was deployed from this session.
**The last time the tree was verified** (2026-12-08, session 127 — in CI and
nowhere else): run **47990797628** on `main` (`f024410`) is **green end to end in
10 min 41 s** — `typecheck`, the suite across four shards (all green), `build`, and
`images (linux/amd64)` with both images. The unit is the **opening of unit 5**: the
demography harness now asks the world's own deliberation turn with `--quiet` as the
control, and the two defects that measurement exposed are fixed — the lee filed by
the ground it shelters (`ShelterIndex`), and the labour that now stops on a failing
need (`labourFails`, the minutes kept on the errand). The demography itself ran as
three dispatch-only CI runs on the same commit (`47984492493`, `47990806277`,
`47990817463`), 1 000 simulated days × 3 seeds, gateway off; the numbers, the four
audits and the verdicts are in `MEASURE.md` §"Session 127" and
`project_vision.md` §"Session 127" (D26–D28). No deploy was made from this session:
no visual state changed, and the world on the game host keeps running the revision
session 119 deployed.
**The run before it** (2026-12-08, session 126 — in CI and
nowhere else): run **47968021005** on `main` (`cd707ed`) is **green end to end in
7 min 24 s** — `typecheck`, the suite across four shards (all green), `build`, and
`images (linux/amd64)` with both images. The unit is the **second half of unit 4**:
the band now **invents** the heap it raises (a cold failing need, open ground,
moving air → a `create` rule whose effect is the mass a pair of hands lifts in a
day; the same effect offered to the model's invention prompt), `maybeInvent` asks
the body **with a problem** instead of the next one in a cursor, and — because the
measurement could not be believed until the cost was — the elevation field stopped
walking every act of the world to answer one tile and folding its whole history
into a signature on every tile read (`actIndexOf` + the list-keyed signature memo;
20 000 tile reads were 1 697 ms at 200 acts and are 143 ms, the 30-day harness went
77 s → 33 s and the 120-day run from >900 s, abandoned, to 138 s). The numbers,
the audits and the verdicts are in `MEASURE.md` §"Session 126" and
`project_vision.md` §"Session 126" (D23–D25). No deploy was made from this
session: the world on the game host keeps running the revision session 119
deployed, and the bundle CI has built since (sessions 120–126) is left to a
deliberate deploy by the owner rather than to an automatic restart of a living
world.
**And before that** (2026-12-08, session 125 — in CI and
nowhere else): run **47953812190** on `main` (`f0e701e`) is **green end to end in
9 min 0 s** — `typecheck`, the suite across four shards (all green), `build`, and
`images (linux/amd64)` with both images. The unit is the **first half of unit 4**:
a heap now **digs the hole it was raised from** — its per-tile ledger
(`kg/(ρ·A)`) becomes a `GroundShift` *cut* (a take with no give, matter conserved
on the lattice), `structure.cutShiftOf` turns the ledger into it, `sim.ts` appends
it the tick the heap is finished (idempotent) and brings a legacy snapshot up to
the record by reading it — and it is **drawn** as a true 2D isometric sprite
(`apps/web/src/render/structureart.ts` + `WorldEngine.setStructures`): height
`heightM × BODY_PX_PER_M`, base the heap's own (its mass and bulk, `heapBaseM`),
colour the
substance that gave most of its mass, anchored on the south vertex, y-sorted on
its southern tile, shaded from the one ephemeris and faded when it would hide the
followed body. New/updated cases: `packages/world/test/ground.test.ts` §"a cut is
a take with no give" (**6**), `packages/world/test/structure.test.ts` §"the hole a
heap left is the take" (**3**), `apps/web/test/structureart.test.ts` (new, **4
groups / 7 cases**), `apps/server/test/sim.test.ts` (the cut across a save/reload
and an idempotent-reload digest). The `world.ts` sprite and its shadow are added
to the 2D renderer only; no `HUMAN_HEIGHT_PX` / `BODY_PX_PER_M` / zoom constant
changed. Audits this session: cap **676** and sandbox **480** on the recorded
source-only command, both **unchanged** (the new code adds none); 2D isometric and
scale as in `MEASURE.md`. No deploy was made from this session.

**The run before it** (2026-12-07, session 124 — in CI and
nowhere else): run **47945497890** on `main` (`2a7ffa3`) is green end to end in
**6 min 51 s** — `typecheck`, the suite across four shards **139 test files /
1 442 tests, 0 failed** (377 + 341 + 341 + 383; 35 / 35 / 35 / 34 files), `build`,
and `images (linux/amd64)` with both images. The unit is the **construction
capability**: `create` gets its first consumer, a body raises matter off a
per-tile ledger, the heap's height is a cone capped by the repose and its lee is
`height / FULL_SHELTER_M` read through `LocalSense.shelter`, so `metabolize` cuts
the wind without knowing a structure exists. Pinned by
`packages/world/test/structure.test.ts` (**8 groups, 14 cases**: the interpreter
accepts and refuses, the ledger per material, the cone, the lee as a maximum,
the four ground refusals, the **> 0.1 °C** core the lee keeps over 60 minutes,
one `'structure'` event end to end, `normalizeStructure` re-derivation) and by
`apps/server/test/sim.test.ts` (the heap across a save and a reload with the same
digest; a legacy snapshot reads as `[]`; the `t=0` key list names `structures`).
The red run before it, **47944202918**, failed shard 3 on exactly that last test
— the empty-ontology case pins the key list, so a new state key is red until it is
named with the reason it is physical state and not knowledge — and the fix is
`2a7ffa3`. Audits this session: cap **676**, sandbox **480** (unchanged), 2D
isometric and scale (no renderer and no sprite touched; the heap is not drawn
yet, declared in §8). No deploy was made from this session.

**The run before it** (2026-12-07, session 123 — in CI and
nowhere else): run **47919779585** on `main` (`94819df`) is green end to end in
**11 min 23 s** — `typecheck`, the suite across four shards **138 test files /
1 427 tests, 0 failed** (372 + 329 + 382 + 344; 35 / 35 / 35 / 33 files),
`build`, and `images (linux/amd64)` with both images. The unit is the **slice cut
of `stepBodies`** (the body layer's own `BODY.MAX_STEP_MINUTES`, now inside the
function and not only in `stepBand`) plus the four defects CI found in the fauna
unit before it: run **47904988188** was red on all four shards (the herd-land
lookup handed over unbound), **47906699702** on `home.test.ts`, **47907934584**
and **47917670946** on the growth and conception cases of
`reproduction.test.ts`. Pinned by the three cases of
`packages/world/test/body.test.ts` §"a slice is a length of simulated time, not a
knob of the caller" (20 days at 10-minute and at 2-minute slices give the same
body digest: 22.6 s; 2 days at 60 and at 2 likewise: 3.1 s; `world.now` lands on
the minute asked for), with `fauna.test.ts` (15) and the demography and
reproduction cases still green. The audits (cap **645**, sandbox **480**, 2D
isometric, scale, purity, determinism) are in
[`MEASURE.md`](./MEASURE.md#session-123--audits-2026-12-07). **Declared cost**:
the slowest shard is now 9 min 33 s (`test (shard 4/4)`), because the frozen
demography cases run the band at the tick's two-minute slices; re-balancing the
shards by weight rather than by file order is a named next step, not a hidden
one. No deploy was made from this session.

**The run before it** (2026-12-07, session 117 — in CI and
nowhere else): run **47747597698** on `main` (`f8ee708`) is green end to end in
**8 min 30 s** — `typecheck`, the suite across four shards **133 test files /
1 372 tests, 0 failed** (368 + 328 + 327 + 349; 34 / 34 / 34 / 31 files), `build`,
and `images (linux/amd64)` with both images for `sha-f8ee708…` and `:latest`
moved onto them. The unit is **a meal picked for the person a mind named**
(`packages/world/src/will.ts`: `Intention.pick` and `parseIntention`'s
`no-person`; `body.ts`: `Body.handFor` — state, digest and view —, the gather in
`pursueIntent`, `gatheringFor`, the rewritten `keepFor`, `payFromHand`, the seek
in `decide` and the arrival branch in `stepBodies`), with the `keptFor` marker
telling a picked meal from a debt settled. Pinned by
`packages/world/test/share-kept.test.ts` (15) with `repay.test.ts` (8) and
`share.test.ts` (15) still green; the numbers and the audits (cap, sandbox with
the production idle run, 2D isometric, scale, art, determinism, purity) are in
[`MEASURE.md`](./MEASURE.md#session-117--audits-2026-12-07).
`./scripts/deploy.sh` carried it: both pulled manifests read `f8ee708c1b05` and
`amd64`, the stack restarted, `/api/health` answered
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, the host reported
`running revision f8ee708c1b05` ticking at **218 394.4** with **19 981** events
(digest `05005af9c1498fc2`) — the world's chronicle kept growing from tick
**216 336.2** / 19 572 events when session 116 was read, with nobody asking it to.
The commit that records this sentence is **documentation-only** and needs neither
a rebuild nor a restart.

**The run before it** (2026-12-07, session 116 — in CI and
nowhere else): run **47727891503** on `main` (`b19f569`) is green end to end in
**6 min 24 s** — `typecheck`, the suite across four shards **132 test files /
1 357 tests, 0 failed** (349 + 321 + 321 + 366; 33 / 33 / 33 / 33 files), `build`,
and `images (linux/amd64)` with both images for `sha-b19f569…` and `:latest`
moved onto them. The unit is **a carried meal taken to the one it is owed**
(`packages/world/src/body.ts`: the `'repay'` verb, the seek in `decide` with its
`HAND_SEEK_TILES` radius and its room check, the walk in `stepBodies` that
re-reads the creditor each step and leaves the payment to the hand pass of
session 113; `packages/world/src/params.ts`: `HAND_SEEK_TILES` 24), with the
badge, the sheet label and the chronicle verb in both languages. Pinned by
`packages/world/test/repay.test.ts` (8) with `share.test.ts` (15) still green; the
numbers and the audits (cap, sandbox with the production idle run, 2D isometric,
scale, art, determinism, purity) are in
[`MEASURE.md`](./MEASURE.md#session-116--audits-2026-12-07).
`./scripts/deploy.sh` carried it: both pulled manifests read `b19f56948638` and
`amd64`, the stack restarted, `/api/health` answered
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, the host reported
`running revision b19f56948638` ticking at **216 336.2** with **19 572** events
(digest `8bae432627b59529`) — the world's chronicle kept growing from tick
**215 694.8** / 19 439 events when session 115 was read, with nobody asking it to.
The commit that records this sentence is **documentation-only** and needs neither
a rebuild nor a restart.

**The run before it** (2026-12-06, session 114 — in CI and
nowhere else): run **47716061033** on `main` (`d201f6f`) is green end to end in
**9 min 2 s** — `typecheck`, the suite across four shards **131 test files /
1 343 tests, 0 failed** (326 + 346 + 355 + 316; 33 / 33 / 32 / 33 files), `build`,
and `images (linux/amd64)` with both images for `sha-d201f6f…` and `:latest` moved
onto them. The unit is the will's own verb to order a gift (`share` in
`packages/world/src/will.ts` with `COLLECTIVE_ACTIONS` beside it, the step in
`packages/world/src/body.ts` with `hasSomethingToGive` / `giveFromStore`, the
group refusal in `apps/server/src/deliberate.ts`): a mind names the place of the
person to be fed, the body walks there and hands over part of its own store
through the same `exchange()` and the same limits the reflex at a patch uses, and
a group is refused the verb. Pinned by `apps/server/test/will-share.test.ts` (8)
with `will.test.ts`, `collective.test.ts` and `camp.test.ts` still green (31); the
numbers and the audits (cap, sandbox, 2D isometric, scale, determinism) are in
[`MEASURE.md`](./MEASURE.md#session-114--audits-2026-12-06), together with the
three-year demography run that closed the carrying-capacity debt of §8.
`./scripts/deploy.sh` carried it: both pulled manifests read `d201f6f89ffd` and
`amd64`, the stack restarted, `/api/health` answered
`{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`, the host reported
`running revision d201f6f89ffd` ticking at **215 071.6** with **19 343** events
(digest `0d76c442d6a9db0d`) — the world's chronicle kept growing from tick
**214 124.3** / 19 141 events when session 113 deployed, with nobody asking it
to. The commit that records this sentence is **documentation-only** and needs
neither a rebuild nor a restart.

**The run before it** (2026-12-06, session 111 — in CI and
nowhere else): run **47654920064** on `main` (`6bdf2a8`) is green end to end in
**7 min 55 s** — `typecheck`, the suite across four shards **129 test files /
1 317 tests, 0 failed** (343 + 324 + 310 + 340; 33 / 33 / 33 / 30 files), `build`,
and `images (linux/amd64)` with both images for `sha-6bdf2a8…` and `:latest` moved
onto them. The unit is the S4 `leadership` mechanism (`packages/world/src/lead.ts`,
`LEADER`, one `Body.standing`, the `convene()` override, one chronicle line),
pinned by `packages/world/test/lead.test.ts` (14) and `apps/server/test/lead.test.ts`
(3 through the real deliberator); the numbers and the audits (cap, sandbox, idle,
determinism) are in
[`MEASURE.md`](./MEASURE.md#session-111--audits-2026-12-06). `./scripts/deploy.sh`
carried it: both pulled manifests read `6bdf2a86e26c` and `amd64`, the stack
restarted, `/api/health` answered `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`,
the host reported `running revision 6bdf2a86e26c` ticking at **208 089.7** with
**18 167** events (digest `7a032cb31848e35b`) — the world's chronicle kept growing
from tick **190 211** / 15 246 events when session 110 deployed, with nobody
asking it to. The commit that records this sentence is **documentation-only** and
needs neither a rebuild nor a restart.

**The run before it** (2026-12-05, session 109 — in CI and
nowhere else): the run of this commit on `main` is recorded in
[`MEASURE.md`](./MEASURE.md#session-109--audits-2026-12-05) together with the
harness that proves the unit (`scripts/chronicle-check.mjs`: an idle world of 134
rows written by itself in 1.8 simulated days with nobody acting, a page of 100 of
that record, a cursor walk that reaches every row, "Load older" delivering a
genuinely older page, a filter answered by the whole record, no console or page
errors) and the two shots it took. The two new test files (`apps/server/test/
chronicle.test.ts`, `apps/web/test/chroniclepages.test.ts`) and every existing
reader of `/api/chronicle` are green, the purity test is green, and
`npm run typecheck` is green on all six workspaces. Run
**47550580226** on `main` (`9e695df`) is green end to end in **5 min 50 s** —
`typecheck`, the suite across four shards **125 test files / 1 293 tests, 0 failed**
(329 + 327 + 300 + 337; 32 / 32 / 32 / 29 files), `build`, and `images
(linux/amd64)` with both images for `sha-9e695df…` and `:latest` moved onto them.
`./scripts/deploy.sh` carried it: both pulled manifests read `9e695df1525f` and
`amd64`, the stack restarted, `/api/health` answered
`{"ok":true,"db":"ok","worlds":1}` and the host reported `running revision
9e695df1525f`, ticking with **15 943** events. The commit that records this sentence
is **documentation-only** and needs neither a rebuild nor a restart.

**The run before it** (2026-12-05, session 108 — in CI and nowhere else): run
**47513635129** on `main` (`85960eb`), green end to end in
**7 min 38 s** — `typecheck`, the suite across four shards **123 test files /
1 283 tests, 0 failed** (31 / 30 / 31 / 31 files; 346 + 324 + 296 + 317 tests, the
rewritten `persistence.test.ts` and `digest.test.ts` among them), `build`, and
`images (linux/amd64)` with both images for `sha-85960eb…` and `:latest` moved
onto them. `./scripts/deploy.sh` carried it: both pulled manifests read
`85960eb4150b` and `amd64`, the stack restarted, `/api/health` answered
`{"ok":true,"db":"ok","worlds":1}` and the host reported `running revision
85960eb4150b`. The documentation entry that followed — `e6831f9`, green in its own
run **47515229077** (4 min 45 s) — was deployed as well and rebooted the same deep
journal (journal **12 996**, `anon` 208 134 144 B, `peak` 553 545 728 B,
`RestartCount` 0): the host now runs `e6831f98878e`. The commit that records this
sentence is **documentation-only** and needs neither a rebuild nor a restart.

**The defect this run closes — a boot that read the whole journal.** The deployed
`game-server` was in an OOM restart loop (259 restarts, `oom=true`, exit 137, a
process that listened and died ~45 s later) because every boot materialised the
12 967-entry, 276 MB `decision_journal` and hashed it as one string: `memory.peak`
**1 317 662 720 B** of a 1 342 177 280 B cgroup, `anon` **931 966 976 B**. After
the fix, at 427 s of uptime on the same world: `memory.current` 359 235 584 B,
`memory.peak` **607 608 832 B** (45 % of the ceiling), `anon` **243 310 592 B**
(−74 %), `RestartCount` **0**, `oom=false`, and `/api/status` reporting
`writes.journalEntries` **12 988** — the whole record, not the 128-entry window
the process holds — at tick 190 211.05 with digest `0139412c353fb9f5`.
**Idle run** (nobody acting, browser closed, gateway irrelevant): tick
**190 135.25 → 190 211.05** (+75.8 simulated minutes in ~7 min wall), the
chronicle **15 234 → 15 246 events** (+12), the journal 12 979 → 12 988, the
digest `884d0ef1a55c6d95 → 0139412c353fb9f5` — the world produced its own events
with no player action. **No art gate this session**:
not a pixel of the drawn world changed (no renderer, atlas, camera or tile was
touched), so no before/after screenshots are claimed; the 2D isometric and scale
audits are recorded in [`MEASURE.md`](./MEASURE.md) with that declaration.

**The run before it** (2026-12-03, session 107 — in CI and
nowhere else): run **47144584662** on `main` (`838e990`), green end to end in
**6 min 53 s** — `typecheck`, the suite on four shards **123 test files, 0
failed** (31 / 31 / 30 / 31; the new `ecotone.test.ts` and the extended
`farmap.test.ts` among them), `build`, and `images (linux/amd64)` with both
images `sha-838e990…` and `:latest` moved onto them; the built web image proxies
`/api` to `game-server:8080` and `/api/health` answered
`{"ok":true,"path":"/api/health"}`. The art gate was taken at the boundary the
tests pin — seed `hashSeed('society')`, camera tile `-3833,-721`, local 13:26
(sun 49.3°), `?preview=1`, headless Chromium (SwiftShader, no GPU host
reachable): `docs/verification/s107-ecotone-before-1x-1600.png` →
`s107-ecotone-after-1x-1600.png`, plus `…-after-2x-1200.png`,
`…-night-1x-1600.png` and `…-mobile-390.png`; pixels before → after mean
|Δluma| **1.583**, 9.29 % of the ground above 5, max 92.2. An **idle run** on the
world the host was running then (session 106's image `bda266b`), nobody acting
and the browser closed, moved tick
**172 950.85 → 172 975.30** (+24.45 simulated minutes in 123 s wall) and grew
the chronicle **11 769 → 11 774 events** (digest
`23c0d4fc92b22ccd → ef262b785d9b9780`). Numbers in
[`MEASURE.md`](./MEASURE.md). The gate is read on the dev screen of the same seed
— the deployed instance answers a headless browser with the login screen — and no
GPU host was reachable, so the harness ran here in headless Chromium with
SwiftShader, as declared in every previous session. **Determinism:** the chunk
digest the determinism tests build covers the fields the world *is* (height,
level, biome, water, species, cover, paint, tone, terrace edges, shore mask) and
not the derived drawing fields, so the digest of a seed did not move and the
snapshot hash cannot move: the picture changed, the world did not.

This documentation commit **`e2511cd`** is green in its own run **47150781631**
(typecheck, four shards, both images) and is the commit the game host now runs:
`deploy.sh` checked the label before *and* after the restart
(`running revision e2511cd0c29b`), `/api/health`
`{"ok":true,"db":"ok","worlds":1}`, the restored world alive at tick
**173 449.40** with **11 817 events**, `backup.lastError: null`,
`snapshots: 3`. The deployed bundle `assets/index-DD0NICbD.js` carries the
mechanism end to end — the halo pass that fills the field
(`_.ecotone=aP(_.biome,l)`), the overview mix
(`t.ecotone&&!t.water&&!t.earth`), and the play band's blend with the
`zIndex = depth + 1` the tests do not reach. Idle on the running image, nobody
acting, 160 s wall: tick **173 520.80 → 173 551.30** (+30.5 simulated minutes),
chronicle **11 828 → 11 829 events**, and the decision journal had reached
**11 910** from the 11 866 it stood at before the deploy.

**The verification before it** (2026-12-03, session 106 — in CI and
nowhere else): run **47108997021** on `main` (`bda266b`), green end to end in
**6 min 53 s** — `typecheck`, the suite on four shards **122 test files, 0
failed** (31 / 31 / 31 / 29; the new `people.test.ts` among them), `build`, and
`images (linux/amd64)` with both images `sha-bda266b…` and `:latest` moved onto
it. Then `./scripts/deploy.sh` checked the revision label before *and* after the
restart (`running revision bda266b7960e`); `/api/health`
`{"ok":true,"db":"ok","worlds":1}`, `/api/status` **11 416 events**, digest
`ab627ac9735bc1f6`, `backup.lastError: null`, `snapshots: 5`. The deployed
bundle carries the new logic — `assets/index-rlKCAwH5.js` holds the anchor sort
(`count-h.count||h.x-f.x||h.y-f.y`) and `peopleAnchors` over
`[...this.bodies.values()]`. In the browser harness the engine was given two
groups (7 at `500,500`, 4 at `100,100`): Home put the camera at **(502, 500)**,
the secondary control at **(101, 100)**, and with nobody alive Home returned to
the **spawn (4032, 1152)**; the camera bar at 390×844 shows the cycle control
only when there is more than one group
(`docs/verification/s106-camera-bar-two-groups.png`, a crop of the bar alone).
An **idle run** on the deployed world, nobody acting and the browser closed,
moved tick **171 071.55 → 171 087.95** (+16.4 simulated minutes in 82 s wall)
and grew the chronicle **11 440 → 11 443 events** (digest
`7ef34c5a7c09e9f9 → bc742ac5ad43ec01`). Numbers in [`MEASURE.md`](./MEASURE.md).
The documentation commit that follows is green in its own run **47112012986**
(typecheck, four shards, both images) and changes no runtime file, so the image
the game host runs is still `bda266b`: no rebuild, no restart, declared.

**The verification before it** (2026-12-03, session 105 — in CI and
nowhere else): two runs, because the unit had a follow-up. `b42bfd6` — the
camera default and the ground-debt verdict — is run **47084150573**, green in
**7 min 0 s**; `0eec4a3` — the breakpoint made a single constant — is run
**47086501574**, green in **6 min 54 s**: `typecheck`, the suite on four shards
**121 test files, 0 failed** (31 / 31 / 31 / 28; slowest shard 4/4 at 4 min
49 s, the reproduction suite), `build`, and `images (linux/amd64)` with both
images tagged `sha-0eec4a3…` and `:latest` moved onto it. Then
`./scripts/deploy.sh` pulled them, checked the revision label before *and*
after the restart (`running revision 0eec4a383b94`); `/api/health`
`{"ok":true,"db":"ok","worlds":1}`, `/api/status` **11 066 events**, digest
`5f4d1f7d4fec0b72`, `backup.lastError: null`, `snapshots: 5`. The deployed
bundle carries the change and its refactor: `assets/index-CKjSy_Hw.js` holds
`Bc=620, gR=.75; function c_(t){return Number.isFinite(t)&&t<=Bc?gR:eT}` — the
one breakpoint, the phone's 0.75× and `defaultZoomFor` — and **exactly two**
occurrences of `620` in the whole bundle. An **idle run** on that world with
nobody acting and the browser closed moved tick **169 462.80 → 169 530.45**
(+67.65 simulated minutes in 5 min 41 s wall) and grew the chronicle **11 084 →
11 095 events** (digest `8e6c78ceb83d0ae9 → 512ba2ef66257943`). Numbers in
[`MEASURE.md`](./MEASURE.md). The documentation commit that follows changes no
runtime file, so the image the game host runs is still `0eec4a3`: a
documentation change needs neither a rebuild nor a restart, declared. That
documentation commit is green in its own run **47090747280** (typecheck, four
shards, both images — nothing changed in the runtime).

**The verification before it** (2026-12-03, session 104 — in CI and
nowhere else): run **47005953753** on `main` (`c8d6e8c`), green end to end in
**6 min 17 s**: `typecheck`, the suite on four shards **1 266 tests, 0 failed**
(324 / 320 / 291 / 331), `build`, and `images (linux/amd64)` with both images
tagged `sha-c8d6e8c…` and `:latest` moved onto it. Then `./scripts/deploy.sh`
pulled them, checked the revision label before *and* after the restart
(`running revision c8d6e8c87f8a`), and the restored world came back alive:
`/api/health` `{"ok":true,"db":"ok"}`, `/api/status` ticking **162 704.8 →
162 717.1** in 60 s with `events 9 930 → 9 934`, `backup.history 3`,
`lastError: null`, and the deployed bundle carrying the new ground shading
(`8.33` of `GROUND_SLOPE_SOFTNESS` found in `assets/index-Bm9-uXAw.js`).

**The baseline was red when this session opened**, and the first job was to
restore it: `0c46922` and `3ebd89b` both failed CI, the second one on a hillshade
monotonicity test that was telling the truth — the light carried the shadows'
half-turn — and this session's first push (`5554256`) failed its own new test by
one comparison (`tanh` saturates to exactly 1, so the steepest slope reaches the
share bit for bit). The commit above is the green one.

**The screenshots of this session were taken with the repository's own harness**
(`scripts/capture.mjs` driving the system Chromium on the development machine
against a `vite` dev server pointed at the live world), not with an MCP browser:
no GPU host was used for this unit, because the change is a shading constant and
the art gate is a still, not a frame-rate run.

**The last time the tree was verified** (2026-12-02, session 103 — in CI and
nowhere else): run **46964818839** on `main` (`3465b94`), green end to end in
**7 min 30 s**: `typecheck` 40 s, the suite on four shards **1 243 tests, 0
failed** (310 / 322 / 320 / 291), `build` 28 s and `images (linux/amd64)` 1 m
41 s, both images `sha-3465b94…` with `:latest` moved onto it. Then
`./scripts/deploy.sh` pulled them and restarted the stack with the revision
label checked before *and* after; the live check is the backup itself —
`history` **exactly three pairs**, one of them pruned permanently as the next
snapshot arrived, `/api/status` `lastError: null`, and `rclone about` **`Used
301.8 MiB`, `Trashed 0 B`, `Free 14.533 GiB`** where the account held 5.751 GiB
and a 5.290 GiB trash the same morning. The first push of this session
(`d7d224b`) was **red on shard 3** — three rotation tests, because the fake
remote read `deletefile --drive-use-trash=false <path>` as a delete of the flag
— and the fix is the commit above. Numbers in [`MEASURE.md`](./MEASURE.md).

The verification before it (2026-12-02, session 102): run **46948497580** on `main` (`688d566`), green end to end in
**8 min 27 s**: `typecheck` 56 s, the suite on four shards **1 236 tests, 0
failed** (2 m 29 s / 1 m 41 s / 1 m 54 s / 5 m 39 s), `build` 39 s and `images
(linux/amd64)` 1 m 54 s — both images built, pushed as `sha-688d566…`, `:latest`
moved onto that commit only after both existed, pulled back, booted and checked
for `amd64` and for the revision label. Then `./scripts/deploy.sh` pulled them on
the game host, checked `org.opencontainers.image.revision` before *and* after the
restart, and `/api/health` answered `ok` while `/api/status` read tick
**158 781.45**, **9 125 events**, digest `121eaf694c56c0cb`. An **idle run** on
that deployed world — nobody acting, the browser closed — moved it 18.4 simulated
minutes in 80 real seconds and grew the chronicle **9 125 → 9 126** (digest
`0130d940e306d5fd`). The workflows are in [`MEASURE.md`](./MEASURE.md).

The commit that carries the tests (`d76a4b4`, and the two documentation commits
after it) is green in its own run **46951841703** — **1 239 tests** on the four shards, the three new ones in
`apps/web/test/bondsheet.test.ts` among them — and it changes no runtime code, so
the image the game host runs is still `688d566`: a documentation-and-test change
needs neither a rebuild nor a restart, declared.

**Note on the two runs before it.** GitHub delivered the push events for the two
earlier commits of this session minutes late, and each delayed run — older
commit — cancelled the dispatch that was verifying the newer one by the
workflow's own concurrency rule. The publishing run of `688d566` was therefore
started by hand (`gh workflow run ci.yml --ref main`): same workflow, same
commit, same tags; what identifies the image is still
`org.opencontainers.image.revision`, which `deploy.sh` checks on both sides of
the restart.

## 7. Hosts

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
[`docs/ops/game-host.md`](./docs/ops/game-host.md), with the exact lines, the
backups beside each file and the table of how each was proved. A host reset that
loses them is reinstallable from that file plus `scripts/host/`.

The code reaches the game host as an image, never as a checkout: `git` moves the
tree between sessions, `scp` carries only `docker-compose.yml`, and nothing is
copied by `rsync`. The dated history — which sessions ran where, with which
numbers and which failures — is in [`MEASURE.md`](./MEASURE.md); the address of
the retired build host was removed from these documents on 2026-12-02 with the
host itself.

## 8. Known limits and declared debt

- **The workspace is public since 2026-12-15, and that changed two things.** (1) *The CI
  runs again.* From session 142 the account's Actions minutes were not honoured and every
  push produced a workflow refused in 3–5 s with zero steps, so a whole series of sessions
  verified on the fallback host and declared it. A **public** repository's standard runners
  are free, and the first run on this tree — `49532017633`, commit `a56a731` — is
  **typecheck green, all four test shards green, `build` green**. (2) *The `images` job failed,
  and it was the repository, not the code*: `permission_denied: read_package` on
  `ghcr.io/blastbeng/ai-society-game-server`, because that package belonged to the repository
  this session deleted and recreated to purge its history. The two packages were deleted so
  that the next run creates them linked to the new repository; **until a green `images` job
  publishes `:latest` again, a restart of the deployed stack would find nothing to pull** —
  the running containers and the host's image cache are untouched, and no deploy happens in
  this session. (3) The **history is new**: every commit SHA changed, so the revision stamped
  in the deployed images (`b1a77e4655f2`) no longer names a commit, and `scripts/deploy.sh`'s
  revision check will match only on a freshly published image.
- ~~**`/api/status` reports the world as it was last *saved*, not as it is**~~ — **closed
  2026-12-15 (session 151, D68).** Found 2026-12-13 (session 150): the handler read
  `store.getInitialWorld()` — the row of `worlds` written by the last save — while `rt.row` is the
  row the ticker advances, so the `tick` stood still between two saves and then jumped (measured
  then: **frozen at `320 557.80` for 24 s, then `+8.05`**), and every deploy gate, smoke check and
  idle-run reading in this project prints that endpoint. Re-measured before the fix on the
  deployed world: fourteen probes one second apart read **`348 441.299 954 9355` for five probes
  and then `348 443.349 954 935` for nine** — a plateau and a **+2.05 min** jump, exactly the save
  cadence times the documented 0.2 min/s — so a pace read there was a lower bound of the *save*
  cadence and never the live clock (and an eight-second sampling period hid it entirely, because
  it lands on a save each time). The endpoint now answers from `rt.row` (`tick`, `speed`,
  `paused`, `name`, and the weather of that same minute), and **the rename route no longer
  rewinds the clock**: it did `rt.row = store.getWorld(...)` after writing the new name, replacing
  the living row with the last saved one — up to 2.05 simulated minutes of the band's life lived
  twice, plus the `speed`/`paused` flags of that older moment. That one is fixed in the same
  commit (the reset route keeps its re-read: there `store.resetWorld` has just written the new
  world's row). The deployed image is unchanged — `b1a77e4655f2` — because no image is built or
  deployed without CI or the owner's explicit word (D66 of session 150); the fix reaches the site
  with the next green run.
- **An ask to the band is drawn but not yet photographed, and this session's gate is a local one**
  (declared 2026-12-13, session 149). The construction channel of §"The player in the world" now
  exists (a `WorkOrder` record, the `build` entry of the context menu, the `BuildForm`, the marker on
  the map), but **CI is billing-refused** (this commit's own run `49138286771` refused in 3 s with 0 steps, annotation *"The
  job was not started because recent account payments have failed…"* — the same refusal as sessions 143–148) and no image was
  built, so the deployed site still serves `bf5d90924a40` and the art gate for the new marker and form
  — a screenshot at 1600×1000 and 390×844, default and follow zoom, checked against the style bible —
  has **no site to be taken on**. The baseline this session is therefore a **declared local one**:
  `npx tsc --noEmit` on `packages/world`, `apps/server`, `apps/web` (`EXIT=0`) and the four touched
  suites (`64`, then `66` tests after the release fix, `0 failed`), **not** the CI run the protocol
  asks for, and the whole suite was not re-run on this host. The release pass the session added
  (`releaseOrders`) was found by auditing the unit itself: a request booked to a taker that put the
  work down is nobody's again. The next green CI run owes the deploy and the screenshots (D64).
  **Superseded in part on 2026-12-13 (session 150):** the site now serves `b1a77e4655f2`, so the
  marker and the `BuildForm` **do** have a deployed site again and the art gate for them can be
  taken there (README §2, D66); what is still owed is the shot itself, not the place to take it.
- **The game must stay lightweight and well optimised** (standing rule, dated 2026-12-09,
  session 141; the architectural statement is in `project_vision.md` §"Session 141"). The
  world is a lifelong process on a small host that also runs the simulation, so **work that
  produces nothing anyone can see is a defect with the priority of a wrong number**: a
  per-second body view encoded for zero sockets, a signature string rebuilt for a record
  that has not changed, a lexicon rescanned once per record. Session 141 closed the first
  three of that shape (32.2 % of a core, of which the tick itself was 4.1 %, now with the
  picture skipped when no screen is open and the signatures and words resolved once). The
  rule is **capability, not content** (Rule Zero): it adds no behaviour; it makes the same
  world cost less. The three changes of session 141 and the fourth of session 142 are in
  place: the body view is skipped with no socket open, the signatures and words are
  resolved once, and **a mind's records left the per-second feed** (session 142, D60):
  `bodyView` carries `techniqueCount`, and the list is read from
  `GET /api/world/body/:id/sheet` when a sheet is opened. What the rule **does not yet
  touch**, declared: the **`JSON.stringify` of the 11.5 MB hot state on every save
  (79 ms)** is now the largest single cost and is not optimised. **Session 148 audited it and
  kept it, priced** (D66): a save is written every `WORK.SAVE_SECONDS` (10) and no faster than
  `WRITE_BUDGET_MB_PER_DAY` (1 024) allows, so at the cadence the world really keeps the stringify
  is **≈ 0.013 % of a core**, and no observable behaviour changes if it is made faster — the
  standing rule bites on work that produces nothing *anyone can see*, and this work produces the
  snapshot. It becomes a unit when a save is measured to block a tick.
- **Unit 5's clause is not met, and the mechanism behind it fires on two seeds of three**
  (declared 2026-12-09, session 140). On the re-drawn bands (8 arms × 1 000 simulated
  days) the mind raises heaps on seeds 1234 and 20260101 — 57 and 15 standing against **0**
  in every quiet arm — but **on seed 7 the raising condition never fires in 1 000 days**
  (`lee` 4 kcal: the band never spends the cold-with-wind minutes the condition waits
  for), and the population does not rise above its quiet control on any seed (end 21.33
  against 20.67, born 18 against 15). Either the condition is narrower than the cold the
  world actually has, or the heap is not the answer to it. This is a defect of the
  mechanism and it is the next unit; the numbers are in `MEASURE.md` §"Session 140".
  **Session 143 removed one of the two reasons this could not be measured**: the heap
  was not a heap (its height came from the ground the rule claimed, so it was a 5–15 cm
  pancake that broke no wind — 121 of the deployed world's 124 heaps were under 30 cm) and
  it now stands on the base its own mass gives it (`heapBaseM`, D61), so a band that raises
  one really is sheltered. **Session 146 removed the second, so the seed-fragility itself
  is closed** (D65): the condition fired only in the minute a body was *cold at that
  instant* — 1.05 % of seed 1234's body-minutes, while the moving air took a mean
  279 kcal/day from each body — and it is now proposed from that measured burden against the
  heap's own labour (`Body.windKcal`, `windPaysForALee`). **Seed 7, which never raised a
  heap in 1 000 days, raises its first on day 50** and stands 15 by day 110 (median 1.38 m).
  What stays open is unit 5's clause itself, the population curve, which no run has yet
  shown: the 1 000-day eight-arm matrix is to be re-run on this tree.
  **Session 148 closed the verdict the other half of the same mechanism was reading wrongly**
  (D66): the trial compared a heap's three-day warmth against its whole labour, so it rejected
  **27 of 37 heaps (73 %) that their own whole life says paid** — measured on seed 1234, 150 days:
  38 trials, 5 worth the hours, 19 that really paid; scored against each heap's own rate over its
  standing life, the old reading was right **27.0 %** of the time and the rate reading **91.9 %**.
  The band now keeps a technique that works, and on a 400-day run the same seed goes **18 → 19
  alive, 1 birth, 0 deaths, 70 heaps**. The curve is still not shown.
- **A newborn has no thermoregulation of its own** (declared 2026-12-09, session 140, a
  hypothesis with numbers). On seed 1234's quiet arm, **three infants died of hypothermia
  on day 800** (mean age 1.1, energy 0.58–0.83): a body that cannot walk, in a cold hour,
  with a store it cannot refill, is modelled like an adult of the same age — carried and
  huddled, with an adult's ratio of surface to mass. The matrix produced the death in
  numbers for the first time; nothing was changed to hide it, and it is not priced yet.
- **A world that answers while it does not advance is not alarmed** (declared
  2026-12-09, session 137; the silence itself **closed in session 139**). From the
  ~05:36 reboot until 06:20 the unit `docker-compose@ai-society-game` was `failed` and
  `http://192.0.2.10:18090` answered nothing on the LAN and through the proxy:
  **44 minutes of world**, measured, not estimated, and the only reason it ended is
  that a session looked. Three pieces were closed host-side, all proved in
  [`docs/ops/game-host.md`](./docs/ops/game-host.md): the credential is restored before
  the pull (`registry-guard.sh`), the healer starts a failed unit that has no containers
  (`dockerctl heal`), and — **session 139** — `world-watch.timer` probes
  `/api/health` every five minutes from the game host and sends **one** Telegram line
  when the world stops answering (after two consecutive failed probes, repeat at most
  every 6 h) and **one** when it answers again, with its own credential
  (`/storage/docker/configs/ai-society-game/alert.env`, mode 600, outside the
  repository, handed to curl on stdin so it never reaches `argv`). What is still
  absent, and declared rather than implied: a world that answers `/api/health` while
  the tick is stopped, the game host being off altogether, and a revoked bot token
  (logged as `delivery failed`, not alarmed).
- **The watcher watches one machine** (declared 2026-12-09, session 139). It lives on
  the game host and probes the published port, so if that host is off, or has no route
  to Telegram, the silence is total and by construction — a second watcher outside the
  host is a different unit, not this one. The four declared limits (including the frozen
  world it cannot see) are itemised in
  [`docs/ops/game-host.md`](./docs/ops/game-host.md) §4 rather than left to be
  discovered during the next outage.
- **The registry credential is a file anything on that host can rewrite** (declared
  2026-12-09, session 137). `/storage/.docker/config.json` is 1.9 kB of mutable JSON;
  the surviving evidence is only that it was rewritten once without the `ghcr.io`
  entry (`mtime 01:56`, the Docker Hub entries intact), and **the writer is not
  recoverable** — no stack mounts it, no script on the host logs in, no backup of the
  file predates the damage. The guard makes the consequence harmless for this stack
  (a copy in `/storage/docker/configs/ai-society-game/registry-auth.json`, mode 600,
  restored before every pull) but it does not explain the cause, and nothing here
  claims it does.
- **An animal seen head-on is rounder than the real thing, and the camel is the
  weakest** (declared 2026-12-08, session 132). The profiles now read as their species
  (measured below), but the front and back views are a three-quarter built from five
  constants (`END`) and, at 2×, a camel facing the camera still reads closer to a plush
  animal than to a camel: its ears are round, its head small and its barrel narrow. It is
  a *limit of the drawing*, not of the world — the animal is the right size, stands on its
  own tile, casts its own plan-view shadow and is drawn by the same pipeline as everything
  else — and it is declared here rather than hidden. The morphology numbers in
  `ANIMAL_ART` are **tunes read off biology** (a bison's hump, a hare's thigh), not
  measurements; a species added to `FAUNA_SPECIES` inherits a plausible body at once and
  wants a pass on the sheet before it ships. Dogs, cats and the rest of the plausible
  fauna are still not in the table (sessions 123, 132).
- **The pregnancy/lactation overlap is priced on the body, but the deep-time
  demography that would show its whole-band effect has not been run** (declared
  2026-12-08, session 130). `milkYield` and `nurse()` now make a pregnant mother
  give her older child 520 → 312 → 104 kcal/day across the gestation (the
  reproduction tests pin the curve and the one-step price), and the demography
  harness carries `overlap` / `milkMin` plus the `--old-milk` control. What is
  **not** measured is the 1 000-day controlled run on seed 1234 with the two arms
  side by side: the fallback build host `ops@192.0.2.12` refused its key and
  the game host is capacity-bound (four shared cores, the live world in RAM), so
  the run is declared as the next measurement, not claimed. **2026-12-09 (session
  137): the run is now priced instead of attempted.** The fallback host still did
  not answer (`No route to host`) and the game host's four cores were shared with
  twenty-odd other stacks, so the harness was timed instead: **7.5 s of wall clock
  per simulated day** with the mind asked and **5.6 s** with `--quiet` (20-day
  probes in a `--cpus 1` throwaway container over the staged tree; session 89
  measured 0.54 s/day on the retired build host, so today it is ~14× dearer, and
  asking the mind costs another third). Two arms × 1 000 days is **≈ 4 h of
  CPU** — a CI job (`gh workflow run measure-demography.yml`), not a session, and
  CI is refused. The two partial runs (day 25 and day 50) are **not** a
  measurement and are not quoted as one. Until it runs,
  **unit 5's clause ("a curve that rises because the world changed") stays open**,
  as it has since session 127. The honest expectation is a *price*, not a gain: a
  mother who conceives while nursing now feeds her older child less, so the overlap
  costs the band rather than being free — the opposite of a dial toward more births.
- **A heap is paid for out of the ground and drawn where it stands, and is born
  from its own need** (2026-12-07, session 124; closed and re-declared
  2026-12-08, sessions 125–126). Unit 3 gave `create` its first consumer (a body raises
  a heap, height from a cone on its own base, a lee read through
  `LocalSense.shelter`); the first half of unit 4 closed the two debts it named:
  (a) the take **lowers the elevation field**: `Structure.taken`'s per-tile depth
  `kg/(ρ·A)` becomes a `GroundShift` with the fourth geometry, a **cut** (take with
  no give), so the tiles the heap was raised from are that much lower and the
  remaining matter is conserved on the lattice — see `project_vision.md` §"Session
  125" (D21); (b) the heap **is drawn**: `apps/web/src/render/structureart.ts` bakes
  a 2D isometric sprite of a **pile** — a crest leaning off centre over the skirt of
  earth that spilled at its foot (D38, session 131; until session 130 it was a
  symmetric dome, which players read as a half-moon) — whose height is
  `heightM × BODY_PX_PER_M`, whose base is the footprint's projected diamond and
  whose colour is the substance that gave most of its mass, kept across chunk
  streaming by
  `WorldEngine.setStructures`, y-sorted on its footprint and shaded from the one
  ephemeris (D22). What remains declared and not hidden: (c) what a `create` rule
  proves is that **the ground accepted the heap**, not that standing in its lee was
  *worth* the hours — that counterfactual is adoption's business and belongs with
  wealth/institutions, where a body can compare two seasons; (d) **closed,
  2026-12-08, session 126**: the deterministic proposer now proposes the `create`
  itself — a healthy body whose core has cooled, on open ground with moving air,
  works out the heap (predicate `body.coreC ≥ COLD_SEEK_BELOW_C ∧ ground.shelter <
  SHELTER_MIN ∧ air.windSpeed > SHELTER_RAISE_WIND_MPS`, effect the mass a pair of
  hands lifts in a day) — and `maybeInvent` asks the body **with a problem** instead
  of the next in a cursor, so the gateway-off reflex and the model's prompt reach
  the same rule; (e) a cut is not a hand's act: the map offers no "put this ground
  back" over it (`shiftAt` skips it) and `unmoveGround` answers `SHIFT_NOT_HAND`,
  because restoring the ground would create the matter again; (f) a tile read
  **inside a busy camp** still asks every act in its bucket: the `GroundShift`
  index is filed on buckets of `INDEX_BUCKET_TILES` (4), so the empty world reads a
  tile at ~2.4 µs against ~7 µs with 400 acts around it — a cost linear in the acts
  *near* a camp and flat in the acts of the world (`scripts/measure-act-index.ts`;
  `project_vision.md` D25).
- **The animals are a biosphere, not yet a mind** (declared 2026-12-07, session
  123). Unit 2 gave the flora consumers: a derived herd per territory cell that
  grazes, is small game, is fear and a bite, is a charge from a disturbed grazer,
  and is drawn at true scale. What it does **not** do, and says so in
  `project_vision.md` §"Session 123" (D13): no fauna policy — a predator bites what
  comes within reach and nothing chooses whom to stalk, and no mind yet orders a
  **hunt** (a body's forage takes what the ground under that act offers, so a deer
  is only food once a tool exists); fire takes the sward and kills no animal;
  predation acts on bodies only, so wolf herds and deer herds do not regulate each
  other; the sensed herd is up to `FAUNA.REFRESH_MINUTES` (20) stale while the map
  is per-frame; and `camp.ts` still counts plant productivity alone as "fed", so
  the camp does not yet know the band can eat game.
- **The band's growth is bounded by the women it was drawn with, not yet by its
  ground** (declared 2026-12-07, session 122). Measured on three seeds over 1 000
  simulated days each: **2–5 adult women at t=0**, a fertility pool of **5 / 4 /
  1**, and **0 at every sample after the first births**, because a birth removes
  its mother from the pool for 280 days of gestation + 730 days of lactational
  amenorrhoea (≈ 2.8 years). The ground is not the binding constraint on these
  seeds — 0.21–0.51 of the held ground picked, mean reserves 0.8–1.0, no
  starvation and no thirst death, the three dead all hypothermia — so units 2–5
  can raise what the ground *carries* but do not by themselves raise the number of
  births: a band with one fertile woman has an arithmetic ceiling of about one
  child every 2.8 years. The numbers are in `MEASURE.md` §"Session 122". The
  starting band's composition and the length of lactational amenorrhoea are world
  decisions that need their own unit and their own measurement; **no fertility
  constant may be moved to make a curve**.
- **A small band gives most adults some standing** (declared 2026-12-06, session
  112). Standing now counts **distinct people** who actually adopted a body's
  placed order, not follow-events and not hand-offs, so one devoted follower can
  no longer make a leader. But a band of 18 people who see each other all day still
  gives most of them *some* standing: on seed 1234, 16 of 18 had at least one
  follower at day 20 and 11 crossed `MIN_FOLLOWS`; on seeds 42 and 7 the numbers
  were 4 and 6 of 18. What discriminates a leader is therefore the **relative**
  order within a group and the threshold, never a title. The mechanism falls back
  to the majority when nobody has three actual followers, which is the intended
  behaviour and is measured (`measure-collective`, MEASURE.md session 112). A
  world with many isolated groups or a larger population is expected to spread the
  distribution; this session did not change the window or the threshold to force
  it.
- **A chronicle page is a view; the record is the table** (declared 2026-12-05,
  session 109). `/api/chronicle` answers one bounded page (`CHRONICLE_PAGE_ROWS`,
  100, clamped at the store's own 500), the record's own length under the filter
  asked, and whether anything older exists; the reader walks the rest with the
  cursor, so nothing about the chronicle is capped and nothing is deleted to make
  a page. Two consequences are written rather than hidden: the filter is part of
  the page and so is asked of the whole record (the choices in the drawer's select
  are the kinds the pages so far have carried — a kind that lives deeper joins the
  list when a page reaches it), and the rows carry `data-id`, the record's own
  identity, because a check must not have to read a sentence that is translated.
  The two indexes behind it (`events(world_id, id)`, `events(world_id, kind, id)`)
  exist so that a page is an index range and not a sort of the world's history.
- **A live record is measured with a tolerance** (declared 2026-12-05, session 109).
  `scripts/chronicle-check.mjs` compares *counts* with a documented drift allowance
  (`--drift`, 12 rows) because the band does not stop for a measurement — the record
  grew by one row twice while the check was reading it, and a check that demanded
  equality would be a check of the clock. Row identity, order and the cursor's
  behaviour are compared exactly, and the idle run it insists on (≥ `--min-events`,
  130, i.e. more than a page) is what makes the walk worth testing at all.
- **A share of a meal is a reflex, not a deliberated act, and a debt gives a
  place in the queue — not a claim on where anybody stands** (declared
  2026-12-02, session 100; amended by session 102 and by session 113). The body
  layer divides the handful it has just picked when another body within
  `SHARE_REACH_TILES` is under `SHARE_RECEIVER_BELOW`, or when it is a body **this
  one owes** under `SHARE_CREDITOR_BELOW` and the picker is not itself failing;
  the matter that moves pays the giver's debt before it becomes the eater's
  (`exchange`). Since session 113 a picker that still owes somebody and is not
  itself failing also **keeps part of the handful in its hands**
  (`HAND_KEEP_FRACTION`, capped by `HAND_KCAL_MAX` and by the debt still
  standing) and hands it over the first time the two are within reach, so a debt
  can now be paid away from the patch where it was incurred; the hands are eaten
  when the carrier is failing or owes nobody living, and death empties them. Since
  session 114 the will has a verb to order a share, and since session 115 a mind
  can name the **person** to feed (the observation reads each visible body's
  condition); since session 116 the carrier **walks to its creditor** within
  `HAND_SEEK_TILES` (24) and hands the meal over there, so a debt no longer waits
  for a coincidence. **Corrected 2026-12-09 (session 138):** the clause "a mind
  cannot ask a body to keep a portion for a named person" is stale — session 117
  gave the will a `share` with `"pick": true` that fills `Body.handFor` and
  carries the meal to the named mouth (`body.ts`), so a mind **can** ask it. What
  remains open is no obligation, no
  property, no reciprocity of behaviour (a body does not pick its companions by
  what they owe it). Those are the open
  units of S4, each a mechanism rather than a flag — and each of them has to be
  measured before it is built, because the world had to be asked twice already:
  the "surplus at the meal" does not exist (session 100) and neither does the
  crowd of failing bodies around a picker (session 102: 5 of 34 shares had a
  second failing body in reach). The hands were asked the same way (session 113,
  30 days, gateway off): carrying costs the carriers a little of the standing
  debt but does not empty the ledger — seed 1234 goes from 5 574 kcal owed to
  **636** with 162 meals handed over from hands, seed 7 from 47 to 0 with 4, and
  the demography does not move on either seed (18 living, no deaths). The walk
  was asked too (session 116, the same run with `--noseek`): seed 1234 keeps
  **353** kcal owed instead of **636** and its fullest hands are 373 instead of
  415, 17 bodies having walked a meal to a creditor; seed 7 is noise (22 against
  0 on six carried meals against four) — the mechanism buys a shorter wait, not
  survival: seed 1234 ends with 17 living and one hypothermia death against 18 and
  none, and the carrier's minimum energy is 0.836 against 0.850.
- **The build has no fallback when GitHub is down** (declared 2026-12-02, session
  101). CI is the only builder: if a run cannot start, or the registry refuses a
  push, no image appears — `scripts/deploy.sh` waits, then says so, and the world
  keeps living on the image it already runs. That is deliberate (a second build
  path is exactly what produced "the build host is offline" sessions) but it makes
  the deploy depend on GitHub's availability, and a hotfix is a commit.
- **The game host holds a GHCR credential** (declared 2026-12-02, session 101). The
  packages are private because the repository is, so the host logs in once with a
  token that has `read:packages`; the credential lives in
  `/storage/.docker/config.json` on the host and never in this repository, and
  `GHCR_TOKEN` is how a session passes it without a prompt. Revoking it stops
  deploys, not the running world.
- **A session no longer runs the suite locally** (declared 2026-12-02, session
  101). A green tree is now a property of the commit on `main` — CI, four shards —
  and a session that pushes without waiting for the run does not know whether it
  pushed green. `gh run watch` (or the deploy's wait) is the read.
- **A runtime holds the journal's tail, and an export holds the window** (declared
  2026-12-05, session 108). The `decision_journal` table is the record of every
  deliberation the world has used and **no entry is ever deleted** (only a
  `world.reset` empties it, because the world that wrote it is gone); what changed
  is that a boot no longer reads it whole. `WORLD.JOURNAL_TAIL_ENTRIES` (128) is
  what `rt.sim.journal` holds, `rt.journalSaved` counts the rows on disk and
  `journalTotal(rt)` is the whole length the panels read. Two consequences are
  declared rather than hidden: `/api/world/snapshot` states `journal.inFile` (the
  window) beside `journal.entries` and `journal.hash` (the record), so a file of a
  deep world is an observation and **not** a complete replay source — a replay of a
  deep world is read from the database. Since session 110 the will panel reads the
  record the way the chronicle does: `/api/admin/will` answers one bounded page
  (`WILL_PAGE_ROWS`, 25, asked for at most 100) of the `decision_journal` table,
  the record's own length (`status.journal`/`page.total`), an exact `hasMore` and
  a cursor (`?before=`, the oldest `seq` shown, exclusive), merging the live head
  a save has not written yet — so the first decision a world ever used stays
  reachable however old the world is, while `page.inMemory` states the window the
  process holds. The table and the digest folded from it in pages remain the
  authority: 12 967 entries are hashed, not 128.
- **The snapshot restore is a single `JSON.parse`, and its peak grows with the
  world** (declared 2026-12-02, session 99). The server boots by parsing the
  `sim_state` column into JS objects; a lived world's 8.5 MB of JSON expands past
  the 512 MB Node default and the process died at boot (the restart of this
  session). The heap is now `SERVER_NODE_OPTIONS` (1024 MB, under the 1280 MB
  cgroup), which restores service but is still a ceiling that the world will
  eventually reach. The real fix is a streaming or columnar restore that does not
  materialise the whole state at once — an S9 unit, declared here rather than
  discovered at the next deploy.
- **A simulated run is reproducible on one Node major, not across majors**
  (declared 2026-12-02, session 99). The same commit and seed stepped on Node 22
  (the container and the CI runners) reproduce exactly; the same run on Node 24
  diverges, because the band is chaotic and the two engines' `Math` differ in the
  last bits. The reference for every measure in this README is Node 22 (the
  container); a number produced on a Node 24 dev machine is not comparable. The
  engine itself has no wall clock and no `Math.random`, so replay on the runtime
  it ships on is still deterministic — this is a property of the harness on the
  wrong runtime, written down rather than hidden.
- **The web bundle is not bit-reproducible across machines** (declared
  2026-11-28, session 97). The same commit built on the Pi and on the x86 host
  gives two different asset names for the same code — 1 148 542 B vs 1 148 704 B,
  `index-BgkB0YrT.js` vs `index-EH1Vf4gJ.js` — and a diff of the two bundles
  shows **only the minifier's own identifier names** (`oA` here, `dA` there),
  while the CSS hash is identical and the behaviour is the same. Rollup's symbol
  allocation is not stable across machines. What that costs: a deploy cannot be
  verified by hash, only by the world it serves (`/api/health`, `/api/status`,
  digest) and by the suite in front of it. Fixing it means pinning the minifier's
  name allocation or shipping unminified modules — neither is worth the size
  today, and it is written down rather than hidden.
- **A carried order cannot be refused** (declared 2026-11-28, session 97). The
  channel that lets a decision reach a body which was not in the group is
  physical and wordless: a body that sees others heading somewhere for the same
  reason falls in with them. Nothing lets that body say no, and nothing lets the
  carrier be told no — a refusal needs a dialogue (`TALK`) or a norm, and neither
  exists yet. `CARRY_HOPS` 2 and `CARRY_REACH_TILES` 4 are the declared bounds of
  the channel, not of the world.
- **The loss window of the hybrid host is the snapshot interval** (declared
  2026-11-27, session 95, by decision of the owner). The world lives in RAM and
  the durable copy is taken every `BACKUP_SNAPSHOT_SECONDS` (900 s), so a power
  cut, a kernel panic or a `docker kill` costs at most fifteen real minutes —
  a couple of simulated hours — and never the civilisation. Shorter is a smaller
  window and a heavier uplink (96 snapshots a day are already ~790 MB); the
  parameter is the trade, not a law. What is **not** covered: a corrupt snapshot
  written *and* a fallback that is a day old at the same time (the SSD copy is
  refreshed at most once every 24 h, because the whole point of the move was to
  stop writing to the card) — a deliberate write-wear guard, declared, and the
  next unit in this area if the owner wants a tighter one.
- **The cloud keeps three generations, and its housekeeping does not go to the
  bin** (declared 2026-12-02, session 103, by instruction of the owner — *"keep
  only max 3 backups"*). `world.db.gz` is the alias a cold boot reads first, and
  Drive has no unique names, so it is **deleted and copied again on every
  snapshot**; Drive's delete only moves an object to the trash, and the trash
  still counts against the account. By 2026-12-02 the trash held **912 objects,
  5.679 GB of a 15 GB Drive**, almost all of them whole databases rewritten every
  fifteen minutes; the account answered `403 storageQuotaExceeded`, the uploads
  stopped (`uploaded: 0`) and the world was running on the SSD fallback alone.
  Both ends are fixed. In code, `Backup.del` asks rclone
  `--drive-use-trash=false` (only for a `gdrive:`/`drive:` remote — the flag does
  not exist for S3, B2 or a disk, where a delete is already final), and
  `BACKUP_KEEP_HISTORY` now defaults to **3** and is **clamped to
  `WORLD.SNAPSHOT_HISTORY_MAX` (3)**: an environment that says 24 is refused, not
  obeyed, because the failure it produced was discovered weeks later as a full
  Drive. In the cloud, the same day and by hand: `history/` from **10 pairs to the
  3 newest**, 4 memory snapshots whose world was gone deleted, and the **914
  trashed objects emptied for good** — Drive `Used 5.751 GiB → 301.8 MiB`,
  `Trashed 5.290 GiB → 0 B`, uploads resumed and rotating (`lastError: null`,
  `uploaded: 2`, `history: 3`, `Free 9.076 → 14.533 GiB`). Two empty trashed
  folders (`ai-society-game/`, `ai-society-game/history/`) survived the first
  pass because rclone cannot reach a trashed folder by path; Drive removed them
  itself once their last object was gone, which is why the trash reads 0 B.
  What is not covered: that purge was scoped to `ai-society-game/` and was a
  single act, because other folders of the same account share the trash and are
  not ours to destroy; a poisoned `latest` now has two other generations behind
  it instead of twenty-three, and anything longer than that is a deliberate
  export, not a folder that grows by itself.
- ~~**A failing backup is visible, not announced**~~ (declared 2026-11-27 session
  95; **closed 2026-12-07, session 118**). `/api/status` still carries the whole
  `backup` block, and now a crossing is also **said on a channel**: `Backup`
  announces an episode once (`[backup] the durable copy is failing: …`) and its
  recovery once, the server hands those lines to `AdminAlerts`, and the queue
  sends them through the MCP gateway from a clock of its own — never from the
  save clock, never from the tick. What is left is a deployment decision, and it
  is declared rather than assumed: with `MCP_ENABLED=0` (the default) **no alert
  leaves the machine** and the same lines stay in the process log, which is the
  documented "gateway off = identical game". An operator who wants the phone to
  buzz sets `MCP_ENABLED=1`, `MCP_GATEWAY_URL` and `MCP_ALLOWLIST=send_message`.
  If the gateway itself is down, the alert is dropped, not retried (it may have
  been delivered already) and the status says `failed: n`.
- ~~**A cold boot could not fit in the container**~~ (found and closed 2026-12-07,
  session 118). The deployed unit failed at 05:39 CET and the world was down for
  **six hours**: `ai-society-game-game-server-1` restarted **1 419** times,
  `/api/health` answered nginx's `502`, and nothing said so (the alert channel of
  the bullet above did not exist yet, which is how the two halves of this session
  met). The cause is a peak of memory, not a corrupt copy: `unpack()` did
  `gunzipSync(readFileSync(gz))`, so a cold boot held the 47 MB archive, its
  **432 MB** of contents and the database SQLite then opened, all at once, inside
  `SERVER_MEM_LIMIT` (`1280m`) — and on this host `/data` is a tmpfs, whose pages
  are charged to the same cgroup. The process was killed mid-unpack, the restart
  began the same unpack, and it looped. Verdict: **rewritten**. `gunzipFile()`
  streams (`createReadStream | createGunzip | createWriteStream`), a 16 KB
  working set whatever the world weighs, and `apps/server/test/restore-memory.test.ts`
  measures `VmHWM` in a child process that unpacks a **384 MB** world and asserts
  the mark rose by less than **64 MB** (measured on the workstation: the buffered
  unpack of the same 384 MB world took the process from 42.6 MB to **828.6 MB**).
  Proven on the host, not only in CI: the stack was stopped, `/data` wiped and the
  unit started again — the world came back from the cloud, and the sampler that
  watched the boot read **43.6 → 1.075 GiB of the 1.25 GiB ceiling**, then settled
  at **726 MiB**. The one term still paid twice was `VACUUM INTO`, which needs a
  full second copy of the database: the first save after a restore froze the world
  into `/data` while the restore was still warm. That image is now written where
  `BACKUP_FALLBACK_DIR` points (the SSD, already mounted for the last-resort
  copy), so only the 47 MB gzip lands in RAM. The boot that measured 1.075 GiB
  was made before that change and is the number it was made for. **The journal's
  shape is now cheaper (2026-12-09, session 134).** The world is **433 MB of which
  382 MB is the decision journal** (`decision_journal`: 15 099 rows, 24.6 kB
  average, 269 kB largest), and `decision_journal.entry` now stores an entry's JSON
  gzipped when that is smaller (`encodeJournalCell`/`decodeJournalCell`,
  `apps/server/src/db.ts`) and reads it back to the byte; the digest fold hashes the
  **decoded** text, so the state hash and a replay are unchanged (proved by
  `digest.test.ts` and `persistence.test.ts`). It is lossless and **forward-only**:
  it compresses the entries the world **writes from now on** (measured: a 3.4 kB
  prose entry → 378 B, **9.1×**; a short number-dense entry 2.3×) and does **not**
  rewrite the 15 099 existing plaintext rows, so the deployed 382 MB does not shrink
  on this deploy — the *growth* does. The next unit in this area was the history
  itself: a budgeted re-encode of the plaintext rows at save (never a boot spike)
  plus the backup's `VACUUM INTO`, which is what makes the freed pages real — **that
  unit was built in session 136, below** (378.9 MB → 7.8 MB, −97.9 %). The
  ceiling is bought down this way, never with more container memory and never with a
  cap.
- **The journal compression is now live (2026-12-09, session 135).** With CI
  billing-refused and the fallback build host unreachable, the owner authorized a
  one-off build on the game host (README §2, exception of this date). The deploy
  carried commit `367fffc` (25 commits past the previous `0da485a`) onto the running
  stack **through the unchanged `deploy.sh`/systemd path**: `running revision
  367fffcef055` on both `game-web` and `game-server` (`arch=amd64`),
  `/api/health` → `{"ok":true,"db":"ok","worlds":1}`, `/api/status` → `200`
  (tick 245 085, 25 725 events, digest `738f17ba049cc6ac`), web index `200`, no
  error lines after the restart. The world continued on the same RAM tmpfs — it was
  not reset. The forward-only boundary above still holds: the 15 099 pre-existing
  plaintext rows were **not** re-encoded by this deploy, so the on-disk world did not
  shrink, only the *growth* from here is 2–9× cheaper.
- **The journal's history is reclaimed by maintenance, and it is not in this deploy**
  (declared 2026-12-09, session 136). `Store.reclaimJournal` rewrites the plaintext
  rows as gzip a window at a time (`WORLD.JOURNAL_RECLAIM_ROWS` 512, cut at
  `WORLD.JOURNAL_RECLAIM_MS` 120 between chunks of 32) from a cursor in `settings`,
  called by the save that already exists and published as
  `/api/status → writes.journalReclaim`. Declared, not hidden: **it is not on the
  running world** — CI is billing-refused, nothing was deployed this session, and the
  numbers (378.9 MB → 7.8 MB, −97.9 %, 421 passes, 124 s of CPU, digest unchanged,
  `integrity_check ok`) come from the deployed journal's **shape** reproduced in a
  container, not from the deployed file. What the next deploy changes: the first saves
  begin rewriting the real 15 099 rows, and each `VACUUM INTO` behind them makes the
  freed pages a smaller upload. What it does not cover: `memory.db` and the dated
  snapshot history (other files with their own cost), and the WAL's own 16 MB ceiling;
  a pass is bounded in rows and time but a single row can be 269 kB, so a save can
  spend its window on it (the worst measured pass was **579 ms**, declared rather than
  smoothed).
- **The durable copy depends on a personal Google Drive and an OAuth client**
  (declared 2026-11-27, session 95). The shared rclone client id is being retired
  during 2026, which is why the deployment carries its own; if that client, its
  token or the account is revoked, the cloud stops and the SSD fallback (above)
  is all that is left. Measured while commissioning: Google answers
  `403 rateLimitExceeded` under bursty use even with a private client, which is
  what the retry ladder exists for — a throttled cloud delays the copy, it does
  not lose the world.
- **The write-budget loop cannot see a tmpfs** (declared 2026-11-27, session 95).
  `nextSaveIntervalMs` follows `/proc/self/io`'s `write_bytes`; a database in RAM
  produces none, so on this host the interval stays at the floor
  (`WORLD.SAVE_SECONDS`, 10 s) instead of stretching with the budget. That is
  CPU spent re-serialising a state that costs no card wear — measurable, bounded,
  and the reason the 10 s cadence was kept rather than fought in this session.
- **The host reboot path was exercised on 2026-11-27 at 16:24 UTC** (session 95,
  by decision of the owner), and what it cost is the snapshot window and nothing
  else: `reboot` at 16:24:5x, ssh answering again **32 s** later, the tmpfs empty,
  the container `[backup] restored world.db.gz (latest)` and `/data/world.db` at
  65 646 592 bytes; the world resumed at tick **72 430.95** from a snapshot frozen
  at **72 421** and kept ticking, the chronicle at 3 823 events and the journal at
  5 031 entries, i.e. the state of the last snapshot plus the couple of minutes
  since the boot; the first post-boot snapshot had already uploaded on its own
  (`uploaded: 1`, 7 943 708 B, `history` 10); all 25 containers of the host were
  back and `https://game.example.com/api/health` answered **200**. What
  remains true is the bound, not an unknown: a reboot costs at most
  `BACKUP_SNAPSHOT_SECONDS` of world (this one cost ~16 ticks because it was taken
  right after a snapshot), and the host's other stacks (Jellyfin, Nextcloud, swag,
  the wedding site) stop for the duration of the boot.
- **The compose file no longer shares a Docker network with LiteLLM, and the
  gateway stays on `192.0.2.11`** (declared 2026-11-27, session 95; kept there by
  the owner's decision the same day). The `litellm_default` and `ai-mcp` external
  networks were removed because the new host has neither; the gateway is reached
  through its **published** port (`LITELLM_BASE_URL`,
  `http://192.0.2.11:4000/v1`). There is no container alias to fall back on, so
  that variable is the only thing that would follow the gateway if it ever moved;
  no move is planned. A gateway outage costs the will layer its answers — the
  reflexes keep the world running and the chronicle growing.

- **What is left of the write cost: the bodies, in one row** (declared 2026-11-27,
  session 93, after the journal split). A save now rewrites the hot state, which at
  tick 69 504 is **4.3 MB of the 46.6 MB** it used to be — and the hot state is
  still one row of JSON, stringified whole (**~90 ms** on the Pi for 4.3 MB) and
  written every `WORLD.SAVE_SECONDS` (10 s) or as rarely as
  `WRITE_BUDGET_MB_PER_DAY` allows. That is a bounded cost, not a growing one: the
  journal no longer enters it, the chronicle was never in it, and the budget now
  stops the writes from following the world upwards without limit. The remaining
  debt is the **shape** of the hot state: 18 bodies of memory and relations in one
  blob is fine, ten thousand will not be, and the fix is per-body rows with a dirty
  set (S7 cohorts, `bodies` table), not a smaller world. Counted but not yet due;
  numbers in CHANGELOG.md (session 93) and in `project_vision.md`.
- **A camp moves only when the band outgrows its ground (declared 2026-11-22,
  session 89; measured over three years 2026-12-06, session 114).** The place is
  left for two reasons and none other: a quarter of the holders hungry (12 h of
  patience) or the ground eaten past `SPENT_PICKED` (3 days). Measured on the
  shipped runtime: 18 people on the spawn ground eat it to `picked 0.27–0.35` and
  hold the same place for 200 days with no deaths, so a *normal* early run never
  moves — which is the world being right, not the mechanism being dead (60 people
  on the same ground take 13 grounds in 60 days). **The three-year run is now
  measured** (`npx tsx scripts/measure-demography.ts --days 1095 --seeds 1234
  --sample 90`, step 4 min, gateway off, 1 393 s of CPU): 18 alive at day 0 → 23
  by day 360 (the first cohort of 5 births, all of them between day 270 and 360)
  → 22 at day 1080 after one hypothermia death (a 1.16-year-old child, water
  full, energy 0.36 — cold, not thirst) and 3 pregnant again at day 1080; no
  extinction (a second seed, 42, also ran the three years with none). The camp held the **spawn ground for 391 days at `picked
  0.34–0.37`** — under `SPENT_PICKED`, so the ground was not spent — and then
  **moved to a second ground at ~day 391**, the quarter-hungry rule firing on 23
  mouths of which 8 were children: **the first move caused by the people rather
  than by a test**, and it held that second ground for the remaining 689 days at
  `picked 0.35–0.47`. What is still not measured is a *second* generation: the
  five children are one to two years old at the end of the run, and with
  `WEAN_DAYS` 730 and lactational amenorrhoea the next cohort is paced beyond
  three years — growth is real but slow, and deeper time (S7 cohorts) is what
  reads it.
- **CI boots the images; it does not run a world** (declared 2026-11-20, session
  79; rewritten 2026-12-02, session 101). The publish job proves that the server
  bundle starts and that nginx serves the SPA and proxies `/api/health` to a stub —
  not that the world boots, restores and ticks. That proof is the deploy's:
  `/api/health`, `/api/status`, and the revision label of the running container. A
  green run means "this commit can be deployed", never "this commit is deployed";
  on a private repository with two-vCPU runners it spends roughly twelve
  job-minutes per push.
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
- ~~**A laid earth is right on the surface and wrong on its face** (declared
  2026-11-20, session 79; **closed 2026-11-20, session 80**).~~ A ground shift
  carries the substance it moved, the surface of a dug terrace is painted from it
  and so are its **vertical faces**: the wall of a sand pit dug in a meadow is
  sand, drawn from the earth the act states, and `wallGroupFor` / `WALL_GROUPS` /
  `drawWall` are gone (one group per material, `Art.brim`). Still open from the
  same unit: whether the bearing is enough of a material model once a body can
  *build* with it (a load, a slope, a footing), to be decided when something in
  the world measures it.
- **The shelf under the water is the sea's, and it is a function of depth, not a
  sediment field (declared 2026-11-21, session 82).** The sea's floor now rises
  toward its coasts (`SEA_BED_LIFT_M` / `SEA_BED_RUN_M`), which is what makes the
  shallows a body can wade and the tint a gradient instead of a knife edge. Two
  boundaries are deliberate and measured, not oversights: **a lake has no shelf**
  (its surface is the fill of its own basin, computed from the ground, so a shelf
  in the field would be circular — a lake keeps its measured rim, 5.5 % of shores
  stepping more than a metre) and **a poured pool has none** (a hand's water is
  minutes old). And because the lift is a function of depth, no coast *gains* a
  shelf over centuries or loses one to a flood: that would be a sediment field,
  moved by rivers and storms, and it is the unit after this one.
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
  when the fire does. **Fluidity is measured only on the x86 desktop with the discrete GPU**: the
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
  orphan row in the deployed store — removed in this session, declared in MEASURE.md.
  The local watch that used to guard `data/` across a run is gone with the local
  suite: CI asserts the equivalent after every shard (the run leaves the checkout
  untouched), and the rule it enforced still holds — no suite needs `DATA_DIR` or
  `MEMORY_FILE` set any more.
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

- ~~**The band is pinned, and both ways out are measured and blocked**~~
  **Closed 2026-11-22 (session 89)**, on the conditions session 51 set. The home
  is now the *group's* (`Camp`, `packages/world/src/camp.ts`): every body holds
  `campId`, the leash is the place's ground, and a move rehomes everybody at
  once, so the band that travels is the band that stays together — measured at 60
  bodies: 13 grounds in 60 days, 24.2 tiles of drift, all 55 living holders on
  the current ground, and `transmit.test.ts` still green because the band is never
  dispersed. The second blocker (a path cheaper than ≈ 1.2 ms a tile) was closed
  by session 53. The record below is how the defect was found and is kept as it
  was written.
  *(declared 2026-11-16, session 51).* A home range is the place a body was born into and
  returns to for life; with a ground that gives only what stands on it the band
  eats its range and cannot leave it (`6.6–11.0` tiles from where it started at
  thirty and at sixty days, `homeDriftTiles` 0.0). Letting a meal carry a body's
  home did make the band travel — **2.5–13×** the ground, 20–30 % less walking —
  and was **taken back** in the same session for two measured reasons: it
  dispersed the band, so `transmit.test.ts` stopped copying a record from one
  body to another (S3 depends on people standing near each other), and a
  travelling band pays for every chunk it visits. Both blockers are named with
  their numbers in CHANGELOG.md; the next unit is a home that belongs to the *group* and a
  terrain path cheaper than the ≈ 1.2 ms a generated tile costs today.
- ~~**A generated tile costs ≈ 1.2 ms, and the map's streamer pays it too**~~
  **Closed 2026-11-16 (session 53).** A tile is now evaluated once instead of
  five times and its climate masks come out of the same call: 0.0028 → 0.0013 ms
  in flooded ground and 0.0292 → 0.0255 ms in fresh ground on the x86 host, the
  world bit-identical (CHANGELOG.md, `scripts/measure-terrain.ts`). The figure below is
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
- ~~**The training batch is a queue, not a curriculum** (declared 2026-11-16,
  session 49).~~ **Closed in session 91**: the chain is asked what to learn from
  (`maybeCurate`, outside the tick, zod-validated, journalled, read once) and,
  with the chain off or refusing, the batch is the world's own outcome-derived
  label (`labelBatch`: advantage × novelty × how often read × recency). What is
  still open is the *quality* of the question, not its existence: the observation
  offers the newest 96 lives with their situations, and whether a model's reading
  of *why* an outcome happened is better than the measured label is measurable
  with `scripts/measure-policy.ts` plus a live chain, and not yet measured.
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
  `skyLight(sky)` and `sky.shadow` everywhere. See CHANGELOG.md (session 47).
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
  nothing is cut. The before/after is the table in CHANGELOG.md (session 48): the old code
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
  paint (declared 2026-11-15, session 42; shape rewritten 2026-11-22, session
  88).** Because the radius grows every simulated minute, painting the burn into
  the ground tiles would invalidate a chunk's cache every minute; the layer is
  instead a **carpet of ash sprite decals** (`scar.ts`) at each tile's level,
  repainted when the scar's signature moves and, throttled to `BURN_REPAINT_MS`,
  when the camera leaves the ground it covered. It is drawn above the ground and
  below the shadows, so a fire does not tint a body or a tree — only the ground
  it took. The ground *tile* is charred through its tint (`groundChar`), which is
  the one part of the burn that is per tile; its edge is faded across
  `SCAR.rimFrom…1` with a per-tile jitter so the tile grid does not appear where
  the scar ends. **The s86 debt — "the burn scar is drawn as hard-edged dark
  quads at 2×" — is closed by that rewrite**; the quarrels that remain are
  colour, not geometry, and the frames are in `docs/verification/s88-*`.
- **The scar's edge is two to three tiles wide by construction (declared
  2026-11-22, session 88).** The colour of the ground is one tint per tile, so a
  burn that changed every tile it touched to the same depth would draw its own
  edge as a staircase; the rim is therefore a gradient over `SCAR.rimFrom…1` of
  the front's own coordinate, jittered by the tile's dice. The consequence a
  player can see: the outermost two or three tiles of a scar are half-charred
  ground rather than a crisp line, which is also what a real fire leaves. The ash
  decals are not subject to it — they are sub-tile and end in grains at
  `grainFrom` — so the *picture* of the scar is still sharper than the tile grid
  underneath it.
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
- **No animal exists yet (declared 2026-11-13, session 28; audited again
  2026-12-07, session 120).** The world has climate, hydrology, terrain, flora and
  people; it has no fauna at all — no grazer, no pollinator, no predator, no bird.
  The audit is in `MEASURE.md` and the gap is now the **second unit** of the
  "real world" roadmap in §1 (after the demography measurement): a species with a
  climate and biome envelope, a herd that grazes the flora a body eats, an animal
  that is food and danger and is perceived, drawn at true scale in the 2D
  isometric world. It stays a *declared* debt, not a hidden one: the S0 gate's
  *minimal flora/fauna* clause is only half met, and `project_vision.md` records
  the verdict.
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
  x86 host online) owes one run on seeds 1234 and 42 and the numbers in MEASURE.md.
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
  (see CHANGELOG.md, session 5). Ground detail, per-object shadows and water animation are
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
- Art debt as listed in MEASURE.md. In particular **waterfalls** are drawn but not yet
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
- ~~**The meadow still reads as a hedge maze at 1× and 0.75×.**~~ **Closed
  2026-12-02, session 104 — four places read a terrace's step as a hill's slope,
  and a fifth drew a quantised field as a tone.** The ground's light was cast with
  each tile's own gradient (non-zero only on the row where a terrace lands) and
  hardened by `clamp(…, 0.74, 1)`, whose edge is a contour line drawn in
  brightness; its vector carried the shadow's half-turn, so every hill was lit from
  the side opposite its shadow; the base tone under the sun read `Tile.slope` with
  the same clamp; and the bake shifted the whole palette by a *ten-step* variant
  tone and switched 14 % straw on at a variant boundary. The light, the base
  shading and the dryness now read `Tile.reliefX/Y` (the gradient low-passed over a
  3×3 block, computed in the chunk halo so two chunks agree on the tiles they
  share), the responses are soft `tanh` and the dry warmth is a continuous
  multiplier (`Tile.dry`): `apps/web/src/render/hillshade.ts` with
  `HILLSHADE_RANGE` 0.09 / `SOFTNESS` 1.4 / `MOON_SHARE` 0.35 and
  `GROUND_SLOPE_SHADE` 0.1 / `GROUND_SLOPE_SOFTNESS` 8.33. Measured at the spawn,
  same seed, camera and clock (`docs/verification/s104-meadow-before-1600.png` →
  `s104-meadow-after-1600.png`, flat 8 × 8 blocks of ground): the step between
  neighbours **p90 4.05 → 2.30 luma**, **p99 12.81 → 7.97**, tone spread 52.9 →
  34.1. `LEVEL_STEPS` was refused (it rewrites the elevation field of every saved
  world for a drawing bug) and the 2×1 dither was not needed.
- ~~**The per-tile ground canvas is still visible on a dry prairie.**~~ **Closed
  2026-12-03, session 105 — it is not a texture defect; it is the sum of the three
  fields that shade the ground.** Session 104's two controls each removed *one*
  of the remaining sources, so each left the stripes and the verdict
  over-attributed them to the bake (`drawGround`, `textures.ts`). Re-run as a
  full decomposition (one-line edits, recorded in MEASURE.md): the bake flattened
  to its base colour leaves the stripes (tint and light untouched); forcing every
  tile's tint to one value leaves them (bake and light untouched);
  `HILLSHADE_RANGE` and `GROUND_SLOPE_SHADE` at 0 leaves them (bake and tint
  untouched); **all three at once makes the prairie one flat colour**, and at 2×
  the same view shows no diamond edge (`s105-ground-2x-1200.png`). The 2.8 luma
  at p90 on the hillside is the ordinary relief light, the slow `Tile.tone` field
  and the bake's own detail — each legitimate and each wanted — so no
  ground-blending rewrite is justified. The variant field does not paint a tone
  either: the ten baked variants of a biome span only **1.2–3.1 luma** of mean
  brightness. What is real and remains open is the **biome palette step at an
  ecotone** (29 luma between a prairie and a steppe tile at the boundary), which
  needs a blend between biomes and is a unit of its own. The *overview* band
  keeps its own texel shading (`farmap.ts`): at 10–25 % a tile is one texel,
  where a per-tile value is a dither and not a band.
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
- **A biome border is a band, and the band is still three tiles wide** (declared
  2026-12-03, session 107). `Tile.ecotone` mixes the surrounding biome's ground
  into a tile at the share of its 3 × 3 window, so the step the eye sees between
  two tiles falls from 43.4 luma to 10.8 at the sharpest border the seed
  generates — a gradient instead of a ruled line, and the labels untouched. What
  it cannot do is fade *within* a tile: the weights are per tile
  (1/2, 1/4, 1/8), so at the follow zoom the transition reads as three rows of
  tile-shaped diamonds. The honest fix is a feathered ground atlas — the
  neighbour's ground baked with an alpha ramp toward the neighbour side, four
  directions, one per weight bucket — which is a change to the bake and to the
  atlas budget (biomes × variants × 4) and so a unit of its own. The steps are a
  softer order of the line they replaced, not a new defect; they are listed here
  so no future session can call the ecotone finished without saying this.
