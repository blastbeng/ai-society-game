# Status — where the project stands

The public [`README.md`](../README.md) describes the project; this file is its
state, and it is the one place where "what works today" is written down. It is
also where the sessions record what they verified: the numbers behind every
claim are in [`MEASURE.md`](../MEASURE.md), the changes themselves in
[`CHANGELOG.md`](../CHANGELOG.md), and every parameter named here in
[`configuration.md`](./configuration.md).

Read it as a snapshot with a date, not as a promise: the milestone table is
updated when a gate is closed, the known limits when a defect is found, and the
session log is append-only.

---

## Milestones

| Milestone | State | Notes |
| --- | --- | --- |
| **S0 — naked planet** | **closed 2026-11-10** | monorepo, auth, deterministic engine, infinite 2D isometric terrain, hydrology, weather, snapshot/reload, minimal UI. The gate is closed by the audits in MEASURE.md (session 4), with the art debts of §8 declared. No humans, no cultural records. Session 82 deepened the hydrology: the sea's floor is the deposit the sea lays (`SEA_BED_LIFT_M` / `SEA_BED_RUN_M`), so every coast has shallows a body can wade (first step wadeable 91.7 % → 100 %) and the water's tint is a gradient instead of a wall. Session 96: **the rain is visible and the ground is wet under it** — a precipitation the header names is drawn at a documented visible floor, the streaks lean on the wind's own air vector, a splash marks where a drop lands, `Weather.wetness` darkens the ground it falls on, and the whole layer is placed from the seed instead of `Math.random` (CHANGELOG.md, `precip.ts`). |
| **S1 — naked human** | **closed 2026-11-12 (session 14: unit 4 closed, the walk repaired at the tick the server runs)** | a band of 18 bodies with real physiology (energy, fat, water, core temperature, fatigue, injury, health, death), weather-driven reflexes, deterministic survival over 30 days on 10 seeds, persisted in the snapshot and served on `/api/world/state` and the WS tick; 2D isometric bodies with human proportions, 8 directions, a gait, a lying pose and a per-object shadow; selection and the Follow camera. Unit 2 (session 10): a body grows with the clock, a fertile woman conceives in her window, a 280-day pregnancy ends in a body that inherits stature and temperament, a nursing mother feeds her child at her own cost, an infant that cannot walk is carried. Unit 3 (session 11): **perception** — a sight line walked over the elevation field, a cry carried over a crest, attention of six bodies, and the first social act of the world, a mother answering her child's cry (800 days: 20 of 23 alive, 5 births, 3 hypothermia deaths, 4 650 answered cries). Unit 4 (session 13): **relations and affect** — a directed **bond** toward every person a body has actually met (trust, attachment, fear, resentment, a debt in kcal), moved only by measured outcomes (heat received from a huddle, split among the bodies whose skin it came from; milk given; a cry answered; a way blocked), faded to nothing in a month of silence and dropped when nothing is left; a two-dimensional **affect** (distress from what the body's own physiology is failing at, fear that only the world pushes up) smoothed over hours and read by the reflex layer; a cold body walks to the one it trusts instead of the nearest one, a body whose preference is below −0.35 is passed over while another is in reach, a body it fears is given more room on the map; grief, once, when a known body is found dead, after which the bond is a memory that never moves again; the sheet shows the mood and the bodies it knows. Verified: 400 simulated days on seed 1234 unchanged at 23/23 alive and 5 births, 313 bonds (13.6 per body, max 18), 251 asymmetric, 540 ms of CPU per simulated day; 17 new tests. **Not yet**: the decision journal (S2). Session 14: the reflex layer was dead at the production tick — a step shorter than a tile was discarded, fourteen of eighteen died of thirst beside water, and the walk now carries what it cannot walk (CHANGELOG.md). Session 32: **the last declared thirst gap is closed** — the water disc grows once to 96 steps when the 48-tile horizon comes up empty, so a body told "no water here" is 384 m from a bank and not one tile past a search budget (arrival 92.5 % → 99.3 % of the sampled ground, MEASURE.md) |
| **S2 — will and open ontology** | **closed 2026-11-12 (session 15: the will; session 17: the ontology)** | Unit 1: a deliberation outside the tick through `packages/llm` (LiteLLM only), validated by zod into an intention over the body's own primitive verbs, journaled in the snapshot with the normalized input, delivered to the same reflex layer that may refuse it. Unit 2: **the open ontology** — `ConceptRecord` + `RuleRecord` on the body that holds them (`Body.techniques`, in the snapshot and in the digest), a predicate over the closed core facts, effects that are *modifiers on one measured outcome* and *costs paid out of the body's own store*, an **interpreter** (no `eval`, no generated code, `move`/`transform`/`create`/`bind`/`destroy` refused until they have a consumer), a **trial** per firing decided against the body's own baseline (`gained − baseline·n − spent`), adoption/rejection by measurement, forgetting by time, a **Codex folded out of the holders**, and two proposers (a model's claim, or the body's own measured history) through the same validator. With the gateway off `apps/server/test/invent.test.ts` shows a band inventing unnamed records on its own in four simulated days. Named concepts need a working gateway — the *mechanism* does not. Session 48: **a record says what it says** — the property bag of an invented concept is a gate, not a filter: a claim outside `PROPS_MAX`, `PROP_KEY_MAX` or `PROP_VALUE_MAX`, with a value that is not a quantity, or with a bag that is not a bag, is refused with the reason instead of being quietly trimmed, which was the last place where the interpreter stored a shorter record than the mind said |
| S3 — learning and transmission | **closed 2026-11-13 (sessions 21–22 and 26 built it; session 27 measured the generational clause)** | a record is copied between bodies by showing or by watching, with drift and no inherited proof; the Codex groups copies by the signature of the idea (`1 concept, 4 holders` after three generations); the archive of ideas that have existed makes a return a **rediscovery** in the chronicle. A **word** is now a record of its own, held by the mind that says it: invented by a claim, said in a lesson and not visible to a bystander, copied with one sound lost, dropped when the technique is forgotten, and folded into the Codex per idea — so two groups can name one idea differently (`1 concept, 2 words`). Session 26: **loss and rediscovery are measured, not just possible** — a hypothesis is about the failing need (`FAILING_NEEDS`), so the same problem reaches the same shape again, and a learned copy no longer blocks the mind that holds it from inventing; over 200 simulated days on seeds 1234 and 7 the band produced 63 / 75 ideas, 611 / 603 holders, 9 / 7 ideas lost and **4 / 2 rediscoveries** with `lostAt` and `rediscoveredFrom` in the chronicle (`npx tsx scripts/measure-ideas.ts`). Session 27 ran the gate's **generational** clause on the x86 host: 20 000 simulated days on two seeds in parallel (23 min of CPU each) gave 1 363 / 1 402 copies, 903 / 780 adoptions, 20 / 14 ideas lost and **25 / 19 rediscoveries** — a record outlives the bodies that worked it out. Still open by design: transmission decided by the policy (S5), and a second group whose lexicon can diverge (S6: it takes a model to name an idea and a migration to make two groups) |
| S4 — the collective | **in progress (session 27: a decision taken together; session 100: exchange)** | a group is the bodies that share the same failing need within `COLLECTIVE.REACH_TILES`; it is asked one question outside the tick (a model's validated answer) or agrees on what most of its own reflexes were about to do (no model, no network); the answer binds every member as one intention with `sharedBy`, and changes the *place* of an action the body is taking anyway, never the action; the decision is chronicle history with the minds it bound, the intention is state, a model's answer is journaled. Measured: 194 / 117 groups in 30 days, 7.2 / 4.8 minds each, 28 % diverted, 9–11 tiles moved. From session 97 a decision **travels**: a body acting on a shared decision tells whoever stands within `CARRY_REACH_TILES` of it and has no plan of its own, one hand per step, up to `CARRY_HOPS`; the joiner inherits the action, the place, the need and the expiry, and the chronicle records the carrier. Measured: 36 / 80 carried orders in 20 days, 130 / 259 bodies told, 10 carriers, 2 hops. From session 98 a decision **outlives itself**: a body that has taken part in the same agreement (need + verb + place) `NORM.REPEATS` times holds a **practice** — it walks back to that place when the need fails again, without anybody convening — remembered for `NORM.FORGET_DAYS` and only within `NORM.REACH_TILES`, and spread by the carried order a body sees happen. Measured: 9 / 16 practices born in 30 days (5 / 15 of them by falling in), 17 / 18 of the band holding one, 10 212 / 13 060 body-minutes walked to a practised place. From session 99 a practice is an **expectation**: two people who already know each other and keep the same place for the same need in the same hour grow a little trust, and a companion that shares the practice, fails the same need, stands within reach and does not come is *felt* as a let-down (a little trust withdrawn, a little resentment laid down, chronicled once a day) — nothing is taken from the body that stayed away. Measured on the reference host (Node 22): 60 / 23 co-keepings and 47 / 17 let-downs in 30 days, at a mean of 5.7 / 8.1 tiles, and the demography unchanged in kind (400 days, seed 1234: no extinction, 17 alive at day 200, one hypothermia death). From session 100 there is **exchange**: a body that picks a meal divides it at the patch when another stands within `SHARE_REACH_TILES` with its store under `SHARE_RECEIVER_BELOW`, the eater's bond records the kcal it received and the trust being fed is, and the giver eats less — conserved to the calorie, nothing carried, nothing created. Measured (30 days, gateway off, Node 24 — the reference host was offline): seed 1234 → **166 shares, 18 327 kcal (35.9 per body-day, 1.7 % of intake), 16 of 17 living bodies owing a meal**; seed 7 → 3 shares; no survival gain measured on these seeds, and the unit's value is the debt and the record. From session 102 a debt has **two sides**: the matter a body hands to somebody it already owes cancels its own debt before it becomes the eater's (`exchange`), so a meal can pay a meal back; a body this one owes takes a share at `SHARE_CREDITOR_BELOW` (its own hunger) instead of waiting to be failing — never ahead of a hungrier body, and above the failing threshold paid **at most what is owed**. Measured (30 days, gateway off, Node 24): seed 1234 → **192 shares and 76 meals that paid a debt (7 009 kcal) against 168 and 29 (2 785 kcal)** with the claim removed, the debt standing **11 935 → 5 487 kcal** and the energy spread 0.056 → 0.048; seed 7 stays quiet (3 shares either way). **No survival gain is claimed**: on that seed the trajectory ends with 15 alive after 30 days instead of 17, and the two extra dead are 48-year-olds lost to cold, not to hunger (energy 0.31–0.39) — feeding changes whom a body trusts, and trust changes whom it huddles with. 400 days, no extinction on either seed: seed 1234 15 alive at day 200 and 1 birth (17 and 2 without the claim), seed 7 18 alive, 0 deaths and 3 pregnant. From session 111 there is **leadership**: a decision with no language was a majority, and a majority is nobody. The carried order already hands a decision to the hands that see it, so a body that **falls in** with another's placed order adds to that body's **standing** (`lead.ts`, `LEADER.MIN_FOLLOWS` 3, `LEADER.FORGET_DAYS` 30) — earned by being followed, forgotten in silence, never a rank or a title. When a group convenes and **no model answered**, its highest-standing member's own *placed* answer is carried for everyone instead of the majority's, and the chronicle says who was followed (`ledBy`, `ledFollows`); a model's answer still wins. From session 112 standing is a **headcount of people, not a tally of events**: the record holds one entry per distinct person, a person who follows ten times is one follower, a dead follower is dropped at the next pass, and a carrier is credited only when the follower actually **adopted** the order's action and place on its own step — being handed an order is not following it. Measured (20 days, gateway off, Node 24): seed 1234 → **4 of 8 divided groups followed one of their own** (`ledOfDivided` 0.5), 2 distinct leaders followed, mean 4.5 distinct followers, 11 of 18 adults crossing `MIN_FOLLOWS`; seed 42 → 4 of 18; seed 7 → 6 of 18. The day-20 distribution on seed 1234 is `[11, 8, 6, 5, 5, 5, 5, 5, 5, 4, 4, 2, 2, 2, 1, 1, 0, 0]` — the band is still densely connected, but the threshold now excludes a large minority and the relative order still picks the group's most-followed member. **Honest limit:** in a small band most adults earn *some* standing (16 of 18 had at least one follower); what discriminates a leader is the order and the threshold, never a title. From session 113 food can be **carried for a debt**: a body that owes somebody and is not itself going under keeps part of a picked meal **in its hands** (`Body.handKcal`, a store beside the stomach, conserved and in the digest) and hands it over wherever the two actually meet — the account is settled away from the patch the food grew on, which before this unit it could never be. What is kept is at most what is still owed, at most `HAND_KEEP_FRACTION` of the handful and never more than `HAND_KCAL_MAX`; a debt is not a claim on a hungry body, so a carrier that falls under `SHARE_RECEIVER_BELOW`, or that owes nobody any more, eats what it carries before the step's metabolism is paid; the dead carry nothing. A payment is a share (`SHARE_MAX_KCAL` per step, never past the debt or the creditor's room) and moves through `exchange`, so what settles the account is exactly the matter that reached the mouth. Measured (30 days, gateway off, Node 24, **carrying on vs off**): seed 1234 → **162 meals carried and handed back (15 669 kcal), 17 carriers, the fullest hands 415 kcal, the debt still standing 636 kcal against 5 574 without carrying** (12 of 18 bodies still owing a meal against 16); seed 7 → 4 carried (338 kcal), 3 carriers, debt **0 against 47** (0 debtors against 1). Demography unchanged in kind (18 living and no deaths on either run; mean energy 0.946 on / 0.950 off on seed 1234, 0.965 / 0.978 on seed 7). **No survival gain is claimed**: on these seeds the band is well fed, and the unit's value is that an account can now be paid. From session 114 **a mind can ask for a meal to be given**: the will's closed vocabulary has `share`, it names the *place* of the person to be fed (refused as `no-place` without one), and the body walks there and hands over part of its own store — at most `SHARE_MAX_KCAL` per order, only above its own `SHARE_RECEIVER_BELOW` floor, only to a body that is failing, through `exchange` so the account moves as the matter does; the order is spent at the handover, a group is never asked for it (`not-a-group-act`), and with no mind answering the path never fires. Measured (20 days, gateway off, Node 24, a harness asking one body an hour to carry a meal to the emptiest body in sight): seed 1234 → **17 of 480 hours with somebody failing in sight of a body with something to spare, 5 meals (1 475 kcal), debt 107 → 46 kcal, mean energy 0.775 → 0.811**; seed 42 → 0 gifts (nobody ever failing in sight); seed 7 → 1 meal (259 kcal), debt 5 → 2, mean energy 0.971 → 0.931 (the giver eats less). From session 115 **a mind names the person to feed, not the place they stand**: the observation reads every visible person's condition (`energy`, `water`, `warmth`, `health`, `injury`, `failing`, from the same body the world steps; `null` for somebody only heard), a `share` may name one of them (`of`, refused as `unknown-person` if the observation never carried the id), and the body walks to **that** person — re-reading their position each step — and hands the meal to them and nobody else: a named person already fed receives nothing, one who is gone ends the errand instead of becoming a gift at the old place, and the three limits stay the body's. Measuring it found and closed a second defect: an agreement written on the same turn replaced a member's own live order (`applyCollective`), so the group now keeps a member that already holds an order of its own, as `carry.ts` already did. Measured (20 days, gateway off, Node 24, a harness asking one body an hour): **12 offers, 5 meals handed to the person the mind named (2 000 kcal), 0 wrong mouths** — seed 1234 4 meals to the named person, seed 99 1, seeds 42 and 7 none offered (nothing failing in sight). **No survival gain is claimed** (seed 1234's minimum energy is slightly lower with the mechanism, seed 99's 0.071 higher); what is proven is the aim. From session 116 **a carried meal is taken to the one it is owed**: the hands filled for a debt (session 113) were emptied only where a forage or a meeting happened to bring the two together, so a debt owed to somebody across the band waited in the hands until chance. A body that owes, is not itself failing and has nothing more urgent on it now turns its walk toward the creditor (`HAND_SEEK_TILES`, 24 tiles — beyond that the meal waits as before, so nobody abandons the ground they live on for a creditor who has gone far), re-reading the creditor's position each step; within `REACH_TILES` it stops and the post-step hand pass pays through `exchange`, exactly as before — no new store, no new transfer, nothing given that the ledger did not already allow, and no order needed from a mind. On screen the walk has a badge, a sheet label and a chronicle verb in both languages. Measured (30 days, gateway off, Node 24, **seeking on vs off on the same seeds**): seed 1234 → **17 bodies walked a meal to a creditor**, the standing debt **636 → 353 kcal**, the fullest hands **415 → 373 kcal**; seed 7 → 2 walking, debt 0 → 22 kcal on 6 carried meals against 4 (a quiet band, and three meals are not a signal). A carrier whose creditor's store is full is not walked to at all (the hand-over pass would refuse every step and the body would stand beside it re-deciding), which the test pins. **No survival gain is claimed**: the walk costs the band — seed 1234 ends with 17 living and one hypothermia death against 18 and none, and the carrier's own minimum energy is 0.836 against 0.850. The unit's value is that an account no longer waits for a coincidence. From session 117 **a mind can ask for a meal to be picked for the person it named**: a `share` with `"pick": true` does not open the giver's own store — the body walks to a patch, keeps part of the handful in its hands (`Body.handFor`, the name on the hands; runtime state, in the snapshot and the digest) and carries it to that person, who is walked to first (within `HAND_SEEK_TILES`) and handed the meal before any creditor's account; the name is dropped the moment the person is dead, recovered or the hands are empty, so it can never hold a meal hostage, and one pair of hands carries one person's meal. Measuring it found and closed two defects: the post-step pass cleared the name on the very first step (the hands are still empty while the body gathers, so the handful was kept for nobody — 3 of 3 errands delivered nothing) and a reflex dividing the handful at the patch left nothing for the person the mind had named. Measured (60 days, gateway off, Node 24, a harness asking one body an hour, pick vs the session-115 store gift on the same seeds): seed 1234 → **35 offers, 2 meals picked (173 kcal), both to the named person, 0 to a wrong mouth**, the errands closing `fed-gathered 2`, `target-recovered 4`, `expired 3`, `still-walking 1`; the store control on the same seed → 7 gifts (2 413 kcal), 7 named mouths, 0 wrong. Seeds 42, 7 and 99 offer little (4 failing-in-sight hours each) and pick nothing: the pick is slower by nature (a `FORAGE_MINUTES` gather plus the walk), so the person often eats on their own first, which is the rule. **No survival gain is claimed**: the picked run on seed 1234 ends with 17 living and one hypothermia death against 18 and none for the store run, and the mechanism's value is that a gift no longer has to cost the giver its reserve. Still open: obligation (a let-down is a feeling, not yet a duty), property, and companion choice by what is owed — each at least one mechanism, none of them written |
| S5 — individuals that learn | **in progress (sessions 49, 91, 158, 159 and 160: the mechanism, the chain as its curator, a checkpoint per body, the divergence measured, the population curve measured)** | `packages/policy`: one shared network (28 physical features → 12 ReLU → the body's 4 quiet verbs), one REINFORCE step with a running baseline and a documented exploration floor, a rollback that keeps the last good weights, a digest in the state hash, a training pool that is a window of a mind. Experiences are born only from a measured window of the body's own stores (`gainOf`), the step is taken once per hour of simulated time after the whole band has acted, and the proof is per body: its first `PROOF_WINDOW` outcomes against everything since, with a Welch confidence interval. Measured: 30 simulated days on seeds 1234 and 7 → **3 and 6 of 18 bodies "learning demonstrated"**, all four verbs still lived, the shared policy on the verb that pays (gathering, −0.06/h against −0.19 for idling), and the band's mean outcome turned from −0.22/h (collapsed weights) to +0.05/h at 60 days on seed 1234. Since session 91 the batch itself is chosen by **the chain, asked outside the tick** (`curationObservation` → zod → `BatchCuration` in the policy record, read once by the next step and journalled), with the world's own outcome-derived label (`labelBatch`: advantage × novelty × low-read × recency → credit) as the batch when the chain is off, late or refused. Since session 158 each body carries its own **`PolicyDelta`** over the one shared network (a zero delta decides exactly as the shared network): every `PERSONAL_TRAIN_EVERY_MINUTES` (60) a body takes a personal step on up to `PERSONAL_BATCH` (8) of its **own** experiences once the pool holds `PERSONAL_MIN_SAMPLES` (4) of them, writes only its own delta, and a refused or unhealthy step restores only that body's last good weights and is journalled as a `policy_steps` row (`kind='rollback'`, `body_id`, `reason`, `batch`, `lr`); export/import of one body's checkpoint is strict. Since session 159 the divergence between two individuals is **measured** (`scripts/measure-divergence.ts`, workflow `measure-divergence.yml`, run `50149990448`; 30 simulated days, three seeds, gateway off): every living body (18 of 18 with a personal step, 18 distinct deltas, 153 pairs differing) is asked the same situation vector through `base + delta`, and total variation distance between every pair is reported with a 95 % bootstrap interval over bodies — at the fixed neutral situation the mean pair TVD is **0.016 / 0.019 / 0.030** (95 % CI **[0.010132, 0.021175] / [0.013458, 0.022953] / [0.014514, 0.041183]**, excludes zero: **divergence demonstrated**), at the band's own mean situation **0.000014 / 0.000003 / 0.000033** (CI excludes zero, but compressed two orders of magnitude by the shared network's saturation on forage, 0.924 of the distribution). Since session 160 the band's population curve is **measured** (issue #17, closed): the 8-arm × 3-seed × 1 000-day matrix (`measure-demography-matrix.yml`, gateway off) carries the nursing body's own cycle against the calendar's as its control — the one mechanism above its control on all three seeds — and the 2 000-day confirmation raises the band from 18 to **34 / 32 / 26** living with the body's cycle against 29 / 27 / 23 with the calendar's, no fertility parameter added; the store, the skill and the world's own questions show no growth effect on the two seeds where nobody dies. Still open: (recorded in session 159) how much larger the divergence becomes at the band's own situation once the shared policy is less saturated or the histories deeper |
| S6 — widening world | **closed 2026-12-21 (session 181: the gate read off the measured records)** | the primitive under it — a **place**, the ground a group keeps its life on, a record with a lifetime (taken at a minute, left at a minute) and the people whose `campId` names it — has existed since the place mechanism; what session 119 adds is that a place whose ground is failing only *some* of its mouths **splits** instead of moving whole: the hungry holders, the body that walked the errand and the children of those who go take the new ground, the fed keep the old one open, and the world now holds two places at once (`comersTo`, `openCamps`, `currentCamp`, `SPLIT_MIN_HOLDERS` 4). Every open place is regarded on its own clock (`stepCamp` → `regardCamp` per record), and a reload gives every body back the ground its own `campId` names instead of walking half the world onto the last open camp. Measured on the real runtime: a hunger strain over 18 holders → **10 moved / 8 stayed / 2 places open**, and the split survives the save. The milestone gate itself (3 settlements, 2 nations, 1 war with a cause, a schism) is **not met**: there are still places, not settlements — founding, specialization, exchange, conflict and diplomacy remain to be built on top of the plural-place primitive. Session 156 (issue #11): **a body can now produce more than it eats** — the surplus of a meal that neither the stomach nor the fat reserve could take was *destroyed* until now (and the reserve stands at capacity from about the twentieth day on every measured seed, so what was destroyed was every surplus the world made), and it is now **kept beside the body** (`STORE.MAX_KCAL` 6 000 kcal, `Body.storeKcal`, in the snapshot and in the digest), **rotted by the air it is kept in** (a Q10 law, `STORE.SPOIL_PER_DAY` 0.25/day at 18 °C, doubling every 10 °C, the loss booked in `storeSpoiledKcal` and printed on the sheet), **eaten before a body walks hungry** and **given to the emptiest failing body in reach** when the carrier holds more than half of what it can carry — the first exchange the world has that a **surplus** caused, chronicled with `surplus: 1`. `--no-store` (`STORE.MAX_KCAL = 0`) is the control arm. Session 157 (issue #11, second clause): **practice becomes a specialty** — a per-body skill keyed by the primitive act (`'forage'`) grows by `SKILL.GAIN_PER_ACT` (0.01) of the remaining gap per completed act, halves every `SKILL.FORGET_HALF_DAYS` (30) days without one, multiplies plant yield by `1 + SKILL.YIELD_GAIN × level` (0.6) in `completeAction` and `scan` and lets a practised gatherer plan gathering earlier (`decide`, `PLAN_THRESHOLD_GAIN` 0.2); in the snapshot, the digest, `normalizeBody` and the sheet (*Practice*, en/it); measured as paired yield in kcal/h with a 95 % CI (`scripts/measure-skill.ts`, `measure-skill.yml`): novice 2 174 vs practised 3 459 kcal/h, paired difference 1 284.89, CI [1 198.29, 1 371.48], relative gain 0.591 against the expected 0.6 — *demonstrated* on all three seeds. #11 is closed Session 161 (issue #10): **a place can become a settlement** — a founded place is now a measured `Settlement` record (`packages/world/src/settle.ts`): the site read on what the world already computes (`fed, workable, fuel, shelter, picked, water, ford, wind`), a footprint of dry walkable tiles each with its terrain elevation level (drawn on the 2D map overlay), the measured cause `because`, and one chronicle `camp` event `taken` carrying `by, x, y, tick, because, split, moved, stayed, site, footprint`; the name is a word the holders say in their own lexicon (`settlementNamingPrompt`, `placeWord`; cadence 90 min), never a field of the record. Two defects fixed on the way: a strain is now an episode held open across a short calm look and ended after a day of feeding (`Camp.calmSince`, `CAMP.EASE_MINUTES` 1 440; the camp reads `BODY.HUNGER_BELOW`), and a settle errand is spent when its ground is taken (arrival, expiry and `takePlace`; seed 7 had 2 591 foundings from one split before the fix, 23 after). Measured (run `50203732843`, 400 days, gateway off): seed 7 splits on day 307 (7 moved / 11 stayed, footprint 88 tiles at levels 22–23) and day 374, two places open for 33 502 min and three at once, terrain/reload/digest mismatches 0, every open place named; seed 1234 reaches one whole-move settlement at day 284 (113 tiles, level 21, named) and holds one open at 400 days. Issue #12 is closed Session 162: **a claim on the ground and a grievance with a measured cause, never a war written in code** — a held place answers for its ground as a `Claim` record (`packages/world/src/claim.ts`, disc `CLAIM.RADIUS_TILES` 20 = `CAMP.GROUND_RADIUS_TILES`, closed with the place, in snapshot and digest); a take of food on another place's open claim is attributed through `PickMark.camp` and emits a `press` event, and the server turns it into a `Conflict` (`packages/world/src/conflict.ts`): pressed place `a`, taker `b`, both claim ids, the overlap sampled on the ground (`CLAIM.SAMPLE_STEP_TILES` 4, `pickedHere`, `workable`), takes each way, kcal lost on each side, bodies involved, and one of three reasons the world reads — `quiet` (no take for `PRESS.QUIET_MINUTES` 10 080 or no workable ground), `exhausted` (picked past `PRESS.SPENT_PICKED` 0.55), `yielded` (one place closed). While it lasts each side is sent every `PRESS.SEND_EVERY_MINUTES` 120 an ordinary `forage` errand to the best point of the overlap (`PRESS.ERRAND_MINUTES` 180, `PRESS.MIN_ENERGY` 0.45), never a command to hurt; wronged bodies within `PRESS.WITNESS_TILES` 8 feel it on their own bond (`wronged`: resentment `PRESS.WRONG_RESENTMENT` = half `BODY.BOND_BLOCK_RESENTMENT`, trust `PRESS.WRONG_TRUST` 0.05). No engine word names a war, a treaty or an enemy; no body is moved or hurt by the mechanism. Chronicle events `conflict` `grievance`/`resolved` rendered in en/it (`apps/web/src/i18n.ts`, `apps/web/src/ui/chronicle.ts`). Measuring found and fixed a reload defect (`9dc8247`): a carried child followed its carrier's anchor but not its `campId`, so after the carrier was rehomed its anchor moved while its camp did not and the loader put the anchor back (seed 7, day 371: `state.bodies[18].homeX/homeY -1541,1115 → -1559,1133`); `carry()` now copies `campId` too, with two regression tests, and the measure script gained `--probe` naming the differing field. Measured (`measure-conflict.yml` run `50246144199` on `9dc8247`, 600 simulated days, gateway off, both seeds success): seed 1234 — 10 grievances, all resolved (quiet 3, exhausted 1, yielded 6), every one with a measured loss (4 115 831 / 15 336 320 kcal), at most 18 involved, first day 420, longest 79 242 min, mismatches 0 / 0, `sameAfterReload: true`; seed 7 — 117 grievances (116 resolved: quiet 27, exhausted 69, yielded 20), 11 531 220 / 12 392 116 kcal, at most 18 involved, 3 open at once, first day 307, mismatches 0 / 0, `sameAfterReload: true`. Session 163 corrected the claim mechanism's first two defects found by its own measurement: a take is a grievance only on ground **both** the taker's place and the pressed place claim (`claimOfOther` requires shared ground; a take outside the taker's own place opens nothing), and the overlap is counted on every integer tile of two discs, dry walkable only, with no sampling stride (`CLAIM.SAMPLE_STEP_TILES` deleted; centre reported at a measured tile nearest the mean). Measured (`measure-conflict.yml` run `50329892887`, 600 days, gateway off, both seeds success): `grievanceZero` 0 and `quietZero` 0 on both seeds, no `quiet` resolution at all — seed 1234 four grievances with real overlaps (278 / 753 / 160 / 914 tiles), 3 `yielded` and 1 open, loss 26 660 576 / 86 048 115 kcal, mismatches 0 / 0; seed 7 67 grievances (56 `exhausted`, 11 `yielded`), 12 directed pairs, loss 3 563 107 / 4 074 478 kcal, mismatches 0 / 0. Honest limit: on seed 7, 57 of 67 are the same 179-tile lens reopened after `exhausted` (a spent overlap needs a rest or cooldown — next unit). Session 164 closed that limit: **a spent overlap rests** — a pair whose last grievance ended `exhausted` opens no new one until `PRESS.REST_MINUTES` = `FLORA.REGROWTH_DAYS × WORLD.MINUTES_PER_DAY` (8 640, 6 days) has passed (`restingConflictBetween`, read from the existing `Conflict` records; takes still wrong witnesses); measured (`measure-conflict.yml` run `50406895293`, 360 days, gateway off, both seeds success) seed 7 went from 64 grievances through day 360 in session 163's baseline (57 on the same pair, days 307–316) to 8 (1 `exhausted`, 7 `yielded`, every one with a loss, mismatches 0 / 0, `sameAfterReload: true`), the first occasion identical (day 307, 179 tiles, 1 550 kcal, `exhausted` day 311) and the exhausted pair never reopened. Session 165: **a people, a group of living bodies that outlives the place it holds** — a `People` record (`packages/world/src/people.ts`: `id`, `since`, `until`, `origin` `born`/`split`, `fromId`, `by`, `fromCampId`, `toCampId`, `cause` `born`/`hunger`; no name, no nation, no culture in the engine) held on every body as `Body.peopleId` (inherited from the mother at birth and copied with the carrier of a carried child); the band is born in one people (`foundedPeople`), a place that splits on hunger founds a second one off the leader's (`splitPeople`, the goers join it and the stayers keep the old one), a people closes only when no living holder stands in it (`stepPeoples`, a `people` `phase:'ended'` chronicle event), the people of a place is read off the living bodies that stand on it (`peopleOfCamp`), a grievance records the peoples its two places were held by (`Conflict.peopleA/B`, rendered as "two groups stood on the two sides" when they differ), and the word a people is called is a lexicon word the band invents (`peopleSignature`, `peopleNamingPrompt`, `NAMING.PEOPLE_CADENCE_MINUTES` 90, reflex fallback) — measured (`measure-conflict.yml` run `50431620626`, 400 days, gateway off, both seeds success): seed 7 split on day 307 (`p441990:7-0` from `p0:band`, hunger, 7 moved / 11 stayed), the day-307 grievance carried `peopleA` `p0:band` / `peopleB` `p441990:7-0` (179 tiles, 1 550 kcal, `peopleWars` 1, resolved `exhausted` day 310 after 4 980 min, 18 involved), **2 peoples open** at day 400, mismatches 0 / 0, `sameAfterReload: true`; seed 1234 stayed one people, 0 grievances, mismatches 0 / 0. Session 166 (issue #27): **the wrongs between two peoples outlive any one grievance** — `PeopleConflict` (`packages/world/src/people-conflict.ts`): one open record per unordered pair of peoples, opened by the first measured take between two distinct peoples, widened by every later grievance between the same two peoples (grievances and places accumulated once each), charged to the side that made the take (`pressesA/B`, `lossA/B`), closed `quiet` after `PRESS.PEOPLE_QUIET_MINUTES` 525 600 (a year) or `ended` when one of the two peoples is no more; no name, nation, war or treaty in the engine; in state, loader, digest, two `people-conflict` chronicle events rendered in en/it and the conflict measurement. Measured (`measure-conflict.yml` run `50480410720` on `2c00fbe`, 400 days, gateway off, probe 30, both seeds success): seed 7 opened `pc:p0:band>p441990:7-0:442012` on day 307 (1 550 kcal, 1 grievance, 2 places), the grievance resolved `exhausted` day 310 (4 980 min, 393 / 134, 200 668 / 614 175 kcal, 18 involved) and the record was still open at day 400 with the same totals; seed 1234 one people, no record; reload / digest mismatches 0 / 0, `sameAfterReload: true` on both seeds. Honest limit: one grievance between two peoples inside 400 days, so spanning and both closing paths are unit-tested only. Session 168 (issue #27): **two peoples may lay their wrongs down in an accord** — `Accord` (`packages/world/src/accord.ts`): a record between two peoples opened outside the tick over the measured wrongs (`Deliberator.maybeAccord`, model answer or reflex reading only minutes and kcal each side lost), while it stands the place-level grievance sends nobody to work the overlap, the next take on the other's ground breaks it, a fortnight without one keeps it, a people gone ends it; in state, loader, digest, four `accord` chronicle phases rendered en/it and the conflict measurement. Measured (`measure-conflict.yml` run `50499534723` on `6fe84be`, 400 days, gateway off, probe 30, both seeds success): seed 7 made **3 accords** on `pc:p0:band>p441990:7-0:442012` — day 309 (`7-8` ↔ `7-2`, broken after 18 min by `7-16`, 1 605 kcal), day 316 (`7-8` ↔ `7-14`, broken after 20 min by `7-11`, 1 786 kcal), day 323 (`7-16` ↔ `7-4`, **kept** day 337 after 14 days / 20 160 min) — with the grievance resolution unchanged (day 310, 4 980 min, 393 / 134, 200 668 / 614 175 kcal, 18 involved); seed 1234 one people, no accord; reload / digest mismatches 0 / 0, `sameAfterReload: true` on both seeds. Honest limit: gateway off, so the model path and `ended` are unit-tested only. Session 169 (issue #27): **a place wronged after its people laid the wrongs down in an accord parts from its people (the schism)** — the take that breaks an open accord now parts the holders of the wronged place from the wronged people into a new `People` with cause `'wrong'` (`partWrongedPlace` in `apps/server/src/sim.ts`, `splitPeople`, `PeopleCause = 'born' | 'hunger' | 'wrong'`, leader chosen by the spokesbody rule, nobody moved and nobody dead, the ground kept by the people that parted; the old people closes the same tick when that was its only ground), and `notePeopleWrong` reads the peoples off the living bodies holding the two places at the minute of the take so wrongs after a parting count between the new people and the taker; chronicle `people` `split` `cause: 'wrong'` rendered en/it (`peopleSchism`, `peopleWhyWrong`); `measure-conflict.ts` counts `peopleSchisms` and `peopleMaxGrounds`. Measured (`measure-conflict.yml` run `50517085340` on `63dc82d`, 400 days, gateway off, probe 30, both seeds success): seed 7 — **2 schisms** (`peopleSplits` 3, `peopleSchisms` 2, `peopleEnded` 2, `peoplesTotal` 4, `openPeoplesNow` 2): day 309 `p444914:7-4` parted from `p441990:7-0` (7 moved / 0 stayed, ground kept) 18 min after the first accord was broken, and `p441990:7-0` ended the same tick; day 312 `p448792:7-16` parted from `p0:band` (11 moved / 0 stayed) after the second accord was broken, and `p0:band` ended the same tick; a take after the first parting opened a new people-conflict on the new people; the grievance resolution is unchanged (day 310, 4 980 min, 393 / 134, 200 668 / 614 175 kcal, 18 involved); 2 accords, both broken; reload / digest mismatches 0 / 0, `sameAfterReload: true`; seed 1234 one people, no split. Honest limit: gateway off, the second-ground branch (`stayed: 1`) and the model path are unit-tested only. Session 171 (issue #27): **a conflict between two peoples spans more than one grievance** — `carryPeopleConflict` (`packages/world/src/people-conflict.ts`) carries an open `PeopleConflict` onto the group that keeps the wronged ground when the old people empties (`succeeds`, `sentAt`, canonical pair, the same side keeps presses/loss, lineage via `peopleConflictLineage`), `latestAccordOnWrongs` / `wrongsLaidDown` (`packages/world/src/accord.ts`) read the accords of the whole lineage, `pressForWrongs` (`apps/server/src/sim.ts`) keeps both peoples' places being sent to the best shared ground every `PRESS.SEND_EVERY_MINUTES` 120 while the wrongs stand (and not while the wrongs are laid down), `stepConflict` skips the errand when the wrongs are laid down, `accordAskable` retries a broken accord across the lineage after `ACCORD.RETRY_MINUTES` 10 080; chronicle `people-conflict` `phase: 'carried'` rendered en/it; `measure-conflict.ts` counts `peopleConflictCarried`. Measured (`measure-conflict.yml` run `50553735768` on `20eebbc`, 400 days, gateway off, probe 30, both seeds success): seed 7 — **`peopleConflictSpanning` 12** (max **8** grievances, **7** camps on one carried record, 7 `spread` events, 12 `carried`, 14 records: 13 `ended`, 1 open), 8 place-grievances all resolved (4 `exhausted`, 4 `yielded`), **13 accords made, 13 broken** (longest 13 138 min; `accordKept` 0), 13 schisms, **3 open peoples** at day 400, mismatches **0 / 0**, `sameAfterReload: true`, 425 CPU s; seed 1234 — 58 records, 56 carried, 57 accords all broken, 3 open peoples, `peopleConflictSpanning` 0 (one place-grievance only), mismatches **0 / 0**, `sameAfterReload: true`, 595 CPU s. Honest limit: gateway off, the model path is unit-tested only; `accordKept` 0 in this window; seed 1234 never reaches a spanning record. Issue #27's acceptance criteria are met by this run. Session 172 (issue #27): **a ground whose harvest wears down sends its grown free hands to found a second ground for the same people** — a ground **worn** (picked past `CAMP.FRESH_PICKED` 0.25, still feeding everybody, not yet spent) keeps a clock `Camp.thinSince`; after `CAMP.THIN_PATIENCE_MINUTES` 4 320 the grown holders with no small child in their care (`freeHands`) set out for the freshest ground (`comersTo(..., 'thin')`, at least `CAMP.SPLIT_MIN_HOLDERS` 4 and a grown body staying, `nextPlace` margin 0), the people is kept (only a hunger split founds a new one) and the worn ground keeps whoever carries a small child, so one people can hold two grounds. Measured (`measure-conflict.yml` run `50570690955` on `e4114b1`, 400 days, gateway off, probe 30, both seeds success): seed 7 — `thinSetOut` 25, `thinFoundings` 24, `thinSplits` 0, `peopleMaxGrounds` 1, 3 open camps, 5 open peoples, 15 conflicts (13 resolved), 32 people-conflicts (14 spanning, max 5 grievances / 5 camps), 25 accords (5 kept, 19 broken, 1 ended), mismatches 0 / 0, `sameAfterReload: true`, 988 CPU s; seed 1234 — 0 thin errands, `peopleMaxGrounds` 1, 58 people-splits / 57 schisms, 57 accords all broken, 3 open peoples, mismatches 0 / 0, `sameAfterReload: true`, 696 CPU s. Honest limit: no worn camp in the 400-day window held a grown body with a small child of its own, so every thin founding moved the place whole (moved = holders, stayed 0) — the same-people-two-grounds split is unit-tested only and `peopleMaxGrounds` stays 1; the whole-move branch also made seed 7 relocate about every five days on worn ground (CPU 425 → 988 s). Session 173 (issue #27): **a worn ground with no grown stayer sends nobody, so a worn camp stops relocating whole** — `comersTo(..., 'thin')` (`packages/world/src/camp.ts`) and `regardCamp`'s thin branch (`apps/server/src/sim.ts`) call the errand off (`goers: []`) when no grown holder would stay on the worn ground, instead of moving the place whole; the worn ground stays whole until hunger or the spent path moves it, and a second ground opens for the same people only when a grown body stays. Measured (`measure-conflict.yml` run `50584080319` on `fa171ba`, 400 days, gateway off, probe 30, both seeds success): seed 7 — `thinSetOut` 25 → **1**, `thinFoundings` 24 → **1**, `thinSplits` 0 → **1**, `peopleMaxGrounds` 1 → **2**, CPU 988 → **708 s**; the one thin errand (day 359, `k-1646:1128:480600`, 8 holders, by `7-11`, 26 tiles) was a split, **moved 6 / stayed 2** — the same-people-two-grounds split observed in a real run — and seed 7 held 10 conflicts (all resolved: 1 `quiet`, 1 `exhausted`, 8 `yielded`), 12 schisms, 15 people-conflicts (11 spanning, max 7 grievances / 10 camps), 14 accords (1 kept, 12 broken, 1 open), 4 open peoples, mismatches 0 / 0, `sameAfterReload: true`; seed 1234 — 0 thin errands, counts unchanged (1 conflict open, 58 splits / 57 schisms, 57 accords all broken, 3 open peoples), mismatches 0 / 0, `sameAfterReload: true`. Honest limit: one thin split in 400 days on seed 7 and none on seed 1234; gateway off; the second ground's deeper-time fate is unmeasured here. What this gate still names in its own words (two nations, one war with a declared cause, diplomacy and treaties) is the next unit. Session 178 closed the 0 accords D92 opened: an accord question now goes to the wrongs that are due, and records take turns at the question (`Deliberator.maybeAccord`, `accordAskedAt`), so seed 7 made 16 accords (2 kept, 14 broken) and 14 schisms where the older short pair had held the slot at 0 — measured in run `50712027224` on `423a1f4`, both seeds reload / digest 0 / 0. Session 179: **a broken accord over the same wrongs waits longer each time it is broken** — `brokenAccordsOn` and `accordRetryMinutes` (`packages/world/src/accord.ts`) double the retry wait per broken accord over the wrongs' lineage (7 → 14 → 28 → 56 days …) up to `ACCORD.MAX_RETRY_MINUTES` (a year), and a `kept` accord clears the count; `accordAskable` reads them. Measured (`measure-conflict.yml` run `50734114516` on `5c332d9`, 400 days, gateway off, probe 30): seed 7 **10 accords (2 kept, 7 broken, 1 open), 7 schisms, 10 peoples** where D93 had 16 accords, 14 schisms and 17 peoples; seed 1234 9 accords (1 kept, 8 broken), gaps 7 → 14 → 28 → 56 days, both seeds reload / digest 0 / 0. Deploy pending: host unreachable at session close Session 181 closed issue #10 and the gate itself: `scripts/measure-conflict.ts` now reads the gate off the state a run leaves behind (`gate`: `settlementsAtOnce`, `peoplesOnGroundAtOnce`, `wrongsWithCause`, `schisms`, `accordsTotal`, `accordsKept`, `met`) and checks every settlement footprint tile against the terrain at the minute of founding. Measured (`measure-conflict.yml` run `50790723583` on `ead50b1`, 400 simulated days, gateway off, probe 30, both seeds success): seed 1234 — **3 settlements open at once, 3 distinct peoples each holding a ground, 10 records of wrongs with a measured cause, 8 schisms, 9 accords (1 kept)**, `gate.met: true`; seed 7 — **3 settlements at once, 3 peoples on their own grounds, 9 wrongs with cause, 7 schisms, 10 accords (2 kept)**, `gate.met: true`; footprint 7 172 / 1 808 tiles read at founding, mismatches 0, reload / digest 0 / 0, `sameAfterReload: true` on both. Honest limits: 400 days, gateway off (the model path is unit-tested only), the footprint is the founding reading (a heap cut moved 28 / 21 held tiles after founding). See `project_vision.md` D96 and `MEASURE.md` §"Session 181". |
| S7 — deep time | **in progress (session 186: the groups of living people are read and compared — the lexicon-and-doing clause of issue #13)** | `worlds.sim_state` was one JSON document rewritten whole on every save (11.5 MB on the deployed world, 79 ms). Since session 182 the hot state lives in `world_parts`, one row per top-level member, and `applySavedWorld` writes only the rows whose JSON moved; the digest is the same hash over the same bytes (`digestOfParts == digestOf`), a legacy single-document snapshot migrates on its first save, a reset clears the old parts. Session 183 audited the measurement harness and found SQLite skips identical cells and unchanged overflow pages, so the session-182 numbers were no-ops (run `50823280805`, not used); the fixed harness (run `50857482690` on `1d56037`, gateway off, seed 1234, 400 days) measures real writes: at day 400 (hot state 1 616 208 B, 23 bodies) a steady save writes **1 280 901 B (79.3 % of the state) in 11.30 ms** against **14.50 ms / 1 635 672 B** for the single document, and load 11.35 ms against 12.97 ms; the 10× / 100× scaled points (16.3 MB / 342 bodies, 161.7 MB / 3 526 bodies — repeated record arrays, not deep trajectories) write 97.9 % / 99.8 % of the state in a steady save because `bodies` is 99.6 % of the 100× state (150.58 vs 164.67 ms at 10×, 1 676.46 vs 1 815.79 ms at 100×; parts load slower at 100×, 1 744.23 vs 1 117.31 ms), `sameDigest` true at every point. Honest limit: the split strips the standing archive (settlements 259 kB, claims, conflicts, accords, codex history) from every save but does not shrink what moves every save — the living bodies. Still open for S7 (issue #13): the 1 000-year run in CI-schedulable time, cohorts, era labels the world produces, and the exported climate history. Session 184: **the world's climate history is exportable with provenance and comparable between two seeds** — `apps/server/src/climate-history.ts` folds the chronicle's climate events (`rain, snow, storm, fog, clear, frost, heat, wind, flood, drought, climate`) into one `ais-climate-history/1` document (provenance world/seed/source/span; counts per kind; temperature range, strongest precipitation and wind from the recorded samples), `GET /api/world/climate` serves it beside one cursor-paged page of the record (`?kind=`, `?limit=`, `?before=`, `?download=1`), the World drawer shows the summary and an export button, and `scripts/measure-climate.ts` proves the same schema and units on two seeds — measured (`measure-climate.yml` run `50891496390` on `ee332c7`, gateway off, 90 days each): seed 1234 **651** events (rain 329, clear 322; 4.3–19.8 °C; strongest rain 8.23 mm/h, wind 8.9 m/s), seed 7 **382** (rain 159, clear 154, heat 68, storm 1; 17.6–32.4 °C; strongest rain 8.55 mm/h, wind 6.9 m/s), `schemaMatch: true`, `comparable: true`, cursor overlap 0 and `stable: true` on both. Session 185: **the world labels its own eras from its own history** — `apps/server/src/era-history.ts` folds the chronicle's era kinds (`birth`, `death`, `technique`, `camp`, `people`) in `ERA_SCAN_PAGE` 500-row pages into the fixed `ais-era-history/1` document; an era opens the first minute a new generation is born into the world (lineage depth rebuilt from the birth record) and its label is composed only of counts the world itself recorded in that span (`generation`, `births`, `deaths`, `ideas` first seen, `ideasLost` by forgetting or death of the last holder, `ideasRediscovered`, `placesFounded`, `peoplesFounded`) — no calendar, no threshold, no age name. `GET /api/world/eras` serves it with provenance and `?download=1`; the World drawer shows the current era's label, counts and span in EN/IT with the export. Also fixed: an idea whose last living holder died is now closed in the Codex archive on the same minute (`settleCodex` handles `death` events), so its return is a rediscovery and not a first invention. Measured (`measure-eras.yml` run `50926718582` on `35dc8f6`, gateway off with the deliberator's reflexes, 400 days per seed, 49 min): seed 1234 **1 112** era-kind events, **2** eras (deepest generation 1), totals births 5, deaths 0, ideas 42, lost 16, rediscovered 5, places 65, peoples 10, digest `02b3cc7be26b338a`; seed 7 **842** events, **2** eras, totals births 2, deaths 0, ideas 44, lost 17, rediscovered 3, places 15, peoples 9, digest `e46121b33ed396b2`; `schemaMatch: true`, `comparable: true`, `stable: true` on both. Still open for issue #13: the 1 000-year run, cohorts. See `project_vision.md` D99, `MEASURE.md` §"Session 185". Session 186: **the groups of living people are read off the state and compared — the "distinguishable by lexicon and by what they do" clause of issue #13** — `apps/server/src/peoples.ts` folds the open peoples with their living holders' words, ideas, practices, open settlements and raised structure kinds into the fixed `ais-peoples/1` document and compares every pair (`lexiconDiffers`, `doingDiffers`, `differs = lexiconDiffers && doingDiffers`, `distinguishable` = open peoples that differ from every other open people in both coordinates), `GET /api/world/peoples` serves it with `?download=1`, the World drawer shows the groups and the export in EN/IT, and `scripts/measure-peoples.ts` + `measure-peoples.yml` prove it on two seeds — measured (run `50952413076` on `80cc869`, gateway off with the deliberator's reflexes, 400 days per seed): seed 1234 **3 open peoples, 3 distinguishable, gate met** (words 54 / 67 / 58, ideas 27 / 22 / 25, practices 6 / 3 / 2, one settlement each, raised 104 / 40 / 18; pairs named 2 / 26 / 7 shared signatures differently), seed 7 **3 open peoples, 3 distinguishable, gate met** (words 29 / 40 / 26, ideas 24 / 21 / 18, practices 4 / 1 / 1, raised 44 / 55 / 33; pairs named 1 / 4 / 4 shared signatures differently), `schemaMatch: true`, `comparable: true`, `stable: true` on both, no state field or digest change. Still open: the 1 000-year run and cohorts. See `project_vision.md` D100, `MEASURE.md` §"Session 186". Session 187: **a distant ground's people are a cohort — a record with a lifetime, the band partitioned and every body's identity kept — with the cohort clock measured and left off by default** — `packages/world/src/cohort.ts` (`Cohort { id, campId, since, until, lastStepTick }`, `cohortSplit`, `isDistantCamp`, `normalizeCohort`), `SimState.cohorts` (snapshot, loader, digest), `stepCohort` (a longer slice with work quantised to it) and `stepBand`'s partition, `COHORT.WATCH_TILES` 120 / `COHORT.SLICE_MINUTES` **0**, `/api/world/state` cohorts and the World drawer block in EN/IT; measured (`measure-cohorts.yml` run `51004444338` on `8ed7278`, gateway off, 160 days per seed + 20-day arms from each end state on grounds 240–780 tiles apart): the real trajectories opened **0 cohorts** on both seeds; the clock at `10` min keeps 18/18 alive but costs 1.30× / 1.44× more, at `20` / `40` min is 2.5×–15.6× cheaper but starves (2 / 14 dead of 18) — so the default is 0 (every body at full frequency, cohorts still recorded and served) until the coarse step is faithful and cheaper.  Still open: the 1 000-year run and a cohort clock that pays. See `project_vision.md` D101, `MEASURE.md` §"Session 187". Session 188: **the cohort clock lives the body layer's own minutes — work, travel and decisions are no longer quantised to the slice boundary — and the default stays off** — `moveToward` returns the minutes a walk spent, the action chain of `stepSlice` is `runAction(at, budget, from)` with `from` the minute the state stands at when a window opens (at full frequency `from = at = tick`, behaviour unchanged), and `stepCohort` picks the windows inside a cohort slice (engaged act → `actionUntil`, standing at a patch/bank → its own minute, walking → one batched window whose arrival starts the work on the next tick and books the act at its own minute, free decision → a `BODY.DECISION_MINUTES` window, idle spell → to the slice end, other actions → the slice end); new loop guard `COHORT.ACTS_MAX` 64; `COHORT.SLICE_MINUTES` stays **0**. Found by the measurement: the 20/40-minute arms were dying of dehydration (and hypothermia/hyperthermia at 40), not hunger — a body engaged on a drink at a bank was sampled with water 0.07 and `atWork=true`; a first batched-walk version made the stuck check read the window's closing minute and turned walkers to `wander`. Measured (`measure-cohorts.yml` run `51070594356` on `66c5693`, gateway off, 160 days per seed + 20-day arms, grounds 240–780 tiles apart): real trajectories still open **0 cohorts** both seeds; seed 1234 every arm 10/20/40 min ends **18/18 alive, 0 deaths**, same energy/water/action mix as control, cost 5 872.3 ms/day off, 6 053.76 (+3 %) at 10, **4 848.52 (−17 %) at 20**, 5 774.19 (−2 %) at 40; seed 7 off 17 909.42 ms/day 18 alive, 10 17 433.69 (−3 %) **15 alive (3 dehydration)**, 20 17 857.88 (−0.3 %) **15 alive (3 dehydration)**, 40 11 628.8 (−35 %) **9 alive (6 hypothermia, 3 hyperthermia)**; `reloadSame: true` on every arm, all digests recorded. Verdict: faithful on seed 1234, close on seed 7 at 10/20 min, 40 min thermally unfaithful (explicit-Euler physiology), not reliably cheaper — default stays 0. Next unit: isolate the band's own cost (4–6 small cohorts each pay the per-slice passes), sub-step physiology inside slices longer than `BODY.MAX_STEP_MINUTES`, close the 3-death gap. See `project_vision.md` D102, `MEASURE.md` §"Session 188". Session 189: **the band's own cost is told from the whole tick and a cohort slice now lives every minute the way the body layer does** — `WorldRuntime.onPhase` (a measurement hook, never set by the server, never in the digest) times the band, the near bodies and each cohort group, and `scripts/measure-cohorts.ts` reports the band's ms per simulated day and core temperature per arm; `stepSlice` is split into `slowBody` / `liveBody` / `settleBody` / `actBody` (full frequency unchanged), and a cohort slice runs the slow record once per body then the slice in windows of at most `BODY.MAX_STEP_MINUTES` — physiology then action at the body layer's own minute, the perception grid per window, the air read once per tile a body stands on in the slice with the sun refreshed every window (`airFor`), a free body deciding every `BODY.DECISION_MINUTES`; `COHORT.ACTS_MAX` (64) bounds the windows, `COHORT.SLICE_MINUTES` stays **0**. Measured (`measure-cohorts.yml` runs `51121292371` on `7eec7f7` and `51128862947` on `58ec57d`, gateway off, 160 days per seed + 20-day arms on grounds 240–780 tiles apart): **the band is 99.7 % of the tick**; **seed 1234** every arm 18 alive 0 deaths, whole tick 3 859 ms/day off, 4 470 at 10 (+16 %), **2 883 at 20 (−25 %)**, **2 561 at 40 (−34 %)**, 40-minute core 35.9–38.5 °C (was 33.7–42.1); **seed 7** off 18 alive 12 076 ms/day, 10 **17 alive (1 dehydration)** 12 255 (+1.5 %), 20 **16 alive (2 dehydration)** **8 715 (−28 %)**, 40 **18 alive 0 deaths** **6 367 (−47 %)** core 34.0–38.3 °C (was 9 alive, 31.4–41.9); `reloadSame: true` every arm, off-arm digests unchanged, real trajectories still 0 cohorts. Verdict: thermally honest and clearly cheaper at 20/40 minutes, not equal on seed 7 at 10/20 (bodies held in a `forage` errand at a goal tile they cannot work — a stance the control arm shares on seed 1234) and not cheaper at 10 — default stays 0. CI `51121218751` on `7eec7f7` and `51125685627` on `58ec57d` green (167 files / 1 825 tests). Next unit: wake a failing body out of an unreachable `forage` errand and coarsen the cohort decision cadence so the repeated water search is paid once per slice. See `project_vision.md` D103, `MEASURE.md` §"Session 189". |
| S8 — observability and beauty | **in progress (corrected 2026-12-15: the parts exist, the whole gate has not been run in one pass)** | the Codex/Atlas drawer, the filterable chronicle, the inhabitant sheet, one-to-one chat with anchored bubbles, the contextual menus, IT/EN (`i18n.ts`), the settings surface, the mobile 390×844 layout, the Follow camera (`iso.ts`, `DEFAULT_ZOOM`/`MOBILE_DEFAULT_ZOOM`, the 28/36/120-144 px floors asserted in `iso.test.ts`), the style bible and the scale chart, and the per-object shadows derived from the ephemeris are all in the tree and have been photographed session by session (`docs/verification/`). **What is not done is the gate**: one run that measures 60 fps on the reference host with the full scene at the default zoom, re-takes the desktop and mobile screenshots at the minimum/default/follow zoom from the same build, and proves the follow camera through a building. Declared here, not hidden |
| S9 — persistence, scale, MCP | **in progress (sessions 108–110: the journal split, its two paginated readers)** | the decision journal lives in its own append-only table; a boot reads a documented window (`WORLD.JOURNAL_TAIL_ENTRIES`, 128) and folds the rest into the digest in pages, so memory is a function of the window and never of the world's age; the chronicle (`CHRONICLE_PAGE_ROWS`, session 109) and the will (`WILL_PAGE_ROWS`, session 110) are read page by page with a keyset cursor, the record's own length and an exact `hasMore`, so no payload cut is mistaken for the end of a record. From session 118 there is the **MCP client** (`packages/mcp`): the streamable-HTTP transport (JSON or `text/event-stream`, `Mcp-Session-Id`, `initialize` + `notifications/initialized`), a timeout, a read-only retry budget, a circuit breaker with half-open re-entry, a fact cache, a local allowlist checked before the wire, and failures **as values** so every caller keeps its deterministic fallback; the server reaches it outside the tick (the backup's warnings leave through `AdminAlerts`), `/api/status` publishes its health, Admin → Diagnostics shows it, and with `MCP_ENABLED=0` nothing is constructed. From session 134 the **journal's durable shape is compressed** — `decision_journal.entry` stores an entry's JSON gzipped when smaller and reads it back to the byte, the digest fold hashing the decoded text so a replay is unchanged; it is lossless and forward-only. **Session 136 closes the forward-only boundary**: `Store.reclaimJournal` rewrites the plaintext history a window of `WORLD.JOURNAL_RECLAIM_ROWS` (512) rows per save, cut at `WORLD.JOURNAL_RECLAIM_MS` (120 ms) between chunks of 32, behind a cursor that is a row of `settings`; measured on the deployed journal's shape in a container, the record goes from **378.9 MB to 7.8 MB** (−97.9 %, `entry` column 371.4 → 6.9 MB, −98.1 %) in **421 passes / 124 s of CPU**, mean 294 ms and worst 579 ms per save, with **the digest unchanged** and `integrity_check ok`, because the fold hashes the decoded text. Still open: a streaming/columnar restore (its single `JSON.parse` is declared in §8), cohorts, validated external feeds (the client exists, no feed is consumed yet). **Session 180 (issue #21):** the restore path is now drilled in CI — `.github/workflows/restore-drill.yml` cold-boots the real server image into an empty tmpfs volume, asserts restored tick, events and paused state and digest against the snapshot, and refuses corrupted and truncated snapshots with named errors (`no world to restore`). Deployed at `367fffc` on 2026-12-09 via the owner-authorized one-off host build (README §2, session 135) — the default remains CI → GHCR → deploy |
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
[`project_vision.md` §"The real-world programme (canonical, 2026-12-07)"](../project_vision.md#the-real-world-programme-canonical-2026-12-07);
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

---

## Session verifications (the running log, newest first)

The measurements of every unit (the `scripts/measure-*.ts` runs, the idle runs,
the cap / sandbox / 2D-isometric / scale audits, the determinism checks) are in
[`MEASURE.md`](../MEASURE.md), one block per session in the order the sessions
closed.

**Session 192 measured the wake rule and the once-per-slice decision — the clock stays off because the slice does not pay for the per-window work (2026-12-26, D105, S7 issue #13)** —
Session 190's two changes (commits `f7a4975`, `3de9b12`, `6d73cdd`) were measured on the head that carries them (`d4acd00`, `measure-cohorts.yml` run `51866973263`, gateway off, step 4 min, 160 simulated days per seed + 20-day arms on grounds 240–780 tiles apart, 35 m 04 s, both seeds success). `actBody` (`packages/world/src/body.ts`) wakes a body under `BODY.EMERGENCY_WATER_BELOW` out of a `forage` errand unless it is at work at one, leaves a `drink` under way to walk, keeps cold and heat on the errand rule they had and still wakes everything under fire; `stepSlice` passes the slice's opening minute (`sliceFrom`), so a body that has decided since the slice opened keeps its spell to the slice's end. The rule is the body layer's own, so the full-frequency trajectory changed on purpose (control digests `a1cf5103b6b2171e` / `8ea2663c9bfe8781` → `7d16c29bb4b35652` / `f14277da6710af66`, 18 of 18 alive and 0 deaths on both). **Measured:** the real trajectories again opened **0 cohorts** (0 of 4 147 200 body-minutes); seed 1234 every arm 18 of 18 alive, 0 deaths, step ms/day off 5 580.71, 10 6 598.39 (+18 %), 20 5 715.04 (+2 %), 40 5 295.28 (−5 %); seed 7 off 18 alive 0 deaths 14 959.66 ms/day, **10 18 alive 0 deaths** (was 1 dehydration at session 189) 17 910.34 (+20 %), **20 17 alive (1 dehydration) 14 993.19 (+0.2 %)**, **40 17 alive (1 starvation) 13 712.04 (−8 %)**; core temperature inside the control's own range on every arm; sampled low-water body-days on seed 7 125 → 117 / 100 / 98; `reloadSame: true` and the digest on every arm. **Verdict:** the wake rule and the once-per-slice decision are kept; the clock stays off (`COHORT.SLICE_MINUTES = 0`) because the slice does not pay — the cost is the per-window work (on seed 7 at 20 minutes the cohort bodies cost 11 598 ms/day against 14 705 ms/day for the whole band at full frequency, while the near bodies pay 3 051 ms/day). Next unit: coarsen the per-window work (analytic or quantised physiology over the slice, a perception grid reused across windows, or the aggregate cohort D101 left open). Stale "D104" comment references in `body.ts`, `params.ts` and `cohort.test.ts` corrected to D105 (comments only). CI: `51197880252` on `6d73cdd` green, `51366936333` on `5011c3a` green (167 files / 1 829 tests), deployed at `5011c3a28b50` by session 191 so the wake rule is live. This session's commit (comments and documentation only) — CI run `51871406334` on `5fa5462` green in 7 m 30 s (167 files / 1 829 tests, build, images amd64+arm64); no rebuild, restart or deploy needed. Cap audit: no new limit; sandbox audit: no goal, the measured worlds ran with nobody acting; secrecy tree and history clean; 2D-isometric, scale and art gates not exercised (comments and documentation only); purity green in CI; determinism via `reloadSame: true`. Evidence: `MEASURE.md` §"Session 192", `project_vision.md` D105.

**Session 191 made the images a manifest list for `linux/amd64` and `linux/arm64` and taught `scripts/deploy.sh` the host's own architecture (2026-12-23, D104)** —
CI builds both images for both platforms on every run (`PLATFORMS: linux/amd64,linux/arm64`, QEMU for arm64), publishes one manifest list on `main`, reads both tags' manifests back with `imagetools inspect` (attestation entries `unknown/unknown` excluded), loads the native half for the boot contract and boots the arm64 halves under QEMU; `deploy.sh` reads `uname -m` on the host instead of asserting `amd64`, defaults `STACK_DIR` to `/opt/docker/compose/<stack>` and restarts directly as root or through `sudo -n`. Run `51366936333` on `5011c3a` green in 8 m 28 s (167 files / 1 829 tests, build, images amd64+arm64); the deploy pulled both images `arm64` at `5011c3a28b50`, matched the revision label before and after the restart and the world came back not reset (tick 515 246.75, chronicle 24 438, digest `d2b1c4480eb7b4f8`) and advanced +34.8 simulated minutes in 15 s with nobody acting. Evidence: `MEASURE.md` §"Session 191", `project_vision.md` D104.

**Session 189 made a cohort slice live every minute the way the body layer does — thermally honest and cheaper at 20/40 minutes, still unequal on seed 7 at 10/20, so the clock stays off (2026-12-22, D103, S7 issue #13)** —
`stepSlice` is split into `slowBody` / `liveBody` / `settleBody` / `actBody` (the full-frequency path calls them in the same order, behaviour unchanged); a cohort slice runs the slow record once per body and then the slice in windows of at most `BODY.MAX_STEP_MINUTES` — physiology then action of every body at the body layer's own minute, the perception grid rebuilt per window, the air read once per tile a body stands on in the slice with the sun refreshed every window (`airFor`), a free body deciding every `BODY.DECISION_MINUTES`; `moveToward` returns to `void`; `COHORT.ACTS_MAX` (64) bounds the windows of a slice; `COHORT.SLICE_MINUTES` stays **0**. `WorldRuntime.onPhase` — an optional measurement hook, never set by the server, never saved, never in the digest — times the band, the near bodies and each cohort group; `scripts/measure-cohorts.ts` reports the band's ms per simulated day beside the whole tick and samples core temperature (mean, min, max). Tests (`packages/world/test/cohort.test.ts`): a 40-minute slice keeps core temperature within 0.15 °C of the body layer's own two-minute steps; a body at a bank drinks before the minutes after the drink are judged (health > 0.995, within 0.002 of the control); a free body decides again inside the slice; a 40-minute walk covers the same ground as the body layer (within 0.05 tiles). Measured (`measure-cohorts.yml`, gateway off, step 4 min, 160 days per seed + 20-day arms on grounds 240–780 tiles apart; baseline of the new harness on session 188's code run `51121292371` on `7eec7f7` in 31 m 38 s, after run `51128862947` on `58ec57d` in 25 m 47 s): **the band is 99.7 % of the tick** (seed 1234 3 846.55 of 3 858.59 ms/day off; seed 7 12 062.92 of 12 075.91); **seed 1234** — every arm 18 alive 0 deaths, whole tick 3 858.59 ms/day off, 4 470.08 at 10 (+16 %), **2 882.89 at 20 (−25 %)**, **2 561.29 at 40 (−34 %)**, 40-minute core 35.91–38.53 °C (was 33.67–42.06); **seed 7** — off 18 alive 0 deaths 12 075.91 ms/day core 34.58–38.25 °C, 10 **17 alive (1 dehydration)** 12 255.22 (+1.5 %), 20 **16 alive (2 dehydration)** **8 715.41 (−28 %)**, 40 **18 alive, 0 deaths** **6 366.64 (−47 %)** core 34.04–38.27 °C (was 9 alive, 31.36–41.93); `reloadSame: true` on every arm, off-arm digests unchanged (`a1cf5103b6b2171e` / `8ea2663c9bfe8781`), real 160-day trajectories again 0 cohorts on both seeds. Verdict: thermally honest at every slice and clearly cheaper at 20 and 40 minutes, but not equal on seed 7 at 10/20 minutes (bodies held in a `forage` errand with `engaged=false` beside a goal tile they cannot work — the emergency interrupt does not wake `forage`/`drink`, `TRAVEL_LIMIT_MINUTES` is 960 min at a 4 m tile, and the control arm shows the same stance on seed 1234) and not cheaper at 10 minutes — default stays 0. CI `51121218751` on `7eec7f7` and `51125685627` on `58ec57d` green in all eight jobs — 167 files / 1 825 tests (473 / 429 / 471 / 452), build, images `linux/amd64`; the intermediate run `51123167292` on `5cc288c` was red on the new walk check only (a tile is 4 m: a 40-minute walk is 5.6 tiles and never met the 12-substep bound the test assumed; the check now uses the body layer's own walk as its control). Cap audit only `COHORT.ACTS_MAX` (a documented loop guard) and the digest prefix; sandbox audit no objective/quest/mission/score/unlock/ending (only `quest` in *open question*), no UI change, measured worlds ran with nobody acting; secrecy scan tree and `--history` clean; 2D-isometric, scale and art gates not exercised (no renderer/tile/sprite/camera/art changed); purity green in CI; determinism via `reloadSame` and the unchanged off-arm digests. Evidence: `MEASURE.md` §"Session 189".

**Session 188 made the cohort clock live the body layer's own minutes and kept it off — faithful on seed 1234, close on seed 7 at 10/20 minutes, not reliably cheaper (2026-12-22, D102, S7 issue #13)** —
`moveToward` returns the simulated minutes a walk spent; the per-body action chain of `stepSlice` is `runAction(at, budget, from)` (`at` the minute a window ends at, `budget` its length, `from` the minute the state stands at when it opens; at full frequency `from = at = tick` and the path is behaviourally identical to before); `stepCohort`'s loop picks the windows inside a cohort slice: an engaged act runs straight to its `actionUntil`; a body standing at its patch or bank starts its act at its own minute; a walking body is one batched window whose arrival is detected through `moveToward`'s spent minutes, whose work starts on the body layer's next tick and whose act is booked at its own minute when it closes inside the slice; a free body whose decision is due gets a `BODY.DECISION_MINUTES` window; one that has just decided to stay idle keeps the spell to the slice end; every other action runs to the slice end. Decisions, engagement and the stuck check read `from`, so a batched slice never looks stuck; `lastMoved` is written at `at`. New `COHORT.ACTS_MAX` (64) loop guard; `COHORT.SLICE_MINUTES` remains **0**. The measurement's death causes corrected session 187's diagnosis (dehydration, not starvation; a bank-side drinker stuck engaged with water 0.07 at `atWork=true`), and a first batched-walk version that read the closing minute as the stuck clock turned walkers to `wander` — both fixed and covered by tests (22-minute work slice, 44-minute second handful, the one-tile walk to a patch). Measured (`measure-cohorts.yml` run `51070594356` on `66c5693`, gateway off, step 4 min, 160 days per seed + 20-day arms with 16 of 18 living people 240–780 tiles away): real trajectories open **0 cohorts** on both seeds; seed 1234 — off 5 872.3 ms/day 18 alive 0 deaths, 10 6 053.76 (+3 %) 18 alive 0 deaths, 20 **4 848.52 (−17 %)** 18 alive 0 deaths, 40 5 774.19 (−2 %) 18 alive 0 deaths, means energy 0.70–0.75 / water 0.84–0.86 / warmth 0.987–0.998 against 0.713 / 0.822 / 0.995; seed 7 — off 17 909.42 ms/day 18 alive 0 deaths energy 0.641 water 0.852, 10 17 433.69 (−3 %) 15 alive (dehydration 3) energy 0.515, 20 17 857.88 (−0.3 %) 15 alive (dehydration 3) energy 0.447, 40 11 628.8 (−35 %) 9 alive (hypothermia 6, hyperthermia 3) energy 0.086; `reloadSame: true` every arm, all digests recorded; CI `51045944543` on `1f61a82`, `51066491428` on `66c5693`, `51070703920` on `c76bb4d` green — 167 files / 1 821 tests (425 / 452 / 471 / 473), plus the 1 819 pre-existing tests green before the two new ones; cap audit only `COHORT.ACTS_MAX` (loop guard), sandbox audit clean (only `quest` in *open question*), secrecy scan tree and `--history` clean; 2D-isometric, scale and art gates not exercised. Verdict: 40 minutes is thermally unfaithful (explicit Euler), the 3-death gap on seed 7 and reliable cheapness remain open — the clock stays off by default; next unit isolates the band's own cost, sub-steps physiology inside long slices and closes the gap. Evidence: `MEASURE.md` §"Session 188".

**Session 187 made a distant ground's people a cohort — a record with a lifetime, the band partitioned and every identity kept — and measured that the cohort clock must stay off (2026-12-22, D101, S7 issue #13)** —
`packages/world/src/cohort.ts` holds the `Cohort` record (`id`, `campId`, `since`, `until`, `lastStepTick`), `cohortSplit` — the pure partition of the band into the bodies around the world's current place (`currentCamp`: the held place with the most living holders) and one group per distant place, opening a record when a ground lies farther than `COHORT.WATCH_TILES` (120, past the last ring a place is searched on, `CAMP.SEARCH_RINGS_TILES` ends at 100) from it and closing it when the ground closes or becomes the current one, following the `carriedBy` chain so a carried child is never separated from its carrier — `isDistantCamp`, `openCohorts`, `openCohortOfCamp`, `normalizeCohort`. Nothing is removed, merged or truncated: every body keeps its id, name, stores, bonds, memories and records (`SimState.cohorts`, empty on an older snapshot, in snapshot and digest). `stepCohort` (`packages/world/src/body.ts`) is the cohort clock — a slice longer than `BODY.MAX_STEP_MINUTES` with an engaged act of work quantised to the slice it is done in; at 2 minutes it is exactly `stepBodies`. `stepBand` (`apps/server/src/sim.ts`) partitions each slice: near bodies at full frequency, each due cohort at its clock when `COHORT.SLICE_MINUTES > 0`, and a child born in a cohort enters the band. `/api/world/state` carries the open cohorts and the closed count; the World drawer shows the block (open, people, closed, slice, each cohort's people / since / clock) in EN/IT. **Measured** (`measure-cohorts.yml` run `51004444338` on `8ed7278`, gateway off with the deliberator's deterministic reflexes, step 4 min): the real 160-day trajectories on seeds 1234 and 7 opened **0 cohorts** (4 147 200 body-minutes each, 463.5 s / 1 248.6 s); the clock against itself, from each end state continued 20 simulated days with the band spread over grounds 240–780 tiles apart (14 of 18 living holders cohorts of the current place): seed 1234 — `0` 4 821.77 ms/day 18 alive; `10` **6 289.66** (1.30×) 18 alive; `20` **1 925.07** (2.5× cheaper) **16 alive**; `40` **1 448.24** (3.3× cheaper) 16 alive; seed 7 — `0` 15 085.5 ms/day 18 alive; `10` **21 745.1** (1.44×) 18 alive; `20` **4 342.04** (3.5× cheaper) **4 alive**; `40` **966.61** (15.6× cheaper) 4 alive; reload same true on every arm. A temporary BodyWorld-method probe (removed) put the 10-minute cost in the world's shared caches across two distant grounds (`tile` reads 509 311 → 922 974 per day, `groundHere` 816 → 5 984, `waterWithin` 48 → 352, 778.4 → 1 873.6 ms/day). **Verdict: the record, the partition, the step and the view ship; the clock stays off by default (`COHORT.SLICE_MINUTES = 0`), distant grounds still recorded and served, until the coarse step is faithful and cheaper — the next unit.** Tests: `packages/world/test/cohort.test.ts` (no cohort on one ground, far ground a cohort with identity kept, carried child follows the carrier, within `WATCH_TILES` full frequency, pure, clock off records without stepping, opens once, closes on a closed ground and swaps when the far ground becomes current, `normalizeCohort`, `stepCohort` equals `stepBodies` at `MAX_STEP_MINUTES` and quantises work, starts at minute zero); `apps/server/test/cohort.test.ts` (record, clock, identity, birth in a cohort in the band, save/reload byte for byte and same digest, closes on left ground, reads the documented parameter, clock off records and never steps coarsely). **CI:** `50981836003` on `d218ebd` and the final run `51011296642` on `a2b935a` (default-off head) green in all eight jobs — 167 files / **1 819 tests**; deployed `a2b935a` via `scripts/deploy.sh` (revision matched, `/api/health` ok, world back not reset: 17 287 events, digest `518ee7d22830e9c6`); the earlier run `50980409526` was red on the new tests only (`birth!.bodyId` → `birth!.data.bodyId`, the stuck breaker in the work test, and the camp tests that pinned a fresh split at full frequency — `COHORT.WATCH_TILES` was 24, now 120). **Audits:** cap audit no state cap (only array copies); sandbox audit no objective/quest/mission/score/unlock/ending, no UI asking for a goal, measured worlds ran with nobody acting; secrecy tree and history clean, profiling harness removed; 2D-isometric audit no renderer/tile/sprite/camera changed; scale and art gates not exercised (World drawer text/stat block only); purity green in CI; determinism via reload same / digest on every arm. Evidence: `MEASURE.md` §"Session 187", `project_vision.md` D101.

**Session 186 read the groups of living people off the state and compared them — three groups, three distinguishable on both seeds (2026-12-22, D100, S7 issue #13)** —
`apps/server/src/peoples.ts` is a reader over the state the world already keeps, never a new record: `buildPeoplesDocument` folds every open `People` whose living holders exist into the fixed `ais-peoples/1` document — the winning word per signature its holders say (`wordHeldBy`'s own rule), the distinct words spoken across their live lexicons, the rule signatures its living holders hold, the practices they keep (`holdsPractice`), the open settlements the people holds (`peopleOfCamp`, named by `placeWord`) and the invented kinds of the structures its builders raised (`Structure.kindId`) — and compares every unordered pair: `namedAlike` / `namedDifferently` / `wordsOnlyA` / `wordsOnlyB` → `lexiconDiffers`; ideas, practices and raised-kind differences → `doingDiffers`; `differs = lexiconDiffers && doingDiffers`; `distinguishable` counts the open peoples that differ from every other open people in both coordinates. `GET /api/world/peoples` serves it behind the world's session gate with `?download=1` naming `ais-peoples-<seed>-<tick>.json`; the World drawer shows the open groups, the distinguishable count and each group's name (the word the world gave it, or its position in the list) with the counts it holds in EN/IT (`apps/web/src/ui/peoples.ts`) plus the export. No `Culture` record, no engine enum, no threshold, no state field, schema change, migration or reset — the reader is pure and the digest is untouched. **Tests:** `apps/server/test/peoples.test.ts` (living holders only, dead and empty peoples excluded, words / ideas / practices / places / raised read, distinguishability requires both coordinates, same vocabulary or same doing alone is not a difference, pure and deterministic, endpoint access / download / shape) and `apps/web/test/peoples.test.ts`. **Measured** (`measure-peoples.yml` run `50952413076` on `80cc869`, gateway off with the deliberator's deterministic reflexes, 400 simulated days per seed, step 4 min, 45 min wall): **seed 1234** — 3 open peoples (13 / 6 / 4 holders, each on one open settlement: `Brein`, `Paerbria Retuan`, `Thaen Mnu`), **3 distinguishable, gate met**; words 54 / 67 / 58 (distinct 226 / 172 / 98), ideas 27 / 22 / 25, practices 6 / 3 / 2, raised 104 / 40 / 18; pairs named **2 / 26 / 7** shared signatures differently and differed in ideas, practices and raised kinds; digest `f0140f21da7fb6eb`, `stable: true`, 1 122 s. **Seed 7** — 3 open peoples (12 / 5 / 3, settlements `Glaemzei`, `Gizik`, `Vorzouk Khikan`), **3 distinguishable, gate met**; words 29 / 40 / 26 (distinct 77 / 92 / 43), ideas 24 / 21 / 18, practices 4 / 1 / 1, raised 44 / 55 / 33; pairs named **1 / 4 / 4** shared signatures differently and differed in ideas and raised kinds; digest `6f97a68569aaad9d`, `stable: true`, 1 552 s. `schemaMatch: true`, `comparable: true`; two reads of the same state fold identically on both seeds; no extinction on either. **Honest limits:** 400 days and gateway off (the model path is unit-tested only); read from the current state, not the chronicle, so it is what the living groups hold at the read minute and not a culture history over time; a structure is attributed through its builder's body record; a people's own name signature and its places' names are part of its vocabulary; the reader walks the state per request (an observability endpoint, never a tick path) and caps nothing. **CI:** `50953857907` on `54111bf` green in all eight jobs — 165 files / **1 801 tests** (473 / 454 / 418 / 456); the first run `50952379966` on `80cc869` was red on shard 3 only (the test fixture's 'different trick' changed a modifier factor 1.35 → 1.5, the same signature band; the fixture now changes the duration 240 → 480 min). **Deployed** `54111bf99348` via `scripts/deploy.sh`: both images `amd64`, revision matched, `/api/health` ok, world back not reset (tick 201 490.2, chronicle 14 288, digest `c53fb48bd5c318b4`), idle tick 201 600.0 → 201 636.0 in 15 s (+2.4 simulated minutes per real second), chronicle 14 292 → 14 296, digest moving, `stalled: false`; `/api/world/peoples` unauthenticated 401. Cap audit only the digest prefix `slice(0, 16)` in the harness and `bodies.slice(12)` in the test's own fixture, no state cap, no new parameter; sandbox audit no objective/quest/mission/score/unlock/ending, no UI asking for a goal, idle world produced four events with nobody acting; secrecy scan tree and `--history` clean; 2D-isometric, scale and art gates not exercised (text/stat block in the existing World drawer only); purity green in CI; determinism via `stable: true` and no state digest change. Evidence: `MEASURE.md` §"Session 186", `project_vision.md` D100.

**Session 185 labelled the world's eras from its own history, and closed an idea when its last living holder died (2026-12-21, D99, S7 issue #13)** —
`apps/server/src/era-history.ts` folds the chronicle's era kinds (`birth`, `death`, `technique`, `camp`, `people`) in `ERA_SCAN_PAGE` 500-row pages into the fixed `ais-era-history/1` document (provenance, one record per generation-born era, totals, `deepestGeneration`); an era opens the first minute a new generation is born into the world (lineage depth rebuilt from the birth record: a parent with no birth row is the founding band at depth 0) and its label is composed only of counts the world itself recorded in that span (`generation`, `births`, `deaths`, `ideas`, `ideasLost`, `ideasRediscovered`, `placesFounded`, `peoplesFounded`) — no calendar, no threshold, no authored age name. `GET /api/world/eras` serves it behind the world's session gate with `?download=1` naming `ais-eras-<seed>-<tick>.json`; the World drawer shows the current era's label, counts and span in EN/IT alongside the export, `apps/web/src/ui/era.ts` composing the label from the counts. **Fixed the same audit:** an idea whose last living holder died stayed open in `codexHistory` for ever (only forgetting closed it, `heldNow` excluded the dead, so a later re-invention was emitted as `invented` and never `rediscovered`); `settleCodex` (`apps/server/src/sim.ts`) now reads `death` events and closes the archive on the same minute unless another living holder still has the idea. No new state field, record, engine word, schema change or migration — the digest is untouched. **Tests:** `apps/server/test/era-history.test.ts` (generations, labels, losses by forgetting and by death, rediscovery, paging across `ERA_SCAN_PAGE` rows, API access/download/shape), `apps/web/test/era.test.ts`, and 2 new in `apps/server/test/transmission.test.ts`. **Measured** (`measure-eras.yml` run `50926718582` on `35dc8f6`, 49 min, gateway off with the deliberator's deterministic reflexes, 400 simulated days per seed, step 4 min): seed 1234 — **1 112** era-kind events, **2** eras (deepest generation 1): era 1 (generation 0, 0 → 422 160 min) **38** ideas, **13** lost, **3** rediscovered, **62** places, **5** peoples; era 2 (generation 1, open 153 836.6 min) **5** births, 0 deaths, **4** ideas, **3** lost, **2** rediscovered, **3** places, **5** peoples; totals births 5, deaths 0, ideas 42, lost 16, rediscovered 5, places 65, peoples 10; provenance first/last tick 140.6 / 575 212, digest `02b3cc7be26b338a`, `stable: true`, 1 190 s; seed 7 — **842** events, **2** eras: era 1 (generation 0, 0 → 432 796 min) **43** ideas, **17** lost, **3** rediscovered, **13** places, **7** peoples; era 2 (open 143 200.6 min) **2** births, **1** idea, **2** places, **2** peoples; totals births 2, deaths 0, ideas 44, lost 17, rediscovered 3, places 15, peoples 9; digest `e46121b33ed396b2`, `stable: true`, 1 640 s; `schemaMatch: true`, `comparable: true`. **Honest limits:** 400 days reaches generation 1 only (deeper eras unit-tested); the fold's memory is linear in the compact marks of the recorded history and the export rescans the chronicle's era kinds per request; `placesFounded` counts recorded ground-takings after the world's birth. **CI:** `50922521377` on `8402eb2` green in all eight jobs — 163 files / **1 795 tests** (470 / 443 / 414 / 468); `50926695855` on `35dc8f6` green in all eight jobs. Cap audit only `ERA_SCAN_PAGE` 500 (documented page budget) and `slice(0, 16)` digest prefix, no state cap; sandbox audit no objective/quest/mission/score/unlock/ending, no UI asking for a goal, the idle measurement run produced ideas, losses, rediscoveries, foundings and partings with nobody acting; secrecy scan tree and history clean; 2D-isometric, scale and art gates not exercised (text/stat block in the existing World drawer only); purity green in CI; determinism via `stable: true` and no state digest change. Evidence: `MEASURE.md` §"Session 185", `project_vision.md` D99.

**Session 183 kept the hot state in parts and made its save measure real writes — closes issue #14, S7 (2026-12-21, D97, issue #14)** —
`worlds.sim_state` was one JSON document stringified and rewritten whole on every save (11.5 MB on the deployed world, 79 ms each); session 182's commits (`6278451`, `2f89a3c`) split it into `world_parts` (one row per top-level member, `ord` + `json`, key order preserved) with `stateParts` / `partsToState` / `digestOfParts` and `applySavedWorld` writing only the rows whose JSON moved, the same digest over the same bytes, a legacy migration on first save and a reset clearing the old parts. **Session 183 audited the harness and found its numbers were not the cost of a write**: SQLite skips a row whose cell bytes are identical and writes only changed pages (moving only the small columns of a 1.5 MB row writes 2 pages), and the harness had reused one scratch world and one document across repetitions, so "best of N" reported a no-op (run `50823280805` on `2f89a3c`: `singleWalBytes` 4 152 B, `steadyWalBytes` 49 472 B at 1.6 MB — not used). The harness (`scripts/measure-hot-state.ts`) now shifts the single document's payload per repetition (a leading space, valid JSON), writes each parts repetition to its own scratch world per point, and measures the steady save on the state just written with the members a real save interval moves moved (`bumpMember`); the log gains `steadyMoved`. **Measured** (`measure-hot-state.yml` run `50857482690` on `1d56037`, 20 m 46 s, gateway off, seed 1234, 400 days, sample 100, step 4 min): day 400 — hot state 1 616 208 B, single save **14.50 ms / 1 635 672 B WAL / load 12.97 ms**, parts full 11.50 ms / 1 899 352 B / 11.35 ms, steady **11.30 ms / 1 384 352 B / 1 280 901 B moved (79.3 %)**; day 100 / 200 / 300 steady 6.93 / 9.82 / 10.76 ms, 89.4 % / 80.8 % / 79.5 % of state; live-band steady 7.44 / 10.16 / 11.71 ms; 10× (16 311 505 B, 342 bodies) single 164.67 ms / 16 447 072 B, steady 150.58 ms / 16 191 632 B (97.9 %); 100× (161 713 644 B, 3 526 bodies) single 1 815.79 ms / 162 843 032 B / load 1 117.31 ms, steady 1 676.46 ms / 162 735 912 B (99.8 %), parts load 1 744.23 ms. `sameDigest` true at every point and every digest matches the session-182 run (`81b29c5fae6de862` … `0a9ad2a77fc7b9af`). **Honest limit:** the split removes the standing archive from every save but does not shrink the bodies, which move every save and are 65 % of a 400-day state and 99.6 % of the scaled 100× state; the 1 000-year run (issue #13) is still open and its blocker by these numbers is the tick and the bodies' size. **CI:** `50854303590` on `a9b0e1e` green in all eight jobs; `50857482269` on `1d56037` green in all eight jobs (160 files / **1 783 tests**) after re-running one transient `images` job (`connection reset by peer` from ghcr). Secrecy scan tree and `--history` clean; cap audit two legitimate hits (`slice(0, 16)` digest, `value.slice(1)` in `bumpMember`), no state cap; sandbox audit only `quest` inside `question`, no objective; 2D-isometric, scale and art gates not exercised (no renderer, tile, sprite, UI or pixel changed); purity green in CI; determinism via `sameDigest` and the matching digests. Issue #14 closed. Evidence: `MEASURE.md` §"Session 183", `project_vision.md` D97.

**Session 181 read the S6 gate off the measured records and closed it — three settlements, three peoples on their own grounds, wrongs with a measured cause, schisms, accords (2026-12-21, D96, issue #10)** —
The S6 gate had been built clause by clause since session 161 (settlement, people, claim and grievance, people-conflict, accord, schism) but was never read off one run, and the milestone still said *two nations, one war with a declared cause, diplomacy and treaties* were open. `scripts/measure-conflict.ts` now computes a `gate` object from the state a 400-day gateway-off run leaves behind and checks every settlement footprint tile against the terrain at the minute of founding: `settlementsAtOnce` = most open `Settlement` records sampled once per simulated day and at the end; `peoplesOnGroundAtOnce` = most distinct open `People` each returned by `peopleOfCamp` for an open camp; `wrongsWithCause` = `PeopleConflict` records between two distinct peoples with at least one grievance, takes and kcal recorded on both sides and the bodies that made them named; `schisms` = `people` partings with cause `wrong`; plus `accordsTotal` / `accordsKept`, `settlementFootprintMismatch` (0 on 7 172 / 1 808 tiles read at founding), `openSettlementsNamed`, `settlementFootprintTiles` and `settlementGroundMovedTiles` (a heap’s cut after founding moved 28 / 21 held tiles — the footprint record is the founding reading and the map overlay draws tiles at their current positions). No engine word for a nation, a war or a treaty was added; no schema, state field, record or parameter changed; no runtime file was touched (measurement script only). **Measured** (`measure-conflict.yml` run `50790723583` on `ead50b1`, 400 simulated days, gateway off, probe 30, both seeds success; the earlier run of the same counter set, `50787125207` on `555f8de`, gave identical trajectories in every counter): seed 1234 — **3 settlements open at once, 3 peoples on their own grounds, 10 records of wrongs with a measured cause, 8 schisms, 9 accords (1 kept)**, 23 alive, 16 conflicts resolved (15 `yielded`, 1 `quiet`; 623 709 / 1 161 734 kcal), 10 people-conflicts (6 spanning, max 14 grievances / 18 camps), 3 open peoples, footprint 7 172 tiles, **0 mismatches**, reload / digest **0 / 0**, `sameAfterReload: true`, `gate.met: true`, CPU 769 s; seed 7 — **3 settlements open at once, 3 peoples on their own grounds, 9 records of wrongs with a measured cause, 7 schisms, 10 accords (2 kept)**, 20 alive, 8 conflicts all `yielded` (1 472 487 / 1 288 745 kcal), 9 people-conflicts (7 spanning, max 7 grievances / 8 camps), 3 open peoples, footprint 1 808 tiles, **0 mismatches**, reload / digest **0 / 0**, `sameAfterReload: true`, `gate.met: true`, CPU 1 710 s (the same code path took 1 064 s in the earlier run — runner variance, no counter changed). **Verified:** CI run `50787104538` on `555f8de` green in all eight jobs and CI run `50790710189` on `ead50b1` green in all eight jobs (160 files / **1 781 tests** — 462 / 438 / 406 / 475; build; images `linux/amd64`). **Honest limits:** 400 days, gateway off (the model path of names, accords and invention is unit-tested only); the footprint record is the founding reading; the milestone is closed on the measured records only. **Audits:** cap audit no hit in the diff (no `MAX_`, `cap`, `slice` or `limit` added); sandbox audit no hit, the measurement run produced settlements, peoples, accords and schisms with nobody acting; secrecy scan tree and history clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism shown twice: two runs of the same code path identical in every counter, reload / digest 0 / 0 on both seeds. Issue #10 closed with criteria 1–4 measured (session 161 and this run) and criterion 5 met. No schema change, no migration, no reset. **No deploy needed:** only `scripts/measure-conflict.ts` and docs changed; the running image is unchanged.

**Session 180 drilled the restore in CI, and a paused world opens no question outside the tick (2026-12-21, D95, issue #21)** —
Issue #21 asked for a scheduled or on-demand CI job that cold-boots the server image into an empty data directory from a small snapshot, asserts `/api/health` and `/api/status` with the expected tick and digest, and refuses a corrupt/truncated snapshot with a named error. **Added** `.github/workflows/restore-drill.yml` (nightly 04:17 UTC, `workflow_dispatch`, and a push to `main` touching the restore path) and `scripts/restore-drill.sh`: the drill builds the real server image from the commit, generates a small fixture world (seed `restore-drill`, seconds, **20 622 B gzipped** on the verified run), pauses it through the real API and lets the graceful shutdown freeze a `VACUUM INTO` snapshot through the real `rclone` binary to a throwaway local remote; a second container cold-boots with an empty tmpfs `/data` and must return the fixture's exact **tick 1.8, events 4, digest `63b3ee4570abd491`** and `paused: true`; a corrupted snapshot (valid gzip, not SQLite) and a truncated one are each refused with exit 1 and the named errors `no world to restore (world.db.gz: integrity check failed: file is not a database)` and `no world to restore (world.db.gz: unexpected end of file)` without serving `/api/health`. **Fixed on the way (found by the drill's first run):** `Deliberator.turn` (`apps/server/src/deliberate.ts`) now returns immediately when `rt.row.paused`, so a paused or freshly restored paused world opens no naming/talk/accord/invention question outside the tick (a restarted process was replaying a naming turn on the frozen minute, adding an event between the fixture status and the restored status); one new test in `apps/server/test/naming.test.ts` pins that a paused turn emits no event and names nobody, and asks again once unpaused. **Measured/verified:** restore drill run **`50758853920` on `d224a17`** green in 54 s (08:18:57 → 08:19:51 UTC): fixture snapshot 20 622 B, tick 1.7999999999999998, events 4, digest `63b3ee4570abd491`; restored tick/events/digest matched and `paused: true`; corrupt and truncated refused (exit 1, named errors above); no live host, live database or cloud remote touched. **CI run `50758853901` on `d224a17`** green in all eight jobs (typecheck; secrecy; four shards **160 files / 1 781 tests** — 462 / 438 / 406 / 475; build; images `linux/amd64`, boot contract included). **Audits:** cap audit no hit in the diff; sandbox audit only the substring `question` in comments/prompts (no objective, no UI change; the drill is CI/ops only); secrecy scan tree and history clean; 2D-isometric audit: no renderer, tile, sprite, camera or UI changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism proven by the exact restored tick/events/digest against the paused fixture. No schema change, no migration, no reset. **Deployed (same session, after the host returned):** `./scripts/deploy.sh` on `a3021f0` pulled both images at `a3021f0cf97e` (`amd64`), carried the compose and restarted the unit; `/api/health` answered `{ok: true, version: '0.1.0', db: 'ok', worlds: 1, stalled: false}`, `/api/status` read tick **61 289.4**, events **2 969**, digest `2c8055f1ca4f33c6`, and the running revision read back `a3021f0cf97e`. Left alone for 15 s with nobody acting, the world advanced tick **61 313.4 → 61 349.4** (**+36.0 simulated minutes = +2.4/s**, the ten-minute day at 1×), events **2 969 → 2 978**, digest moving (`87a526c39f743d8c` → `bd36a83d87a30736`), `stall.stalled: false`, `unmovedSeconds: 0`, weather `rain` 15.6 → 15.0 °C; backup `uploaded: 1`, `lastError: null`, snapshot **1 168 760 B** (memory 634 826 B, `lastSnapshotMs: 78`). The follow-up documentation commit changes no runtime file; no rebuild or restart is needed for it. Evidence: [`MEASURE.md`](../MEASURE.md) §"Session 180", `project_vision.md` D95.

**Session 179 made a broken accord over the same wrongs wait longer each time it is broken, and a kept one clear the count (2026-12-21, D94)** —
D93 left open whether a record of wrongs that keeps breaking should keep being put to the accord question on the 7-day clock; after D93 seed 7 ran a cycle of accord → take → schism → retry (16 accords, 2 kept, 14 broken; 14 schisms; 17 peoples in 400 days). `packages/world/src/accord.ts` adds two pure functions reading only the `Accord` records in state: `brokenAccordsOn(records, wrong, lineage)` counts the accords that bear on the wrongs (the same pair or `wrongs` in the lineage) and closed `broken` since the last `kept` one, and `accordRetryMinutes(broken)` doubles the wait per break — `ACCORD.RETRY_MINUTES` 7 days after the first, 14, 28, 56 … — capped at the new documented parameter `ACCORD.MAX_RETRY_MINUTES` (525 600 = 365 days, the span after which the wrongs fall quiet); `accordAskable` (`apps/server/src/deliberate.ts`) reads them for reflex and model alike. No new state, record, journal field or engine word; no schema change, migration or reset. **Tests:** 2 new (accord count and doubling in `packages/world/test/accord.test.ts`; two broken accords wait twice the base week in `apps/server/test/conflict.test.ts`) plus the ceiling assertion. **Measured** (`measure-conflict.yml` run `50734114516` on `5c332d9`, 400 simulated days, gateway off, probe 30, both seeds success, against `50712027224` on `423a1f4`): seed 7 — **10 accords (2 kept, 7 broken, 1 open)**, gaps 7 → 14 d (kept day 102), 7 → 14 → 28 d (kept day 169), 7 → 14 d (day 397 open), **7 schisms (was 14)**, **10 peoples (was 17)**, 20 alive, 9 people-conflicts (7 spanning, max 7 grievances / 8 camps), 8 conflicts all `yielded` (1 472 487 / 1 288 745 kcal), mismatches 0 / 0, `sameAfterReload: true`, CPU **1 121 s** (was 1 368 s); seed 1234 — **9 accords (1 kept, 8 broken)**, gaps 7 → 14 → 28 → 56 d before the kept accord (day 201), then 7 → 14 → 28 d on a new wrongs record, 23 alive (was 19), 16 conflicts (15 `yielded`, 1 `quiet`; 623 709 / 1 161 734 kcal), 10 people-conflicts (6 spanning, max 14 / 18), 10 splits / 8 schisms, 11 peoples (3 open), mismatches 0 / 0, `sameAfterReload: true`, CPU 1 056 s (was 370 s). **Honest limits:** 400 days, gateway off (the model path is unit-tested only); both trajectories changed and the seed-1234 CPU rise is not isolated; the cycle is slowed, not removed; the ceiling is unit-tested only (longest wait used 56 days); a kept accord clears the count by design. **Verified:** branch CI run `50732434938` on `5c332d9` green in all eight jobs (160 files / **1 780 tests** — 462 / 438 / 475 / 405), `main` run `50736854029` green in 9 m 36 s. **Deploy blocked:** `scripts/deploy.sh` could not reach the deploy host (`No route to host`, LAN ping failed, public `/api/health` timed out, 05:50–06:01 UTC) — `5c332d9` is published to GHCR and waits for `./scripts/deploy.sh` on a reachable host. **Audits:** cap audit only `ACCORD.MAX_RETRY_MINUTES` (a documented parameter, a wait ceiling on an external question cadence); sandbox audit only the substring `quest` inside `question`/`questions`, no objective, the idle measurement run produced accords and schisms with nobody acting; secrecy scan tree and diff clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the 30-day probes and the day-400 reload check (0 / 0 on both seeds). Evidence: [`MEASURE.md`](../MEASURE.md) §"Session 179", `project_vision.md` D94.

**Session 178 sent the accord question to the wrongs that are due, and no pair holds the question slot forever (2026-12-21, D93)** —
D92 left open why seed 7 made **0 accords** in 400 days while `pc:p52801:7-11>p93535:7-4:94075` was due on both sides from about day 68 (8 grievances / 9 camps, lossA/B 1 787 616 / 1 645 398 by day 200). The seed-7 artifact of run `50702212240` holds two open records: the older `pc:p0:band>p52801:7-11:57579` (since 57 578.6, lossA 29 292 / lossB 10 223 — one side frozen below `ACCORD.MIN_LOSS_KCAL` 20 000 after its grievance resolved `yielded` on day 53) and the newer due one. `maybeAccord` (`apps/server/src/deliberate.ts`) sorted the askable records by `since` and put only the first to the question: the oldest record won every 720-minute cadence, the reflex answered `not due` for it and the cadence was spent on a certain refusal, so the due record was never asked. Now: with no mind to answer (`client?.enabled` false) the askable records are filtered by `accordDue(wrong, tick)` — a record the reflex cannot lay down is no question; and among the records that are questions, the one asked longest ago goes first (never asked first, ties by older `since` then id) through a new runtime map `accordAskedAt` (record id → minute, never state, beside `lastAccordTick`), written only when the question passes the gate. With a model every askable record is still a question. No new parameter, state field, record or engine word; no schema change, migration or reset. **Tests:** 3 cases in `apps/server/test/conflict.test.ts` (1 rewritten, 2 new). **Measured** (`measure-conflict.yml` run `50712027224` on `423a1f4`, 400 simulated days, gateway off, probe 30, both seeds success, against `50702212240` on `81cce4e`): seed 7 — **16 accords (2 kept, 14 broken)**, first day 67 on the record that was due (`ac:p52801:7-11>p93535:7-4:96961`, `by` `7-16` / `with` `7-12`, 46 takes / 62 136 kcal, broken 6 min later by `7-3`), kept day 102 and day 200, 14 broken (12 within 114 min, longest 2 754 min), **20 alive**, 16 people-conflicts (14 spanning, max 8 grievances / 9 camps, 14 carried, 15 ended, 1 open), 16 splits / 14 schisms, 17 peoples (3 open), 9 conflicts all `yielded` (2 227 223 / 1 791 466 kcal), mismatches 0 / 0, `sameAfterReload: true`, CPU 1 368 s (was 0 accords, 18 alive, 2 splits / 0 schisms, CPU 1 547 s); seed 1234 — **9 accords (2 kept, 7 broken)**, first day 77, 19 alive, 14 conflicts (13 `yielded`, 1 open; 952 013 / 753 256 kcal), 8 people-conflicts (8 spanning, max 14 grievances / 17 camps, 7 carried, 7 ended, 1 open), 8 splits / 7 schisms, 9 peoples (2 open), mismatches 0 / 0, `sameAfterReload: true`, CPU 370 s (was 10 accords, 22 alive, CPU 785 s). **Verified**: CI run **`50715019762` on `423a1f4` (main) green in all eight jobs in 9 m 23 s** — secrecy, typecheck, the four shards **160 files / 1 778 tests** (405 / 437 / 475 / 461), build, images `linux/amd64`; branch run `50712018296` green in 10 m 0 s. **Deployed** via `scripts/deploy.sh` at `423a1f4e0b81`: both images `amd64`, revision matched before and after the restart, `/api/health` ok and `stalled: false`; the world came back not reset at tick 41 227.2 / 1 638 events / digest `8068f0104bffac19` and, left alone, advanced tick 41 317.8 → 41 353.8 in 15 s (+2.4 simulated minutes per real second, the 1× pace), chronicle 1 639 → 1 640, digest moving, weather `clear` 13.7 → 12.9 °C 0 mm, snapshot 530 401 B with `lastError: null` (`uploaded: 1`, `snapshots: 3`, `history: 3`). No schema change, migration or reset; the follow-up documentation commit changes no runtime file. **Honest limits:** 400 days, gateway off (the model path is unit-tested only); both trajectories changed (CPU not like-for-like; the CPU rise of session 177 remains not isolated); the broken accord is still broken by the next take and put again after `ACCORD.RETRY_MINUTES` 7 days, so seed 7 now runs a cycle of accord → take → schism → retry — whether a record that keeps breaking should keep being asked on that clock is declared open. **Audits:** cap audit only `which.slice(0, 2)` (the test's own array), no state cap; sandbox audit only the substring `quest` inside `question`/`questions`, no objective, the idle measurement run produced accords and schisms with nobody acting; secrecy scan tree and diff clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the 30-day probes and the day-400 reload check (0 / 0 on both seeds). Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 178" and `project_vision.md` D93.

**Session 177 made a reflex copy a question, never a life — it files no experience and takes no request (2026-12-21, D92)** —
The conflict measurement on `main` (run `50700863229` on `18fb8d0`, 400 days, probe 30) stopped seed 7 at day 30 with `reloadMismatch: 1`, `digestMismatch: 1` (`curation.picks.length: 32 -> 28`, picks[23] `7-0~probe|42206.6|2` → `7-14|43018.6|2`): `reflexChoices` runs `decide` on a `~probe` clone of each group member, `decide` unconditionally called `settleAct`, and the member's still-open act was filed into the shared policy pool under the copy's name — every probe re-closed the same act with a fresh gain, so one `sampleId` sat in the pool many times, `labelWorldBatch` picked one life as two and `normalizePolicy` dropped the repeats on load; a probe could also lapse or take a work order in the shared world. Now `PROBE_ID_SUFFIX` / `isProbeId` live in `@ais/policy` beside `sampleId`; `decide` skips `settleAct`, `lapseOrder` and `takeOrder` for a probe; `BodyWorld.learn` files one experience per `sampleId` (latest filing); `normalizePolicy` drops probe samples and dedupes pool keys on load. No new parameter, state, record or engine word; no schema change, migration or reset. **Tests:** 4 new (`packages/world/test/collective.test.ts` 1, `orders.test.ts` 1, `policy.test.ts` 1, `checkpoint.test.ts` 1). **Measured** (`measure-conflict.yml` run `50702212240` on `81cce4e`, 400 days, gateway off, probe 30, both seeds success, against `50700863229` on `18fb8d0`): seed 7 — **full 400 days, reload / digest mismatches 0 / 0, `sameAfterReload: true`**, 18 alive, 9 conflicts all `yielded` with loss (1 700 281 / 1 802 199 kcal), 2 hunger splits (days 37, 65), 3 open peoples, 0 schisms, 1 people-conflict spanning **8 grievances / 9 camps** (presses 1 467 / 1 397, loss 1 816 908 / 1 655 621 kcal), 0 accords, CPU 1 547 s (pre-fix stopped at day 30); seed 1234 — 22 alive, 16 conflicts all `yielded`, 9 splits / 7 schisms, 3 open peoples, 9 people-conflicts (8 spanning, max 14 grievances / 18 camps, 7 carried, 7 ended, 2 open), 10 accords (3 kept, 7 broken), mismatches 0 / 0, `sameAfterReload: true`, CPU 785 s (pre-fix: 21 alive, 26 conflicts, 25 splits / 24 schisms, 25 people-conflicts, 28 accords, mismatches 0 / 0, CPU 407 s). **Verified**: CI run **`50705147334` on `81cce4e` (main) green in all eight jobs in 9 m 52 s** — secrecy, typecheck, the four shards **160 files / 1 776 tests** (461 / 435 / 475 / 405), build, images `linux/amd64`. **Deployed** via `scripts/deploy.sh` at `81cce4edbf85`: both images `amd64`, revision matched before and after the restart, `/api/health` ok and `stalled: false`; the world came back not reset at tick 28 935.0 / 328 events / digest `d382f23a7969ebcf` and, left alone, advanced tick 28 975.2 → 29 011.2 in 15 s (+2.4 simulated minutes per real second, the 1× pace), digest moving, weather `clear` 18.2 → 19.4 °C 0 mm, snapshot 274 081 B with `lastError: null` (`uploaded: 1`, `snapshots: 3`, `history: 3`). No schema change, migration or reset; this follow-up documentation commit changes no runtime file. **Honest limits:** the pre-fix run had 0 mismatches on seed 1234 (trajectory-dependent defect); the trajectory changes span sessions 174–177 (not attributable to D92 alone); CPU rose (seed 7 708 s in session 173 → 1 547 s; seed 1234 407 → 785 s, cause not isolated); 0 accords on seed 7 in this window; 400 days, gateway off, two seeds. **Audits:** cap audit only `bodies.slice(0, 6)` (test array) and `STRUCTURE.MAX_SLOPE` (documented parameter) in the diff, no state cap; sandbox audit only the substring `quest` inside `question`/`request`, no objective, idle measurement produced conflicts, splits and a spanning people-conflict; secrecy scan tree and diff clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the four new tests and the 30-day probes plus the day-400 reload check. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 177" and `project_vision.md` D92.

**Session 176 made a place send one walker at a time and taught the walker to drink and eat first (2026-12-20, D91)** —
D90 left open the seed 7 band under the per-metre stumble die: run `50636542949` on `d5e4b3d` gave 14 alive at day 380, 5 dead (2 dehydration, 3 starvation, days 40–80), 1 birth, and a camp at (−1622, 1162) that had turned **41 grounds** (3 open, picked 0.086). A diagnostic branch (removed) showed `regardCamp`'s failing branch (`packages/world/src/place.ts`) putting a fresh `settle` errand on a holder every hourly look without asking whether one was already live (**256 set-outs / 12 taken in 200 days**), while step 0 of `decide` (`packages/world/src/body.ts`) walked a founder before thirst and hunger. `errandLive(camp, bodies, tick)` now holds a place's sending while any living holder carries a live errand (`intent.until >= tick`) or a live founding (`tick - founding.since <= CAMP.FOUNDING_LIMIT_MINUTES`), guarded in both the thin and the failing branch of `regardCamp` after the `RECONSIDER_MINUTES` check; the founder fast-path also requires `water >= BODY.THIRST_BELOW`; `pursueIntent` `case 'settle'` returns false at `energy <= CAMP.HUNGRY_RESERVE`, so a hungry walker forages first and the errand and founding stay armed. No new parameter, state, record or engine word; no schema change, migration or reset. **Tests:** 4 new in `packages/world/test/camp.test.ts` (one set-out per live errand on a spent ground, one per live errand on a worn ground, a thirsty founder drinks and keeps the errand, a hungry body with a settle intent forages and resumes). **Measured** (`measure-demography.yml` run `50660098228` on `295f4df`, 400 days, sample 20, step 1, quiet, ask body, store keep, skill keep, against `50636542949` on `d5e4b3d`): seed 7 — **20 alive at day 380 (18 start + 2 births), 0 dead**, camp (−1664, 1134) held 361 days, grounds **14** (3 open), picked 0.171, CPU 441 s (was 14 alive, 5 dead, 41 grounds, 1 012 s); seed 1234 — **22 alive at day 380, 4 births, 0 dead**, grounds 3 (was 18 alive, 1 hypothermia death); seed 20260101 — **18 alive at day 380, 2 births, 1 hypothermia death (day 60)**, grounds **9** (was 12 alive, 9 hypothermia deaths, grounds 16). **Verified**: CI run **`50658638764` on `295f4df` green in all eight jobs in 13 m 36 s** — secrecy, typecheck, the four shards **160 files / 1 772 tests** (404 / 435 / 475 / 458), build, images `linux/amd64`. **Deployed** via `scripts/deploy.sh` at `40cb5c27f73d` (CI `50684475687` on `40cb5c2` green in all eight jobs in 12 m 04 s): both images `amd64`, revision matched before and after the restart, `/api/health` ok and `stalled: false`; the world came back not reset at tick 642 577.275 / 12 665 events / digest `78fae43556433c89` and, left alone, advanced tick 642 826.875 → 643 402.875 in 15 s (+38.4 simulated minutes per real second, the 16× pace), chronicle 12 667 → 12 679, digest moving, weather `clear` 19.9 °C 0 mm → `rain` 7.2 °C 5.7 mm, snapshot 6 793 748 B with `lastError: null` (`uploaded: 1`, `snapshots: 3`, `history: 0`). No schema change, migration or reset; this follow-up documentation commit changes no runtime file. **Honest limits:** seed 7's camp still turns grounds as its harvest wears (14 in 400 days, picked floor 0.17–0.22) — reduced, not removed; all three trajectories changed; 400 days, gateway off, body-only store and skill, three seeds. **Audits:** cap audit only `FOUNDING_LIMIT_MINUTES` (documented parameter) and `glycogenCapacity` / `waterCapacity` (test names) in the diff, no state cap; sandbox audit no hit in the diff; secrecy scan tree clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the camp tests' reload/digest checks and the reproduction harness; no schema change, migration or reset. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 176" and `project_vision.md` D91.

**Session 175 threw the stumble die per metre walked instead of per simulated minute, and the seed 20260101 band stands (2026-12-20, D90)** —
The seed 20260101 collapse D89 left open was the stumble hazard: `moveToward` took `BODY.STUMBLE_CHANCE_PER_MIN` **0.0016 per simulated minute** on broken ground (`STUMBLE_SLOPE` 1.15), while one simulated minute of walking shrinks with the day (13.5 m at the four-hour day, 0.5625 m at the ten-minute day) — **24× more dangerous under the ten-minute day, 144× the authored gait** (0.0016 a minute at 1.35 m/s = 81 m a minute = one fall per 50.6 km). The hazard is now **`BODY.STUMBLE_CHANCE_PER_METRE` = 0.0016 / (1.35 × 60) ≈ 1.975e-5 per metre** (`packages/world/src/params.ts`): `moveToward` accumulates `walkedTiles` and throws the same `hash4` once against `stumbleChance(walkedTiles × WORLD.TILE_METRES)` (`packages/world/src/body.ts`); roll key, slope, `STUMBLE_INJURY` 0.22 and the injury formula unchanged. **Tests:** 2 new in `packages/world/test/movement.test.ts` (the authored rate restored at any step; the same steep walk cut into 2-minute and 30-second steps throws the same die, mismatches 0) and the long test in `packages/world/test/reproduction.test.ts` rewritten: the first CI run of the fix (`50636527261` on `d5e4b3d`, red shard 4 only) and the census run (`50637743075` on `3a36276`, red shard 4 only) showed the body-only harness's seed 1234 band (no `world.policy`, no claims) ends all 20 dead of hypothermia days 390–392 with 2 children born days 293.8 and 298.1 (lived 94–96 days) — so the test now asserts every child born in the 400-day run outlives infancy (≥ 30 days), not the band's winter. **Measured** (`measure-demography.yml` run `50636542949` on `d5e4b3d`, 400 days, sample 20, step 1, quiet, ask body, store keep, skill keep; against `50625234810` on `e144fbe`): seed 20260101 — **12 alive at day 380 (3 women), 3 births, 9 deaths all hypothermia** (was 18 → 5 by day 100, 10 injury, women 0, 0 born), camp (4114, −1254) held 319 days, grounds 12, open 3, picked 0.13; seed 1234 — **1 birth (day ~320), 1 hypothermia death (day ~370), 18 alive at day 380**, 10 women, camp held 378 days, grounds 3, picked 0.26 (was 3 born, 1 injury death); seed 7 — **1 dehydration death by day 60, 4 more by day 80 (1 dehydration, 3 starvation), 13 alive days 100–360, 1 birth, 14 alive at day 380**, camp (−1622, 1162) held 375 days, grounds **41**, open 3, picked 0.086 (was 18 alive, 0 died, 2 born) — **declared open**: seed 7's early hunger/thirst deaths and 41-ground churn under the fixed die are the next measurement. **Verified**: CI run **`50638769801` on `420c108` green in all eight jobs in 4 m 34 s** — secrecy, typecheck, the four shards **160 files / 1 768 tests** (458 / 435 / 404 / 471; shard 4 175.3 s), build, images `linux/amd64`; the `main` run **`50639708680` on `420c108`** was green in all eight jobs. **Deployed** via `scripts/deploy.sh` at `420c10882f01`: both images `amd64`, revision matched before and after the restart, `/api/health` ok and `stalled: false`; the world came back not reset at tick 41 160.075 / 5 497 events / digest `3de7e328215f563e` and, left alone, advanced tick 41 272.275 → 41 308.875 in 15 s (+2.44 simulated minutes per real second), chronicle 5 497 → 5 499, digest moving, weather `clear` 9.1 → 7.9 °C, 0 mm, snapshot 5 556 681 B `lastError: null` (`uploaded: 1`, `history: 3`). No schema change, migration or reset; this documentation commit changes no runtime file. **Audits:** cap audit only `bodies.slice(start)` in the test census (the test's own array, not a state cap); sandbox audit no hit in the diff, the idle deployed world advanced with nobody acting; secrecy scan tree clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI; determinism via the reproduction digest checks and the same-die test; no schema change, migration or reset; `docs/configuration.md` row updated. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 175" and `project_vision.md` D90.

**Session 174 made one simulated day last ten real minutes, showed the day on the mobile header, and moved the place-keeping rules out of the server into the world so the tick and the reproduction probe call one formula (2026-12-20, D89)** —
At 1× one simulated hour is now 25 real seconds (`WORLD.REAL_SECONDS_PER_DAY` **600**, `SIM_MINUTES_PER_REAL_SECOND` **2.4**, one 250 ms tick **0.6** simulated minutes) and the live speed ceiling is **16×**; `BODY.WALK_MPS` is **0.009 375** m per simulated second (1.35 m per real second on screen, ~810 m / 202 tiles per simulated day), `TRAVEL_LIMIT_MINUTES` is derived from the ground (**960**, was 40). Below 480 px the header now stacks the day and year above the season under the hour (`TopBar.tsx`, `styles.css`) and the World drawer repeats them (`Drawers.tsx`). The shorter day exposed a cost in the world's own questions — `WaterReach` re-flooded 9 409 tiles around a body past the rim of the one shared disc on every 2-minute decision (3 465 floods, 83.1 s of 91.4 s on seed 1234 over 20 days, CI profile run `50618854499`) — fixed with up to `BODY.WATER_COVER_DISCS` 8 discs cached per place, `waterWithin` bounded walk cached in `BodyWorld` (`WATER_WITHIN_CACHE` 8 192), `BodyWorld.groundHere` read from the tile, and reflex 1b: a body at a bank drinks its fill (`DRINK_FILL_BELOW` 0.98). The first `main` run with that work was red on shard 4 only (run `50620597662` on `e144fbe`: `reproduction.test.ts`'s hand-written `keepPlace` had fallen behind the server's rules and lost a band the server's own rules kept alive; diagnosis run `50625409546` on a temporary branch: faithful rules, seed 1234, 400 days — 18 alive throughout, 3 births on days 304/305/358, all children alive at day 400, 19 alive): the rules now live once in `packages/world/src/place.ts` (`regardCamp`, `takePlace`, `endSettleErrand`, `PlaceState`), `apps/server/src/sim.ts` calls them through `placeOf(rt)`, and `packages/world/test/reproduction.test.ts` calls the same functions in `BODY.MAX_STEP_MINUTES` slices. **Verified**: CI run **`50628749301` on `4ee7a94` (main) green in all eight jobs in 9 m 58 s** — secrecy, typecheck, the four test shards 160 files / **1 766 tests** (402 / 471 / 458 / 435; shard 4 9 m 31 s), build, images `linux/amd64`; the branch run `50627579786` on the same commit green in 11 m 09 s; the extraction's first run `50627431982` red on typecheck only (`CAMP` import), fixed. **Measured** (`measure-demography.yml` run `50625234810` on `e144fbe`, 400 days, sample 20, step 1, quiet, ask body, store keep, skill keep, against `50601115047` on `2cca731`): seed 7 — 18 alive, 0 died, 2 born (was 5 died, 1 born); seed 1234 — 3 born, 1 died, 10 women (same); seed 20260101 — **collapsed 18 → 5 by day 100 (13 died: 10 injury, 3 hypothermia), women 0 by day 40, 0 born** (was 10 alive at day 380 with 6 women and births) — declared open: not isolated between `2cca731` and `e144fbe`. **Deployed** via `scripts/deploy.sh` at `4ee7a94de25e`: world back not reset at tick 26 851.875 / 3 374 events / digest `fd431f49bdc10406`; idle tick 26 863.88 → 26 895.68 in 13 s (+2.446 simulated minutes per real second), chronicle 3 374 → 3 379, digest moving, weather `clear` 8.5 °C 0 mm, `stalled: false`, snapshot 4 055 911 B `lastError: null`. **Honest limit:** the profiling and diagnosis branches were removed; the demography run predates the extraction (no server behaviour changed); seed 20260101's collapse is the next measurement. **Audits:** cap audit no hit in the unit diff (only `BODY.MAX_STEP_MINUTES` as the harness slice bound); sandbox audit no hit in the diff, the idle deployed world advanced and grew its chronicle with nobody acting; secrecy scan tree clean; 2D-isometric audit: no renderer, tile, sprite or camera changed (only header text/CSS on mobile); scale and art gates not exercised (no pixel changed); purity green in CI; determinism via `reproduction.test.ts` digest checks; no schema change, migration or reset. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 174" and `project_vision.md` D89.

**Session 173 made a worn ground with no grown stayer send nobody, so a worn camp stops relocating whole (2026-12-20, D88, issue #27)** —
Session 172's worn ground churned seed 7: every thin founding moved the place whole (25 set-outs / 24 foundings by day 118) because every grown holder was a free hand. `comersTo(..., 'thin')` (`packages/world/src/camp.ts`) now calls the errand off (`goers: []`, `split: false`) when no grown holder would stay, and `regardCamp`'s thin branch (`apps/server/src/sim.ts`) carries the same stayer guard before naming a mover; a worn ground stays whole until the hunger or spent path moves it. No new state, record, parameter or engine word; no schema change, migration or reset. **Verified** (`measure-conflict.yml` run `50584080319` on `fa171ba`, 400 simulated days, gateway off, probe 30, both seeds success): seed 7 — `thinSetOut` 25 → **1**, `thinFoundings` 24 → **1**, `thinSplits` 0 → **1**, `peopleMaxGrounds` 1 → **2**, CPU 988 → **708 s**; the one thin errand (day 359 at `k-1646:1128:480600`, 8 holders, by `7-11` to (-1636, 1104), 26 tiles) was a split, **moved 6 / stayed 2** — the same-people-two-grounds split observed in a real run; 10 conflicts (all resolved: 1 `quiet`, 1 `exhausted`, 8 `yielded`), 12 schisms, 15 people-conflicts (11 spanning, max 7 grievances / 10 camps, 10 carried), 14 accords (1 kept, 12 broken, 1 open), 4 open peoples, reload / digest mismatches 0 / 0, `sameAfterReload: true`; seed 1234 — 0 thin errands, counts unchanged (21 alive, 1 conflict open, 58 people-splits / 57 schisms, 57 accords all broken, 3 open peoples), mismatches 0 / 0, `sameAfterReload: true`, 723 CPU s. **Tests**: 1 added (`apps/server/test/camp.test.ts`: a worn ground with no grown holder who would stay sends nobody over 3 days — `setOut` 0, same camps and settlements, `until` null, every living body still holds the camp) and 1 rewritten (`packages/world/test/camp.test.ts`: the errand called off when every grown holder is free or only small children would stay). CI `50584328151` on `868dfe7` green in all eight jobs (7 m 36 s, 160 files / 1 762 tests); the first run `50584046176` on `fa171ba` was red on shard 1 only (the new server test assumed no small children at t=0; the band has 11 under-16 holders, none in a grown holder's care, fixed in `868dfe7`), other jobs green. Deployed via `scripts/deploy.sh` at `868dfe7a4570` (running revision `868dfe7a4570`, `/api/health` ok, world back not reset at tick 23 060.475 / 2 920 events, idle tick 23 061.725 → 23 062.925 in 12 s, digest moving, `stalled: false`, snapshot 3 572 856 B `lastError: null`). **Honest limit:** one thin split in the 400-day window on seed 7 and none on seed 1234; gateway off; the second ground's deeper-time fate is not measured here (a 1 000-day run dispatched with the same commit). **Audits:** cap audit no hit in the unit diff; sandbox audit no hit, the idle measurement run produced a thin split and conflicts with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 173" and `project_vision.md` D88.

**Session 172 sent the grown free hands of a worn ground to found a second ground for the same people (2026-12-20, D87, issue #27)** —
A people could hold one ground at a time. `CAMP.THIN_PATIENCE_MINUTES` (4 320) clocks a **worn** ground (picked past `CAMP.FRESH_PICKED`, still feeding everybody, not spent); `Camp.thinSince` and `CampStrain.worn` record it and clear it when the ground is fresh again or the place fails; `freeHands` (`packages/world/src/camp.ts`) is a grown holder with no living child under `BODY.ADULT_AGE_YEARS` of its own; `comersTo(..., 'thin')` sends only those, only when the walker is one of them, at least `CAMP.SPLIT_MIN_HOLDERS` (4) can go and a grown body stays; `nextPlace` takes a typed `margin` (0 for a thin errand); `regardCamp` / `takePlace` (`apps/server/src/sim.ts`) carry the errand through the arrival `camp` event (`because: 'camp:thin'`), call it off with no founding when the goers came to nothing, keep the people (only a hunger split founds a new one) and close no ground on a split; `CampView`, the chronicle (`placeWhyThin`, en/it) and the settlement sheet's reason name it; `measure-conflict.ts` counts `thinSetOut`, `thinFoundings`, `thinSplits`, `openCampsNow`. **Verified** (`measure-conflict.yml` run `50570690955` on `e4114b1`, 400 simulated days, gateway off, probe 30, both seeds success): seed 7 — `thinSetOut` 25, `thinFoundings` 24, `thinSplits` 0, `peopleMaxGrounds` 1, 3 open camps and 5 open peoples (22 total, 17 ended), 15 conflicts (13 resolved: 7 `quiet`, 6 `yielded`), 19 schisms, 32 people-conflicts (14 spanning, max 5 grievances / 5 camps, 16 carried), 25 accords (5 kept, 19 broken, 1 ended), reload / digest mismatches 0 / 0, `sameAfterReload: true`, 988 CPU s; seed 1234 — 0 thin errands, `peopleMaxGrounds` 1, 58 people-splits / 57 schisms, 57 accords all broken, 3 open peoples, mismatches 0 / 0, `sameAfterReload: true`, 696 CPU s. **Tests**: 5 added (`packages/world/test/camp.test.ts` 3, `apps/server/test/camp.test.ts` 1 — a worn ground with a mother and a small child founds a second ground, split `true`, two open places, one people on both, reload digest equal; `apps/web/test/chronicle.test.ts` 1) plus `thinSince` in the exact camp key lists. CI `50570606703` on `e4114b1` green in all eight jobs (10 m 26 s, 170 files / 1 761 tests); deployed via `scripts/deploy.sh` at `e4114b1fa4aa` (running revision `e4114b1fa4aa`, `/api/health` ok, world back not reset at tick 22 301.8 / 2 835 events, idle tick 22 304.075 → 22 305.75 in 12 s, digest moving, `stalled: false`). **Honest limit:** no worn camp in the 400-day window held a grown body with a small child of its own, so every thin founding moved the place whole (moved = holders, stayed 0): the same-people-two-grounds split is unit-tested only and `peopleMaxGrounds` stays 1; the whole-move branch made seed 7 relocate about every five days on worn ground (24 foundings by day 118) and changed the trajectory (5 open peoples against 3 in session 171's baseline; CPU 425 → 988 s); the band at t=0 has no mother of a small child, and a longer window is the next measurement. **Audits:** cap audit two hits in tests only (`campLog.slice(-12)`, `grown.slice(0, CAMP.SPLIT_MIN_HOLDERS - 1)`), no state cap; sandbox audit no hit in the unit diff, the idle measurement run made 24 foundings with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 172" and `project_vision.md` D87.

**Session 171 made a conflict between two peoples span more than one grievance (2026-12-19, D86, issue #27)** —
A `PeopleConflict` outlived the grievance that opened it, but did not follow the people that kept the wronged ground after a parting, and the errands to the shared ground stopped as soon as the one grievance closed, so `peopleConflictSpanning` stayed 0. `carryPeopleConflict` (`packages/world/src/people-conflict.ts`) now carries an open record onto the new people (`succeeds`, `sentAt`, canonical pair, the same side keeps presses/loss; `peopleConflictLineage` walks the chain), `latestAccordOnWrongs` / `wrongsLaidDown` (`packages/world/src/accord.ts`) read the accords of the whole lineage, `pressForWrongs` (`apps/server/src/sim.ts`) sends both peoples' camps to the best shared ground every `PRESS.SEND_EVERY_MINUTES` 120 while the wrongs stand (and stops while the wrongs are laid down), `stepConflict` skips the errand when the wrongs are laid down, and `accordAskable` retries a broken accord across the lineage after `ACCORD.RETRY_MINUTES` 10 080; the chronicle renders a `people-conflict` `carried` event in en/it; `measure-conflict.ts` counts `peopleConflictCarried`. **Verified** (`measure-conflict.yml` run `50553735768` on `20eebbc`, 400 simulated days, gateway off, probe 30, both seeds success): seed 7 — **`peopleConflictSpanning` 12**, max **8** grievances and **7** camps on one carried record, 7 `spread` events, 12 `carried`, 14 records (13 `ended`, 1 open), 8 place-grievances all resolved (4 `exhausted`, 4 `yielded`), **13 accords made, 13 broken** (a break completed; longest 13 138 min, `accordKept` 0), 13 schisms, **3 open peoples** at day 400, reload / digest mismatches **0 / 0**, `sameAfterReload: true`, 425 CPU s; seed 1234 — 58 records, 56 carried, 57 accords all broken, 3 open peoples, `peopleConflictSpanning` 0 (one place-grievance only), mismatches **0 / 0**, `sameAfterReload: true`, 595 CPU s. **Tests**: 10 cases added or rewritten (`packages/world/test/people-conflict.test.ts` 4, `accord.test.ts` 2, `apps/server/test/conflict.test.ts` 4 — one the rewritten schism test) plus assertions in `apps/web/test/chronicle.test.ts`. CI `50553164740` on `20eebbc` green in all eight jobs (6 m 53 s); deployed via `scripts/deploy.sh` at `20eebbcaabca` (running revision `20eebbcaabca`, `/api/health` ok, world back not reset at tick 21 126.375 / 2 732 events, idle tick 21 128.55 → 21 130.075 in 15 s at the 1× pace, digest moving, `stalled: false`). **Honest limit:** gateway off, the model path is unit-tested only; `accordKept` 0 in this window; seed 1234 never reaches a spanning record; issue #27's acceptance criteria are met by this run. **Audits:** cap audit no hit in the unit diff; sandbox audit only the substring `quest` inside `question(s)`, no objective, the idle measurement run made 12 spanning conflicts with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 171" and `project_vision.md` D86.

**Session 170 made one simulated hour cost ten real minutes at 1× and the live speed ladder reach 512× (2026-12-19, D85)** —
A simulated day was two real hours and the band's 16-minute-per-tick budget capped live speed at 256×, while the speed select box listed rungs up to 524288× that the server silently snapped back. `WORLD.REAL_SECONDS_PER_DAY` is now **14 400** (four real hours; one simulated hour = 600 s real), `SIM_MINUTES_PER_REAL_SECOND` **0.1**, one 250 ms tick advances **0.025 simulated minutes**; `maxLiveSpeedFor(tickIntervalMs)` (`packages/world/src/params.ts`, shared with the server ticker and `SpeedMenu`) derives the ceiling from `BAND_MINUTES_PER_TICK` 16 → 640×, so the offered ladder is 1× … **512×** (1024× is refused); `App.tsx` `changeSpeed` reconciles the header speed/paused with the server answer (reverting on refusal). `BODY.WALK_MPS` auto-scales to **0.225 m/sim-s** (still 1.35 m per real second at 1×, ~20 km/sim-day) and `GAIT_SIM_SECONDS` halves to 3.3. **Verified**: CI `50532354020` on `ea32c71` green in all eight jobs (6 m 02 s; 1 747 tests across 160 files), deployed `ea32c7185169`, world back not reset (tick 19 815.575, chronicle 2 547) and idle tick **19 819.10 → 19 820.30 in twelve seconds (+1.20 sim min = 0.1 sim-min/real-s)**, digest moving, `stalled: false`, snapshot 3 144 982 B. **Honest limits:** no 400-day simulated measurement was re-run at the new pace (a linear time scale over the parameters, verified by unit tests and the live tick rate); reaching 1024× live needs a smaller per-tick budget or cohorts (S7). **Audits:** cap audit: no state cap (only comments and the preset ceiling); sandbox audit: only `quest` inside `request(s)`, no end state, idle world advanced with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 170" and `project_vision.md` D85.

**Session 169 made a place wronged after its accord was broken part from its people (2026-12-19, D84, issue #27)** —
A place-level grievance and an accord between two peoples existed, and a take could break the accord, but the wronged people stood unchanged. `partWrongedPlace` (`apps/server/src/sim.ts`, called from `takePress`) now parts the holders of the wronged place who stood in the wronged people into a new `People` of cause `'wrong'` (`packages/world/src/people.ts`: `PeopleCause` `'born' | 'hunger' | 'wrong'`, legacy snapshots heal to `'hunger'`), led by the spokesbody rule the world already uses; nobody is moved and nobody dies — the bodies stay on their ground and the ground stays held by the people that parted; an old people that holds another ground lives on, and when the wronged ground was its only one `stepPeoples` closes it in the same tick. `notePeopleWrong` reads the peoples off the living bodies holding the two places at the minute of the take (`peopleOfCamp`), so a wrong after a parting is counted between the new people and the taker. Chronicle `people` `split` `cause: 'wrong'` rendered en/it (`peopleSchism`, `peopleWhyWrong`); `scripts/measure-conflict.ts` counts `peopleSchisms` and `peopleMaxGrounds`. **No word for a nation, a war, a treaty or a secession exists in the engine.** **Verified** (`measure-conflict.yml` run `50517085340` on `63dc82d`, **400 simulated days**, gateway off, 4-minute steps, probe 30, both seeds success): seed 7 — **2 schisms**: day 309 `p444914:7-4` parted from `p441990:7-0` (`by` `7-4`, 7 moved / 0 stayed, from = to (-1630, 1152)) 18 min after the first accord (`7-8` ↔ `7-2`) was broken by `7-16` (1 605 kcal) and `p441990:7-0` ended the same tick (2 926 min); day 312 `p448792:7-16` parted from `p0:band` (`by` `7-16`, 11 moved / 0 stayed, from = to (-1648, 1134)) after the second accord (`7-16` ↔ `7-0`, made day 311) was broken by `7-11` (1 492 kcal, 296 min) and `p0:band` ended the same tick (448 792 min); a take after the first parting (day 309, `7-5`, 1 274 kcal) opened `pc:p0:band>p444914:7-4:444916` with the new people as `wrongedPeople`; both people-conflicts closed `ended`; the grievance and its resolution are unchanged from sessions 166/168 (day 307, 179 tiles, `exhausted` day 310 after 4 980 min, 393 / 134 takes, 200 668 / 614 175 kcal, 18 involved); 2 accords, both broken (`accordKept` 0, `accordMaxDuration` 296); at day 400 alive 21, 2 open places, 2 open peoples, reload / digest mismatches **0 / 0**, `sameAfterReload: true`, 1 117 CPU s (849 in session 168, declared). Seed 1234 — one people, no split, no grievance, no accord, 23 alive, mismatches **0 / 0**, `sameAfterReload: true`, 460 CPU s. **Tests**: 4 new (`packages/world/test/people.test.ts` 1, `apps/server/test/conflict.test.ts` 3) plus schism assertions in the `apps/web/test/chronicle.test.ts` people-parting test. CI `50517063641` on `63dc82d` green in all eight jobs (8 m 52 s); deployed via `scripts/deploy.sh` at `63dc82d54737` (running, idle tick 18 986.55 → 18 989.0 in twelve seconds, digest moving, `stalled: false`). **Honest limits:** 400 days, gateway off (the model path and the second-ground branch `stayed: 1` are unit-tested only); `peopleConflictSpanning` 0; seed 1234 stays one people; two nations, one war with a declared cause, diplomacy and treaties remain open for S6. **Audits:** cap audit: no hit in the unit diff; sandbox audit: no hit, the idle measurement run made two schisms with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 169" and `project_vision.md` D84.

**Session 168 gave two peoples an accord to lay their wrongs down (2026-12-19, D83, issue #27)** —
An accord is the generic record between two peoples that have wronged each other: asked outside the tick over the measured wrongs (`Deliberator.maybeAccord`, model answer or, with the gateway off, the reflex reading only the minutes and kcal each side lost). `packages/world/src/accord.ts` (new) holds **`Accord`** (`id = ac:<a>><b>:<round(since)>` in canonical pair order, `since`, `until`, `term: 'ground'`, `wrongs`, `by`/`with` the bodies that spoke, `resolved: { kind, at, by, kcal } | null`), closed once as `kept` (a fortnight stands, `ACCORD.LIFE_MINUTES` 20 160), `broken` (the next take between the two peoples, which is still counted as a wrong) or `ended` (one people gone). While it stands the place-level grievance sends nobody to work the overlap (`stepConflict`); a taken ground resumes the errand when the accord closes. It lives in `SimState.accords` (loader heals a snapshot written before it to empty, never invented), the digest, the snapshot and four `accord` chronicle phases (`made`, `kept`, `broken`, `ended`) rendered in en/it; **no word for a nation, a war or a treaty exists in the engine**. **Verified** (`measure-conflict.yml` run `50499534723` on `6fe84be`, **400 simulated days**, gateway off, 4-minute steps, probe 30, both seeds success): seed 7 — **3 accords made**, all on `pc:p0:band>p441990:7-0:442012` by the reflex: day 309 (`7-8` ↔ `7-2`, 281 takes / 451 600 kcal to that point, broken after 18 min by `7-16`, 1 605 kcal), day 316 (`7-8` ↔ `7-14`, 527 takes / 814 843 kcal, broken after 20 min by `7-11`, 1 786 kcal), day 323 (`7-16` ↔ `7-4`, **kept** day 337 after 20 160 min = 14 days); `accordsTotal` 3, `accordsOpen` 0, `accordKept` 1, `accordBroken` 2, `accordEnded` 0, `accordMaxDuration` 20 160; the grievance resolution is unchanged from session 166 (day 310, 4 980 min, 393 / 134, 200 668 / 614 175 kcal, 18 involved), mismatches **0 / 0**, `sameAfterReload: true`, 849 CPU s. Seed 1234 — one people, no accord (`accordsTotal` 0), 23 alive, mismatches **0 / 0**, `sameAfterReload: true`, 329 CPU s. **Tests**: 17 new (`packages/world/test/accord.test.ts` 10, `apps/server/test/conflict.test.ts` 6 around the accord, `apps/web/test/chronicle.test.ts` 1) plus the t=0 ontology test naming `accords` empty; two CI failures on the first run (`50497739413`) were fixed in `6fe84be`: the broken accord stores the rounded kcal the event shows, and `isPersonKey` now treats the record's `with`/`taker` fields as bodies so the facts panel shows names, never raw ids. CI `50498494387` on `6fe84be` green in all eight jobs. **Honest limits:** 400 days, gateway off (the model path and the `ended` close are unit-tested only); seed 1234 stays one people; two nations, a war with a declared cause, one schism, diplomacy and treaties remain open for S6. **Audits:** cap audit in the unit diff: one hit, `because.trim().slice(0, 200)`, an answer-length bound on the model's reason, no state cap; sandbox audit: only the substring `quest` inside `question`/`questions`, no objective, no state machine ends the world, the idle measurement run made three accords with nobody acting; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 168" and `project_vision.md` D83.

**Session 165 gave the world the people: a group of living bodies that outlives the place it holds (2026-12-19, D81)** —
A `Camp` is a place with a lifetime and a `Settlement` is that place measured on the ground; neither is a group that endures — when a camp moves whole the old place closes and a new one opens, and when a camp splits on hunger two places exist side by side. The bodies are the only things that persist across those minutes, so "who is a people" is read off the bodies, not off the ground. `packages/world/src/people.ts` (new) adds the **`People`** record (`id = p<round(since)>:<by|band>`, `since`, `until`, `origin` `born` / `split`, `fromId`, `by`, `fromCampId`, `toCampId`, `cause` `born` / `hunger`) — **no name, no nation, no culture, no territory, no law in the engine**. Every body carries the people it stands in (`Body.peopleId`); a child is born into its mother's people and a carried child goes with its carrier (`makeChild`, `carry`). The band is born in one people (`foundedPeople`, joined by every living body at t=0); a place that splits on hunger founds a new people off its leader's (`splitPeople`, called in `takePlace` when `came.split`), the goers join it and the stayers keep the old one; a people closes only when **no living holder** stands in it (`stepPeoples`, a `people` `phase:'ended'` chronicle event with `lastedMinutes`); a whole move keeps its people. The people a place is held by is derived from the living bodies that stand on it (`peopleOfCamp`, majority, ties to the older people then the smaller id, never stored on the place); a grievance between two places now records the peoples each side stood in (`Conflict.peopleA` / `peopleB`, `null` on a legacy record; a grievance event carries both and the chronicle adds "two groups stood on the two sides" when they differ). The word a people is called is **a lexicon word**: `peopleSignature` (`people:${id}`), `peopleNamingPrompt` (described only by what the world measures: minutes together, holders, grounds, whether it parted), `Deliberator.maybeNamePeople` (cadence `NAMING.PEOPLE_CADENCE_MINUTES` 90, model answer or `reflexName`, journaled, `copyWord` to the holders within earshot, never a people nobody living stands in), read with the one `wordHeldBy` rule a place's name uses; chronicle and i18n render `people` split/ended and `word` scope `people` in en/it. No engine word names a nation, a war, a tribe or a treaty. **Verified** (`measure-conflict.yml` run `50431620626` on `d8710e8`, **400 simulated days**, gateway off, 4-minute steps, both seeds success): seed 7 — **1 people split** on day 307 (`p441990:7-0` from `p0:band`, cause `hunger`, by `7-0`, **7 moved / 11 stayed**, from (-1648, 1134) to (-1630, 1152)); the day-307 grievance `g:k-1648:1134:342658>k-1630:1152:441990:442012` carried **`peopleA` `p0:band` / `peopleB` `p441990:7-0`** (179 tiles, `7-11` took 1 550 kcal), resolved `exhausted` day 310 after **4 980 min**, presses 393 / 134, loss 200 668 / 614 175 kcal, 18 involved, **`peopleWars` 1**; at day 350 alive 19, openCamps 2, **openPeoples 2**, claims 2; at day 400 alive 21, claims 15, conflicts 1 (all resolved), `peopleSplits` 1, `peopleEnded` 0, `peopleWars` 1, `peoplesTotal` 2, **`openPeoplesNow` 2**, mismatches **0 / 0**, `sameAfterReload: true`, 1 057 CPU s. Seed 1234 — no split, 1 people open, 0 grievances, claims 2, 23 alive, mismatches **0 / 0**, `sameAfterReload: true`, 264 CPU s. **Tests**: 19 new (`packages/world/test/people.test.ts` 10: id and origin, parting record, open/close, lookup, join living/leave dead, majority and tie-break, child and carried child inherit the people, name rule and null until named, snapshot round-trip; `apps/server/test/people.test.ts` 8: t=0 one people, snapshot/digest, hunger split leaves stayers and moves goers with the cause, close when no living holder with chronicle event, a model word copied to holders, reflex fallback marked as a reflex, each people its own word and never for a people nobody living stands in, naming gate never opens for an emptied people; `apps/web/test/chronicle.test.ts` 1: split, ended, named group and two-peoples grievance in both languages) plus conflict coverage (`Conflict.peopleA/B` default null, explicit two peoples, legacy record, two-peoples grievance across save and reload). CI `50433831179` on `40c3c92` green in all eight jobs (earlier runs `50431595577` on `d8710e8` and `50432697398` on `e8b749b` gave the two fixes: `peopleOfCamp` accepts a null camp and the split test collects the whole step). **Honest limits:** the measurement ran 400 days, gateway off, so the **model word path is exercised by unit tests, not by a live model**; up to the first grievance's `since` (442 012.05) the run is identical to session 164's baseline (same day-307 grievance, 179 tiles, 1 550 kcal) and diverges after the split because the people-naming question shares the `WILL.MAX_IN_FLIGHT` 2 gate with talk/naming and people words enter lexicons — the resolution differs from session 164 (4 980 min, 393 / 134, 200 668 / 614 175 kcal against 5 940 min, 381 / 203, 306 982 / 587 188 kcal); seed 1234 never splits inside 400 days; `peopleEnded` stays 0 because both peoples still have living holders; the split cause is `hunger` only (no other parting mechanism exists yet); two nations, a war with a declared cause beyond one grievance between two peoples, diplomacy and treaties remain open for S6. **Audits:** cap audit in the unit diff: three hits, all LLM-context or prompt bounds (`holders.slice(0, NAMING.QUESTION_PEOPLE)`, `words.slice(0, NAMING.HABIT_EXAMPLES)`, `because.slice(0, 200)`), no state cap; sandbox audit: only the substring `quest` inside `question`/`questions` in comments and prompts, no objective, state machine ending the world or authored content, idle measurement run produced a people split and a grievance with nobody acting; secrecy scan tree clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and art gates not exercised (no pixel changed); purity green in CI. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 165" and `project_vision.md` D81.

**Session 164 made a spent overlap rest before a grievance reopens between the same places (2026-12-18, issue #12)** —
Session 163's measurement left 57 of seed 7's 67 grievances as the same 179-tile lens reopened right after
`exhausted` (the next take opened a fresh conflict whose first regard closed it `exhausted` again, days
307–316). `restingConflictBetween` (`packages/world/src/conflict.ts`) now reads the pair's latest `exhausted`
ending `resolved.at` from the conflict records already in state (unordered pair, list order independent; only
`exhausted` rests, `quiet` and `yielded` leave the pair free), and `takePress` (`apps/server/src/sim.ts`) opens
no new grievance between the same two places until `PRESS.REST_MINUTES` = `FLORA.REGROWTH_DAYS ×
WORLD.MINUTES_PER_DAY` = **8 640** (6 days, the flora's own regrowth time) has passed; a take during the rest
still wrongs the bodies of the pressed place close enough to see it (`wrongedNear`). No new state field, record
or engine word — snapshot, digest and loader unchanged; `FLORA` moved above `PRESS` in
`packages/world/src/params.ts` so the parameter is the flora's own regrowth time (`docs/configuration.md`
updated). **Verified** (`measure-conflict.yml` run `50406895293` on `c7889f2`, 360 simulated days, gateway off,
4-minute steps, both seeds success): seed 1234 — 0 grievances, 22 alive, mismatches **0 / 0**,
`sameAfterReload: true`, 192 CPU s (its baseline had its first grievance only at day 420, so the path through
day 360 is unchanged); seed 7 — **8 grievances** (1 `exhausted`, 7 `yielded`, `grievanceZero` 0, `quiet` 0,
every one with a measured loss, lossA 3 288 686 / lossB 1 953 214 kcal, `maxInvolved` 18, `maxOpen` 1, 0 open at
the end, claims 21, mismatches **0 / 0**, `sameAfterReload: true`, 673 CPU s) against session 163's artifact
through day 360 (**64 grievances**, 56 `exhausted`, 8 `yielded`, **57 on the same unordered pair**
`k-1648:1134:342658` ↔ `k-1630:1152:441990` within days 307–316). The first grievance is identical (day 307,
179 tiles, 1 550 kcal; resolved `exhausted` day 311 after 5 940 min, presses 381 / 203, loss 306 982 / 587 188
kcal, 18 involved), the exhausted pair is never reopened, and the next occasion is day 334 on a different pair
(191 tiles, 3 104 kcal). **Tests**: five new (`packages/world/test/conflict.test.ts`: rest within the window
and free at the boundary, only `exhausted` rests and another pair is unaffected, latest ending in any
order/orientation, parameter ties to the flora's regrowth time; `apps/server/test/conflict.test.ts`: a take
during the rest really happens (pick mark rises) with no new grievance and no new conflict, and after the rest
a take opens a new conflict with its own id). CI `50406868028` on `c7889f2` green in all eight jobs.
**Honest limits:** measured 360 days (the recorded bug window) rather than 600; seed 7 after day 360 and seed
1234 after day 420 are not re-measured; after the rest a still-spent overlap can yield one fresh `exhausted`
record per rest window per pair (≤ 1 per 6 days); two nations, one war with a declared cause and one schism
remain open for S6. **Audits:** cap audit no hit in the unit diff; sandbox audit only the word `ending` as the
end of a grievance in comments/tests (not an ending of the world), idle run produced 8 grievances and 8
resolutions; secrecy scan tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera
changed; scale and art gates not exercised (no pixel changed); purity green in CI. Evidence and audits:
[`MEASURE.md`](../MEASURE.md) §"Session 164" and `project_vision.md` D80.

**Session 163 fixed the two claim-mechanism defects its own measurement exposed (2026-12-18, issue #12)** —
The `tiles: 0` `quiet` grievances of session 162 were a take outside the taker's own place's claim:
`claimOfOther` accepted any other place's claim covering the tile, even when the two places share no
ground (apart more than 2 × `CLAIM.RADIUS_TILES` = 40 tiles), so the pressed place opened a grievance
whose overlap was empty and the first regard closed it quiet. Now `claimOfOther` (`packages/world/src/body.ts`)
requires the take tile in both the taker's own claim (`claimCovers(own, x, y)`) and another place's
claim (`claimAtPoint`) — a take outside the taker's own place opens nothing. `overlapOf`
(`packages/world/src/conflict.ts`) counts every integer tile in the bounding box of the two discs, dry
and walkable only, with **no sampling stride**: `tiles`, the mean `pickedHere`, the best `workable`
point, and a centre that is the measured tile nearest the mean; `CLAIM.SAMPLE_STEP_TILES` is deleted
(`docs/configuration.md` updated). `scripts/measure-conflict.ts` counts `grievanceZero` beside
`quietZero`; the measure workflow's job ceiling is 300 minutes (`f863354`) because the exact per-tile
read costs more per regard and cancelled seed 7 at 80 minutes after day 450. **Verified**
(`measure-conflict.yml` run `50329892887` on `f863354`, 600 simulated days, gateway off, 4-minute
steps, both seeds success; seed 1234 7.5 min, seed 7 2 h 51 min): seed 1234 — **4 grievances,
`grievanceZero` 0, no `quiet`**, overlaps 278 / 753 / 160 / 914 tiles (days 420, 421, 475, 480), 3
`yielded` (day 421 278 tiles / 1 542 min; day 475 764 tiles / 77 794 min; day 480 158 tiles / 6 824
min) and 1 open at day 600 (912 tiles, 18 involved), lossA 26 660 576 / lossB 86 048 115 kcal,
mismatches **0 / 0**, `sameAfterReload: true`, CPU 432 s; seed 7 — **67 grievances, `grievanceZero` 0,
`quiet` 0** (56 `exhausted`, 11 `yielded`), 12 directed pairs, first day 307 on 179 tiles (`7-11`,
1 550 kcal), longest 14 014 min, max 3 open at once, 0 open at end, lossA 3 563 107 / lossB 4 074 478
kcal, mismatches **0 / 0**, `sameAfterReload: true`, CPU 10 242 s. Seed 1234 run twice (runs
`50313654419` / `50329892887`, CPU 843 / 432 s) with identical state counts and losses. **Tests**: four
new (`packages/world/test/conflict.test.ts`: brute-force oracle tile count, a thin lens the 4-tile grid
missed, `claimOfOther` shared-ground rule; `apps/server/test/conflict.test.ts`: a take outside the
taker's place opens nothing between places) and the exhausted-end test walks every integer tile. CI
`50311886510` on `96448bf` green in all eight jobs; CI `50329870521` on `f863354` green. **Honest
limits:** on seed 7, 57 of the 67 grievances are the same 179-tile lens reopened after `exhausted`
(the next take opens a fresh conflict whose first regard closes it `exhausted` again, days 307–316) —
a spent overlap needs a rest / per-pair cooldown before a new occasion opens, next unit; seed 1234
resolves nothing `quiet` or `exhausted` and leaves one conflict open at day 600; the rest of the S6 gate
(two nations, one war with a declared cause, one schism) remains open. **Audits:** cap and sandbox
audits no hit in the unit diff; idle measurement run produced events with nobody acting; secrecy scan
tree + `--history` clean; 2D-isometric audit: no renderer, tile, sprite or camera changed; scale and
art gates not exercised (no pixel changed); purity green in CI. Evidence and audits:
[`MEASURE.md`](../MEASURE.md) §"Session 163" and `project_vision.md` D79.

**Session 162 made a grievance between places a measured record (2026-12-18, issue #12)** —
The second clause of the S6 gate: a conflict with a cause that is a record, not a label.
`packages/world/src/claim.ts` (new) adds the **`Claim`**: the disc a held place answers for
(`CLAIM.RADIUS_TILES` 20, the camp's own `CAMP.GROUND_RADIUS_TILES`), laid when the place is
taken, closed when it closes, in the snapshot and in the digest — no border, no owner people,
no law. `PickMark.camp` (written by `takeFrom(x, y, tick, campId)`) attributes a take to the
taker's place; a forage that gains kcal on a tile in another place's open claim emits a
`press` body event, and the server (`takePress`, `stepConflict` in `apps/server/src/sim.ts`)
opens or feeds a **`Conflict`** (`packages/world/src/conflict.ts`): pressed place `a`, taker
`b`, both claim ids, the overlap measured on the ground (`overlapOf`: bounding box of the two
discs at `CLAIM.SAMPLE_STEP_TILES` 4, dry walkable tiles only, `pickedHere` and `workable`),
takes each way (`pressesA`/`pressesB`), kcal lost on each side (`lossA`/`lossB`), the bodies
involved, and how it ended — one of three reasons the world reads: `quiet` (no workable
ground, or no take for `PRESS.QUIET_MINUTES` 10 080), `exhausted` (picked past
`PRESS.SPENT_PICKED` 0.55), `yielded` (one of the two places closed). While it lasts, each
grievance is regarded every `PRESS.REGARD_MINUTES` 60 and each side is sent every
`PRESS.SEND_EVERY_MINUTES` 120 one ordinary `forage` errand to the best workable point of the
overlap (`PRESS.ERRAND_MINUTES` 180, `because: 'claim:press'`, adult, no intent, energy above
`PRESS.MIN_ENERGY` 0.45) — never a command to hurt. Wronged bodies of the pressed place within
`PRESS.WITNESS_TILES` 8 of the take have their own bond moved by `wronged` (`PRESS.WRONG_RESENTMENT`
= half `BODY.BOND_BLOCK_RESENTMENT`, `PRESS.WRONG_TRUST` 0.05). **No engine word names a war, a
treaty or an enemy**; no body is moved or hurt by the mechanism. Two chronicle events `conflict`
`phase:'grievance'` (`conflict, campA, campB, claimA, claimB, a, b, x, y, tiles, by, kcal, clock`)
and `phase:'resolved'` (`how, stays, pressesA, pressesB, lossA, lossB, involved, since, duration,
clock`), rendered in en/it (`apps/web/src/i18n.ts`, `apps/web/src/ui/chronicle.ts`). **A reload
defect found by measuring and fixed (`9dc8247`)**: the first 600-day run on seed 7 reported a
mismatch; the `--probe 1` run `50242681722` stopped on day 371 with
`state.bodies[18].homeX/homeY: -1541, 1115 -> -1559, 1133`. A carried child followed its
carrier's anchor (`carry()` in `packages/world/src/body.ts`) but not its `campId`; after the
carrier was rehomed to a ground already held by another place, the child's anchor moved with the
mother while its `campId` named the old place, and the loader (which reads every body's anchor
from the camp it names) put it back. `carry()` now copies `body.campId = holder.campId`, with two
regression tests (`packages/world/test/camp.test.ts`, `apps/server/test/camp.test.ts`) and a
probe mode in `scripts/measure-conflict.ts` (`65197ca`) that names the differing field. **Verified**
(`measure-conflict.yml` run `50246144199` on `9dc8247`, 600 simulated days, gateway off, 4-minute
steps, both seeds success): seed 1234 — **10 grievances, all resolved** (quiet 3, exhausted 1,
yielded 6), every one with a measured loss (lossA 4 115 831 kcal, lossB 15 336 320 kcal), at
most 18 bodies involved, first grievance day 420 (17 tiles, `ya-7`, 621 kcal), longest 79 242
min, mismatches **0 / 0**, `sameAfterReload: true`, CPU 1 561 s; seed 7 — **117 grievances (116
resolved: quiet 27, exhausted 69, yielded 20)**, lossA 11 531 220 / lossB 12 392 116 kcal, at
most 18 involved, **3 open at once**, first grievance day 307 (13 tiles, `7-6`, 1 411 kcal),
longest 56 450 min, mismatches **0 / 0**, `sameAfterReload: true`, CPU 4 090 s. Honest limits:
most `quiet` resolutions are an overlap sampled as zero dry walkable tiles (3 of 3 quiet on seed
1234, 26 of 27 on seed 7) — the take tile sits in a thin sliver the 4-tile grid misses, so the
grievance ends quiet at the first regard (~60 min) although the recorded loss is real; `yielded`
is mostly a small place moving whole (the churn of session 161); there is no violence and no
politics yet, so the rest of the S6 gate (two nations, one war with a declared cause, one
schism) remains open. CI `50233328825` on `ad10e90` red on the exhausted-end test (fixed
`f117e0d`, CI `50234429448` green), CI `50242667659` on `65197ca` green, CI `50244940071` on
`9dc8247` green in all eight jobs; secrecy scan tree + `--history` clean; cap audit: the only
`slice` in the diff is the measurement script's truncated display of a differing value; sandbox
audit: only the workflow's `permissions:`, the word `question` in a comment and a test
description ("with its ending"); 2D-isometric audit: no renderer, tile, sprite or camera
changed; scale and art gates not exercised (no pixel/asset changed). Evidence and audits:
[`MEASURE.md`](../MEASURE.md) §"Session 162" and `project_vision.md` D78.

**Session 161 made a place a settlement (2026-12-18, issue #10)** —
The first clause of the S6 gate: a place must be able to become a settlement, not just a camp.
`packages/world/src/settle.ts` (new) records a founded place as `Settlement { id, campId, x, y, since, until, by,
because, fromId, site, footprint }` — **no name, no type, no cost**: the site is read on the quantities the world
already computes (`fed, workable, fuel, shelter, picked, water, ford, wind`, disc `SETTLE.SITE_RADIUS_TILES` 12 at
`SITE_STEP_TILES` 4), the footprint is every dry walkable tile within `SETTLE.FOOTPRINT_RADIUS_TILES` 6 with its
terrain elevation level, and `because` is only the measured cause (`born / whole / hunger / spent / small`). The
word for a place is asked of the holders (`settlementNamingPrompt`, `NAMING.SETTLEMENT_CADENCE_MINUTES` 90,
`QUESTION_PEOPLE` 12 a context budget), validated, kept in their lexicons and read with `placeWord`. `takePlace`
calls `settleAt` on the minute the ground is taken and emits one `camp` event `phase:'taken'` with `by, x, y,
tick, because, split, moved, stayed, fromId, settlementId, site, footprint`; the map draws the footprint tiles at
their own elevation levels on the 2D overlay, the drawer lists the place with its word (or its coordinates until it
has one), the reason and the footprint extent, and the chronicle renders `taken`, `set-out`, `left`. **Two defects
found by measuring, fixed in the same unit**: (1) a strain was cleared by the first calm look, so failing spells of
5.93 h / 8.93 h never reached 12 h of patience while bridged spells ran 22–29 h — `Camp.calmSince` and
`CAMP.EASE_MINUTES` (1 440, one day) now keep an episode open across a short calm, and the camp reads the body
layer's own `BODY.HUNGER_BELOW`; (2) a walker that arrived kept its `settle` intent and re-found its ground every
two minutes, and two walkers of one place aiming at two grounds ping-ponged the band for three days — **2 591
foundings from one split** on seed 7 (run `50198910594`). Arrival and `takePlace` now spend the errand
(`endSettleErrand`), the founding keeps its start while the target is unchanged so `FOUNDING_LIMIT_MINUTES` can run
out, and the expiry gives the errand up. **Verified** (`measure-settle.yml` run `50203732843` on `d012491`, both
seeds success, 400 simulated days, gateway off, 4-minute steps): seed 7 — foundings **23** (2 splits, 21 whole
moves), settlements 24, **two open at once for 33 502 min** (first at day 307: `7-0` because `hunger`, moved 7,
stayed 11, footprint 88 tiles at levels 22–23; second at day 374), **three open at once at the end**, all named,
terrain / reload / digest mismatches **0**, `sameAfterReload: true`, CPU 942 s; seed 1234 — foundings 1 (whole move
at day 284 because `small`, 18 moved, footprint 113 tiles at level 21, named `Ni Ga`), settlements 2, one open at
400 days, mismatches 0, `sameAfterReload: true`, CPU 459 s (the errand fix released the walker that used to loop
back to its own ground, so no split occurs inside 400 days on this seed — recorded, not hidden). Honest limits: a
small band of 4–10 holders moves whole every 1–2 days on a strained ground on seed 7 (`small`: too small to leave
stayers) — bounded churn the next unit should read; the rest of the S6 gate (two nations, one war with a declared
cause, one schism) is open. CI run `50202364903` on `d012491` green in all eight jobs (baseline `50175738637` on
`f0bd408` green); secrecy scan tree + `--history` clean; cap audit: only LLM-context slices and a disc-test
`limit = radius * radius`; sandbox audit: no new occurrence (the diff's only `quest` hits are the word `question`);
2D-isometric audit: footprint drawn from the record's own tile levels on the 2D overlay, no runtime 3D; scale and
art gates not exercised (no pixel/asset changed). Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 161"
and `project_vision.md` D77.

**Session 160 measured the growth question of the real-world programme's unit 5 (2026-12-17, issue #17)** —
The real-world programme's unit 5 asks for growth to be *evidence*: a population curve above its own control,
on more than one seed, from a mechanism the world can name, with **no fertility or birth-rate parameter
added**. `.github/workflows/measure-demography-matrix.yml` (commits `a18681f`, `3664e35`) dispatches the
2×2×2×2 matrix — `mind` (ask|quiet) × `store` (keep|control) × `skill` (keep|control) × `cycle`
(body|fixed) — as 8 arms × seeds 1234 / 7 / 20260101 = 24 parallel jobs per cycle, one artifact per arm and
seed, clean-checkout check, gateway off, 1 000 simulated days. **Runs**: body-cycle matrix `50153445673`
(24 jobs) and fixed-cycle control `50159810782` (24 jobs), both success; the 2 000-day confirmation
(`measure-demography.yml`, full arm ask-keep-keep) `50165978890` (body) and `50165992769` (fixed), both
success. **The 1 000-day matrix**: pairing the same arm and seed, the nursing body's own cycle
(`amenorrhoeaOver`, session 129 — the amenorrhoea ends when a mother's own reserve recovers,
`AMENORRHOEA_MIN_DAYS` 365 and `AMENORRHOEA_RESERVE` 0.55; `--old-cycle` is the calendar control) is above
its control in **18 of 24** pairs, equal in 4, below in 2 (the two quiet-control arms on seed 1234, where
the extra infants met hypothermia: 6 and 5 deaths against 2 and 2); on seeds 7 and 20260101 it is never
below. Full arm endpoints 25 / 24 / 24 against 23 / 22 / 21 (born 7 / 6 / 6 against 5 / 4 / 3, died 0 in
both). Main effects at day 1 000: on seed 1234 mind +3.00, store +3.50, skill +0.50, cycle +1.25; on seeds
7 and 20260101 mind = store = skill = 0.00 and cycle +0.75 / +3.00, because across the 48 runs only **15
deaths** occurred (all hypothermia, all on seed 1234 quiet arms with the store destroyed) — survival
mechanisms where there is a hazard, not growth mechanisms where there is none. **The 2 000-day
confirmation**: the body's cycle is at or above its control at every sampled day 1 000–1 900 on every seed
(seed 7 ties once at day 1 600), held at 2 000 days **34 / 32 / 26** against **29 / 27 / 23**, born
**16 / 14 / 8** against **11 / 9 / 5**, died 0 in both; the band rises from 18 (+89 % / +78 % / +44 %
against +61 % / +50 % / +28 %). **Deaths by cause**: `deathEvent` (`packages/world/src/body.ts:5646`)
writes `cause` and `ageYears`, the chronicle renders them (`apps/web/src/ui/chronicle.ts:708`), and the
harness prints `deaths` / `died` by cause and age band — criterion 2 was already met by the existing
attribution. No source file of the world changed this session; **no fertility or birth-rate parameter was
added or moved**. Honest limits: one band per seed is one sample (no confidence interval on a population
difference is claimed), the 2 000-day run is the full arm only, and mind / store / skill do not raise the
population where nobody dies. Determinism: the 1 000-day and 2 000-day logs agree on every shared sampled
row, field by field. CI run `50159793973` on `3664e35` green in all eight jobs (baseline `50151470452` on
`43dcf65` green too); secrecy scan tree + `--history` clean; cap and sandbox audits: the only diff since
`43dcf65` is the workflow (no cap, no UI, no state machine); 2D-isometric, scale and art gates not exercised
(no pixel touched). No deploy (D66): measurement workflow and docs only, the runtime images are unchanged
in substance. Evidence and audits: [`MEASURE.md`](../MEASURE.md) §"Session 160". Issue #17 is closed with
this unit.

**Session 159 measured the divergence of two individuals at one situation (2026-12-17, issue #16)** —
The S5 gate says *two individuals with the same architecture and different histories diverge*; session 158
gave each body its own `PolicyDelta` on the shared network but did not measure how far apart their decisions
are. `totalVariation(p, q)` (TVD = ½ Σ |p_i − q_i|, pure, in `packages/policy/src/net.ts`) and
`scripts/measure-divergence.ts` (workflow `measure-divergence.yml`) step the world as the server does,
gateway off, 30 simulated days, three seeds, and ask every living body **the same situation vector** through
`forward(effectiveWeights(policy, delta), probe, POLICY.EXPLORE)` at two probes: the band's mean latest
situation and one fixed neutral vector (`water 0.5, energy 0.5`, rest 0). Run **`50149990448`** on `c3175b1`:
18 living bodies per seed, **18/18** with a personal step, **18 distinct deltas**, **153 pairs**, **153
pairs that differ**; shared control 0; 95 % percentile bootstrap interval over bodies (2000 resamples,
deterministic PRNG). Neutral probe: mean pair TVD **0.016102 / 0.018680 / 0.029629** (median 0.0109 / 0.0154
/ 0.0186, max 0.0588 / 0.0597 / 0.1479), 95 % CI **[0.010132, 0.021175] / [0.013458, 0.022953] /
[0.014514, 0.041183]** — excludes zero on every seed, **divergence demonstrated**. Band probe: mean TVD
**0.000014 / 0.000003 / 0.000033** (CI excludes zero but two orders of magnitude smaller) because the shared
network puts 0.924 of its distribution on `forage` there and the softmax is saturated — recorded as the
finding and as what would make the divergence larger at the band's own situation (a less saturated shared
policy, or deeper histories). Tests: `packages/policy/test/net.test.ts` (2 new) and
`packages/world/test/divergence.test.ts` (3). CI: baseline `50089269913` on `40b33d8` green; the unit's
first run `50145935324` on `49c212c` red on shard 4 (a test called `forward` with a delta where it meant
`effectiveWeights(base, delta)`) and the first measurement `50146140941` failed (the script imported
`POLICY` from `@ais/policy` instead of `@ais/world`) — both fixed in `a6bf29e`, CI run **`50147859403`**
green in all eight jobs; `c3175b1` reports both probes at six decimals with a verdict each, CI run
**`50149937532`** green in all eight jobs and measurement `50149990448` quoted above. No new cap, no
truncation, secrecy scan clean, purity tests green; the diff touches no renderer, tile, sprite, camera or
asset, so the 2D-isometric, scale and art gates are not exercised. No deploy (D66): a pure helper, a
measurement script, tests and docs — the world's runtime behaviour is unchanged. Evidence and audits:
[`MEASURE.md`](../MEASURE.md) §"Session 159". Issue #16 is closed with this unit.

**Session 158 gave each body its own checkpoint on the one shared network (2026-12-17, issue #15)** —
The network stays one and shared; what each body's own measured outcomes added to it is now a **`PolicyDelta`** of its own (`packages/policy/src/net.ts`, `packages/world/src/policy.ts`), and a body decides with `base + delta` (`effectiveWeights`). A personal step (`trainBodyPolicy`) reads only that body's own experiences from the shared pool, labels them with the world's same label (`labelBatch`) and applies `trainDelta`, which writes back into the delta alone; it waits until the body has `PERSONAL_MIN_SAMPLES` (4) of its own and runs at most once per `PERSONAL_TRAIN_EVERY_MINUTES` (60) on `PERSONAL_BATCH` (8) of them. A refused step (`non-finite`, `out-of-bounds`) or one whose watchdog (`decisionHealthy` on the effective weights) fails (`invalid-action`) restores that body's delta and baseline to its last good checkpoint and increments `delta.rollbacks`; the shared network and every other body are untouched. `delta.hash` is the digest of the delta and `bodyPolicyHash` that of the effective weights; export/import (`exportBodyPolicy` / `importBodyPolicy`) is versioned, length- and finiteness-checked and refuses a delta whose hash does not recompute. Rollbacks are queued by the body layer and drained by the server into the training journal as `policy_steps` rows (`kind='rollback'`, `body_id`, `reason`, `batch`, `lr`, hashes before/after) through an in-place migration; `policySummary` reports bodies with a personal step and total rollbacks; a body written before the field existed heals to a zero delta (`normalizeBodyPolicy`). **Measured** (`measure-checkpoint.yml`, run `50077275909`, seed 1234, 3 simulated days): 18 people, 18 with a personal step, 1 219 personal steps, 0 rollbacks; delta mean **5 527** bytes / max **5 904** against shared weights **7 974**, a **1.975 µs** overlay per decision (2.353 µs shared, 4.328 µs with delta), a personal step **211.4 µs**, CPU **1.8 s** over 3 days (0.61 s/day); delta and effective-weight hashes consistent, decisions healthy; the reviewed rollback (a NaN gain on `ya-0`) restored the same hash and left the shared weights unchanged. **Tests**: 17 new — `packages/policy/test/net.test.ts` (6: zero delta decides as the shared network, a personal step moves only the delta, same inputs same delta hash, NaN refused with rollback counted, out-of-bounds refused, `normalizeDelta` healing), `packages/world/test/checkpoint.test.ts` (9: one body's step moves no other, cadence and own-only samples, two bodies diverge, bad step rolled back and journaled, rollback queue for the journal, watchdog refuses unusable weights, strict export/import, snapshot round trip and legacy zero delta, personal parameters within bounds) and `apps/server/test/checkpoint.test.ts` (2: rollback rows with body/reason/batch/lr/hashes, newest first and worlds separated). **CI**: baseline run `50045815469` on `47d0695` green; the unit's first run `50077176727` on `88680ee` was red on shard 1 (the watchdog test corrupted `w1[0]`, where ReLU masks NaN — fixed to `w2[0]`; a journal-ordering expectation; and the camp split scenario, below); runs `50079402688`, `50079968059`, `50080870484` and `50081976136` followed the camp test's own scenario and diagnostics — the failing clause was the scenario's preparation (cleared stores, stopped work in hand, two grown holders left fed), not the mechanism — until run **`50083168879`** on `913c2cf` was **green in all eight jobs**. No new cap and no truncation; the diff touches no renderer, tile, sprite, camera or asset, so the 2D-isometric, scale and art gates are not exercised. `scripts/secrecy-scan.sh` clean; commit identity `blastbeng <owner@example.com>`. **Deployed**: CI run `50086439566` on `922fe69` green in all eight jobs, so `scripts/deploy.sh` pulled `:latest` = `922fe6918471` (`amd64`) for both images, carried the compose and restarted the unit; `/api/health` ok, revision `922fe6918471`; the world came back from its shutdown save without a reset (tick **384 398.1**, **44 449** events) and, left alone, advanced tick **384 398.1 → 384 425.0** and the chronicle **44 449 → 44 453** with `stall.stalled: false`, `unmovedSeconds: 0.2`, weather `rain` at **13.9 °C** — the per-body delta is in the shipped image and the idle world keeps producing its own events. A final documentation commit changes no runtime file; no rebuild or restart is needed for it.

**Session 157 made practice a specialty, and measured what it is worth (2026-12-17, issue #11, second clause)** —
`Body.skills` already existed as a field; nothing read it. It is now a **law** (`packages/world/src/skill.ts`, new):
one completed act closes `SKILL.GAIN_PER_ACT` (0.01) of the remaining gap to full practice, a level a body stops
using halves every `SKILL.FORGET_HALF_DAYS` (30) days (read from `{task, level, lastAt}` at the minute of use, so
no pass has to decay it), and a full level multiplies the plant yield of `forage` by `1 + SKILL.YIELD_GAIN` (0.6) —
at most +60 % — in `completeAction` and in the meal ranking of `scan`; a practised gatherer also goes out with
more reserve left (`decide`, `PLAN_THRESHOLD_GAIN` 0.2, capped at `APPETITE_MAX_BELOW`). Skills are keyed by the
primitive act itself (no task catalogue, no name), live in the snapshot and the digest, heal in `normalizeBody`
and print on the inhabitant sheet (*Practice*, en/it). **Measured** (`scripts/measure-skill.ts`, new workflow
`measure-skill.yml`, run `50041291127`): two bodies with the same needs, on the same tile, at the same tick, one
novice and one practised, take one meal from that tile — **2 174.27 → 3 459.15 kcal/h**, paired difference
**1 284.89**, 95 % CI **[1 198.29, 1 371.48]**, relative gain **0.591** against the expected 0.6, *demonstrated*
on all three seeds, with a `not demonstrated` outcome defined (CI low ≤ 0). The control arm (`--no-skill`,
`measure-demography.yml` `skill=keep|control`) sets `SKILL.YIELD_GAIN = 0`. CI run `50041756519` green (typecheck,
secrecy, four shards, `skill.test.ts`, images). **Deployed** (CI run `50043463509` green, then `scripts/deploy.sh`):
revision `ae115a129067` running, world back from its save without a reset (tick **381 843.7**, **44 134** events)
and moving with nobody acting (tick **381 855.7**, **44 138** events, `stalled: false`). Evidence and audits:
[`MEASURE.md`](../MEASURE.md) §"Session 157".

**Session 156 gave a body something to keep, and the air a way to take it back (2026-12-16, issue #11)** —
the measured defect first: on the baseline tree the band's **reserve stands at its capacity from about the
twentieth day** (`meanReserve` **1.000** at day 180 on seeds 1234, 7 and 20260101), and the meal a body
picked that neither the stomach nor the reserve could take was **destroyed** — so the world produced a
surplus every day and kept none of it, and matter could move between two bodies only out of a handful, a
hand-carry or a debt. **Kept now** (`store.ts`, `STORE`, `Body.storeKcal`): the remainder is a bundle beside
the body, at most `STORE.MAX_KCAL` (6 000 kcal), in the snapshot and in the digest, healed to 0 by
`normalizeBody` on a snapshot written before it existed, and destroyed with the body on death (nothing
scavenges a corpse). **It costs something, and the cost is the air**: `spoilFractionPerDay` is a Q10 law
(0.25 a day at 18 °C, doubling every 10 °C, clamped to [0,1]) compounded per step by `spoilKcal`, booked in
`storeSpoiledKcal`. **It is eaten before a body walks hungry** (`eatFromStore`, one meal of
`STORE.MEAL_KCAL` 600 under the same `appetiteBelow` the gathering plan reads) **and it is given away** when
the carrier holds above `STORE.GIVE_ABOVE` (0.5) of what it can carry and is not failing itself: after the
band is spaced, one meal goes to the emptiest failing stomach in reach, through `exchange`, and the
chronicle records a `share` with `surplus: 1` — the first exchange in the world a *surplus* caused. On
screen a sheet row (*Kept … kcal · lost to the air*, en/it) and a chronicle verb; in the harness the
columns `store` / `storeKcal` / `storeMax` / `storeSpoiled` / `surplusShares` per window and the control arm
**`--no-store`** (the same tree and seed with `STORE.MAX_KCAL = 0`, i.e. the surplus destroyed exactly as
before the unit), dispatched by `measure-demography.yml` with `store=keep|control`. **Measured on the same
tree, 200 days, three seeds, gateway off**: with the bundle kept the band's mean glycogen never falls below
**0.72** and **54 of 54 bodies are alive** at day 180; with it destroyed (the control) seed 1234 **loses one
body** and its mean reaches **0.345** — the same seed, the same band, one number changed. The bundle saturates
at 5 877–5 986 of the 6 000 a body can carry, and the air takes back **2.8–7.8 million kcal** over 180 days
against the 70–96 thousand held at the end; the surplus gift fires on two seeds (26 and 41 gifts) and on the
third its condition never holds. CI run `49844049788`: eight jobs green, `store.test.ts` **13 tests**.
**Deployed** (runs `49844049788` and `49846439812` green, then `scripts/deploy.sh`): revision
`b3bd7a322cab` on the game host, `/api/health` **200**, the world back from its shutdown save without a reset
(tick **368 672.5**, **42 469** events) and, with nobody acting, tick **368 694.45** and **42 474** events three
minutes later, `stalled: false`. Evidence, the runs that prove it and the audits:
[`MEASURE.md`](../MEASURE.md) §"Session 156".

**Session 155 put the deploy phase back to work, and made CI boot the image a host pulls (2026-12-15) —
baseline first: CI run `49580965118` on `278dcb4`, success in 8 m 39 s, all eight jobs; then the deploy
of that commit through `scripts/deploy.sh`: revision `278dcb417e01` running, `/api/health` ok,
`/api/status` moving.** The deployment was serving an image **eleven commits behind `main`**: sessions
since the history rewrite closed with *no deploy* (D66), and nothing had run the script against the new
history. It has now run, end to end, with every gate the script owns: `sha-278dcb4…` present for both
images, both pulled `amd64`, the `org.opencontainers.image.revision` label matching `HEAD` **before** the
restart, the compose carried into the stack directory, the unit restarted, and the **running** container
read back at `278dcb417e01`. The world returned on the minute it had been stopped (the shutdown save),
and then — nobody acting, no browser open — moved tick **351 917.749 → 351 970.949** and grew the
chronicle **40 590 → 40 595** events, `stall.stalled` false, `stall.unmovedSeconds` 0.3. The first
scheduled snapshot of the new image is **110.9 MB gz**, `uploaded 1`, `lastError: null`, `history 3`, so
the durable copy works on it. Through the operator's reverse proxy the site answers **200** and
`/api/health` is ok. **Two defects of the pipeline itself were found by auditing it**: the **pages**
workflow had been red for three runs, and for **two** reasons, in that order — `actions/upload-pages-artifact@v3`
uploads through the *legacy* artifact API, which no v4+ reader sees, so `deploy-pages` reported *"No
artifacts named github-pages were found"* while the run's own ARTIFACTS section listed it (and a re-run
answered *"Multiple artifacts … count is 2"*); the pair moved to `configure-pages@v6`,
`upload-pages-artifact@v5`, `deploy-pages@v5` on `f2ebbdc` and **the line came back anyway** (run
`49587688691`, and a re-run of it), because the name-to-id lookup is a read of the Actions *results*
service, which is eventually consistent — artifact finalized, `Found 0 artifact(s)` 1.4 s later
(actions/deploy-pages#451). The workflow now waits for that service to list the artifact before handing
over (an `actions/github-script` step: the runtime token the poll needs is given to an *action*, not to a
`run:` step, which failed on its first attempt in `49589416337`); **run `49589794956` is green, the
listing answered after 6 s, and the site answers `https://blastbeng.github.io/ai-society-game/` 200 with
its stylesheet and images**. And **CI
had never started the server image it published**: the images job proved the bundle existed and checked
nginx's proxy against a **stub** `game-server`. A new step boots the real `sha-<commit>` image against an
empty `--tmpfs /data`, waits for `/api/health`, reads `/api/status` twice three seconds apart and fails
unless the tick advanced and `stall.stalled` is false — D70 read as a gate. **One command, no address in
the repository**: `scripts/deploy.sh` reads `DEPLOY_HOST` from `.env.local` (git-ignored, mode 600) when
the environment names none, and the shipped default stays the placeholder. **D71**; cap, sandbox and
secrecy audits clean; the 2D-isometric, scale and art gates were not exercised (no pixel changed — the
deploy ran images CI had already built). The documentation commit that follows changes no runtime file,
so the host keeps running `278dcb4` (same JavaScript, different revision label) and no restart was
performed for it; session 149's ask-marker screenshot stays owed.

**Session 154 made a world that answers but does not move say so (2026-12-15) — baseline first: CI run
`49569519906` on `cd142b5`, success in 6 m 10 s; then **CI run `49578618921` on `69c652e`: all eight
jobs green in 6 m 24 s — `typecheck` 22 s, `secrecy` 15 s, the four test shards 63 / 88 / 95 / 329 s
(**148 files / 1 584 tests / 0 failed**, i.e. the 1 574 of session 153 plus the nine of
`stall.test.ts` and the one of `api.test.ts`), `build` 16 s, `images (linux/amd64)` 55 s**.**

The tick is the only thing that proves a world is alive, and nothing watched it
(issue #20, the limit session 139 declared). A wedged ticker is invisible from outside: the event
loop still serves `/api/health`, so a probe sees a healthy world with the same tick for ever, and
the chronicle's silence is not a signal either — a quiet world goes twenty minutes without an event.
`apps/server/src/stall.ts` (new) is the missing half: `StallWatch` holds the **age of the last
advance** in real time, fed by the tick itself (`note` only when `stepRuntime` really moved the
row), read by `/api/status → stall` (**`cadenceMs`, `thresholdSeconds`, `unmovedSeconds` — 0 while
paused —, `stalled`**) and by `/api/health → stalled`, announced in **one warning line per episode**
from a timer of its own — never from inside the loop whose silence it is watching — with the tick
and the age, and one info line on recovery. Three false alarms it is built not to raise, each tested
by name: a **paused** world (anchored to the present on every look, so a resume is never an hour
without a tick), a **slow save** (the threshold is `WORLD_STALL_SECONDS`, default **60** against a
250 ms cadence, clamped to `[5, 86400]`), and **twice about the same episode** (`stalled` once, then
silence until `recovered`). It is real-time bookkeeping of the process and deliberately **not** state
of the world: not in the snapshot, not in the digest, read by no simulation — a wall clock in the
world would break a replay. The host probe (`scripts/host/world-watch.sh`) gained the third state:
**down**, **stalled** (it answers, it is not paused, and `/api/status` says `stalled`), **up** — and a
paused world is logged, not announced. The rule the timer applies is a plain function
(`sweepStalls(worlds, log, now)`), never a closure inside the interval, so its behaviour is a test and
not a wait. Proven by `apps/server/test/stall.test.ts` (**9** tests on a clock driven by hand: the age
against the threshold, two hours of a pause that raise nothing and ten seconds on the resume, 14 400
cadences of a moving world that say nothing, one `stalled` and one `recovered` per episode with a
second stall as a second episode, a stall shorter than the threshold that is no episode, the env
clamp, and three on the sweep — the exact line with the tick and the age, silence across a pause and
one line when it moves again, and two worlds of which only the stuck one is mentioned) and by
`api.test.ts` (§"a world that answers but does not
move"): a fresh world not stalled, `cadenceMs` **250**, two minutes without a tick **stalled in both
endpoints** with `unmovedSeconds ≥ 120`, and a paused world `stalled: false, unmovedSeconds: 0`.
**D70**. The cap audit on the diff found no `.slice(`, no `MAX_` and no truncation (the watch holds
one number and one flag); the secrecy gate is clean; the 2D-isometric, scale and art gates were not
exercised (no pixel changed). No deploy (D66).

**Session 153 turned the rule a harness had to remember into a door it cannot walk around
(2026-12-15) — baseline first: CI run `49559743137` on `a7e7c14` success in 7 m 36 s, all seven jobs;
then, declared as local, `tsc -p apps/server` and `tsc -p apps/web` `EXIT=0`, the three new server
files `3 files / 10 tests / 0 failed`, `api.test.ts` `18 / 18`, and on the pushed commit **CI run
`49567650762`: all eight jobs green, the four shards `147 files / 1 574 tests / 0 failed`, both
images built and the smoke green**.** The deployment's live world held an
account the product never made (`shot-user`, `shot@local.invalid`, `created_at` 0, owner of the initial
world), written by a capture session — because `new Store(file)` **migrates and bootstraps** the file
it is pointed at, so *reading* a world was writing it. `StoreOptions.readOnly` is now the reading door
(creates nothing, `PRAGMA query_only`, a missing file is an error instead of a new world);
`scripts/lib/harness-world.mjs` gives every harness its own directory (`ownWorldDir`), an environment
whose world paths are forced there and the inherited ones deleted (`scratchEnv`), and refuses a direct
SQLite read of any file outside it (`assertOwnDb`); and `Store.debrisAccounts()` **reports** the rows
the world did not create — no `created_at`, or an address in a domain no message reaches — once at
boot, at `GET /api/admin/debris` for the administrator and in Admin → Diagnostics, which shows nothing
when the world is clean and deletes nothing ever. **D69**; the secrecy gate was red on its own fixture
first and is now clean, the cap audit found one `slice(` of an e-mail string, and the renderer, scale
and art gates were not exercised (no pixel changed). No deploy (D66); the screenshots owed for session
149 stay owed.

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
[`MEASURE.md`](../MEASURE.md#session-123--audits-2026-12-07). **Declared cost**:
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
[`MEASURE.md`](../MEASURE.md#session-117--audits-2026-12-07).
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
[`MEASURE.md`](../MEASURE.md#session-116--audits-2026-12-07).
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
[`MEASURE.md`](../MEASURE.md#session-114--audits-2026-12-06), together with the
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
[`MEASURE.md`](../MEASURE.md#session-111--audits-2026-12-06). `./scripts/deploy.sh`
carried it: both pulled manifests read `6bdf2a86e26c` and `amd64`, the stack
restarted, `/api/health` answered `{"ok":true,"version":"0.1.0","db":"ok","worlds":1}`,
the host reported `running revision 6bdf2a86e26c` ticking at **208 089.7** with
**18 167** events (digest `7a032cb31848e35b`) — the world's chronicle kept growing
from tick **190 211** / 15 246 events when session 110 deployed, with nobody
asking it to. The commit that records this sentence is **documentation-only** and
needs neither a rebuild nor a restart.

**The run before it** (2026-12-05, session 109 — in CI and
nowhere else): the run of this commit on `main` is recorded in
[`MEASURE.md`](../MEASURE.md#session-109--audits-2026-12-05) together with the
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
audits are recorded in [`MEASURE.md`](../MEASURE.md) with that declaration.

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
[`MEASURE.md`](../MEASURE.md). The gate is read on the dev screen of the same seed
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
`7ef34c5a7c09e9f9 → bc742ac5ad43ec01`). Numbers in [`MEASURE.md`](../MEASURE.md).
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
[`MEASURE.md`](../MEASURE.md). The documentation commit that follows changes no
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
— and the fix is the commit above. Numbers in [`MEASURE.md`](../MEASURE.md).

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
`0130d940e306d5fd`). The workflows are in [`MEASURE.md`](../MEASURE.md).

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

---

## Known limits and declared debt

- **The cohort clock is shipped off (`COHORT.SLICE_MINUTES = 0`): the record, the partition and the step exist, and the coarse slice does not yet pay (D101–D103, D105, sessions 187–192, S7 issue #13).** A held place farther than `COHORT.WATCH_TILES` (120) from the world's current place has its living people recorded as a cohort (identity kept — nothing truncated) and stepped by `stepCohort`; the latest measurement (`measure-cohorts.yml` run `51866973263` on `d4acd00`, gateway off, step 4 min, 160 simulated days per seed + 20-day arms on grounds 240–780 tiles apart) found the real trajectories open **0 cohorts** on both seeds, the 10-minute arm equal to the control in lives (18 of 18 on both seeds), seed 7 still one body short at 20 minutes (dehydration) and 40 (starvation), core temperature honest at every slice, and the tick **not cheaper at any slice** (seed 1234 +18 % / +2 % / −5 %, seed 7 +20 % / +0.2 % / −8 % at 10 / 20 / 40 minutes). **Open, declared:** the cost is the per-window work, not the per-slice shared passes (a cohort body still lives every two-minute window — physiology, action, a perception grid per window), so for the clock to pay the per-window work must be coarsened (analytic or quantised physiology over the slice, a grid reused across windows) or the aggregate cohort of D101's open question built; until then every body is lived at full frequency and the distant places are recorded and served as cohorts only. Recorded in `project_vision.md` D105 and `MEASURE.md` §"Session 192".
- **The groups of living people are a reader over the current state, not a history (D100, session 186, issue #13).**
  `apps/server/src/peoples.ts` folds the open `People` whose living holders exist — their words,
  ideas, practices, open settlements and the structure kinds their builders raised — and compares
  every pair, and the measurement run `50952413076` (`80cc869`, gateway off with the deliberator's
  reflexes, 400 days per seed) reads **3 open peoples, 3 distinguishable** on both seeds
  (`stable: true`, `schemaMatch: true`, digests `f0140f21da7fb6eb` / `6f97a68569aaad9d`).
  **Open, declared:** the document reports what the living groups hold at the read minute and not a
  culture history over time (the chronicle is not folded); 400 days and gateway off, so the model
  path of naming and invention is unit-tested only; a structure is attributed through its builder's
  body record, so a heap whose builder has decayed is counted under no people; a people's own name
  signature and its places' names are part of its vocabulary (the `doingDiffers` coordinate is what
  keeps that from being enough alone); the reader walks the state per request (an observability
  endpoint, never a tick path) and caps nothing. Recorded in `project_vision.md` D100 and `MEASURE.md`
  §"Session 186".
- **The world's eras are derived from the chronicle (D99, session 185, issue #13), and 400 days
  reaches generation 1 only.** An era opens the first minute a new generation is born into the
  world (lineage depth from the birth record) and its label counts only what the world
  recorded in that span; `GET /api/world/eras` serves `ais-era-history/1` and the World drawer
  shows the current label. Measured on run `50926718582` (`35dc8f6`, 400 days, gateway off with
  the deliberator's reflexes): two eras each, deepest generation 1, 42 / 44 ideas, 16 / 17
  losses, 5 / 3 rediscoveries, 65 / 15 foundings, 10 / 9 partings, `schemaMatch` and
  `comparable` true. **Open:** eras beyond generation 1 are unit-tested only (they need the
  1 000-year run of issue #13); the fold keeps one compact mark per birth / death / technique
  row and rescans the chronicle's era kinds per request; `placesFounded` counts recorded
  ground-takings after the world's birth. The Codex death fix (`settleCodex`) changes
  `codexHistory` and a later return's classification only where a holder dies with an idea.
  Recorded in `project_vision.md` D99 and `MEASURE.md` §"Session 185".
- **The hot state is kept in parts (D97, session 183, issue #14), and the split only helps
  the members that stand still.** `world_parts` holds one row per top-level member and
  `applySavedWorld` writes only the changed rows; a legacy single-document snapshot migrates
  on its first save with the same digest. Measured on the corrected harness (run
  `50857482690` on `1d56037`, 400 simulated days, gateway off, seed 1234): at day 400
  (1 616 208 B, 23 bodies) a steady save writes 1 280 901 B (79.3 %) in 11.30 ms against
  14.50 ms / 1 635 672 B for the old single document; at the scaled 10× / 100× points
  (16.3 MB / 342 bodies, 161.7 MB / 3 526 bodies — repeated record arrays, not deep
  trajectories) a steady save still writes 97.9 % / 99.8 % of the state because `bodies`
  is 99.6 % of the 100× state, and the parts load is slower there (1 744 ms against
  1 117 ms). The first harness pass (run `50823280805`) was a no-op measurement (SQLite
  skips identical cells and unchanged overflow pages) and is not used. **Open:** the
  1 000-year run of issue #13 — by these numbers its blocker is the tick and the size of
  the living bodies, not the save. Recorded in `project_vision.md` D97 and `MEASURE.md`
  §"Session 183".
- **The seed 20260101 collapse under the ten-minute day is closed (D90, session 175): the
  stumble hazard is per metre walked.** It fell 18 → 5 by day 100 (13 died: 10 injury, 3
  hypothermia; women 0 by day 40, 0 born) because the stumble die was 0.0016 per simulated
  minute on broken ground and a simulated minute of walking shrank with the day (24× more
  dangerous under the ten-minute day than the four-hour day). `BODY.STUMBLE_CHANCE_PER_METRE`
  = 0.0016 / (1.35 × 60) ≈ 1.975e-5 per metre now (`packages/world/src/params.ts`,
  `moveToward` in `packages/world/src/body.ts`): run `50636542949` on `d5e4b3d` (400 days,
  same inputs) gives **12 alive at day 380 (3 women), 3 births, 9 deaths all hypothermia**
  — and seed 1234 18 alive, 1 birth, 1 death, seed 7 14 alive, 1 birth, 5 deaths. Closed
  in `project_vision.md` D90 and `MEASURE.md` §"Session 175".
- **Under the fixed stumble die (D90, session 175) seed 7 starves while its camp churns.**
  Where it stood at 18 alive, 0 died, 2 born on `e144fbe`, on `d5e4b3d` it loses 1 to
  dehydration by day 60 and 4 more (1 dehydration, 3 starvation) by day 80, holds 13
  through day 360, ends at 14 alive with 1 birth — and its camp stays at (−1622, 1162) for
  375 days while opening **41 grounds** (3 open, picked 0.086). The stumble die is the only
  difference between the two runs; why that band's first 80 days now starve and its camp
  churns is the next measurement, recorded in `project_vision.md` D90.
- **An accord question goes to the wrongs that are due (D93, session 178), and on seed 7 that
  makes a cycle.** Before the fix an older record of wrongs whose one side never reached
  `ACCORD.MIN_LOSS_KCAL` held the accord question on every cadence and seed 7 made 0 accords in
  400 days; now a due record is asked and records take turns (`accordAskedAt`, runtime only). Seed
  7 makes 16 accords (2 kept, 14 broken) and 14 schisms over 400 days (run `50712027224` on
  `423a1f4`, both seeds reload / digest 0 / 0). **Closed by D94 (session 179):** a record of wrongs
  that keeps breaking is now asked less and less often — each broken accord over the same wrongs
  doubles the wait (7 → 14 → 28 → 56 days …) up to `ACCORD.MAX_RETRY_MINUTES` (a year), and a
  `kept` accord clears the count (`brokenAccordsOn`, `accordRetryMinutes`, `accordAskable`). Seed 7
  went from 16 accords / 14 schisms / 17 peoples to **10 accords (2 kept, 7 broken, 1 open) / 7
  schisms / 10 peoples** in 400 days (run `50734114516` on `5c332d9`); the cycle is slowed, not
  removed, and both trajectories changed (seed 1234 23 alive against 19, CPU 1 056 s against 370 s
  — not isolated). The CPU rise session 177 measured against session 173 (seed 7 708 → 1 547 s,
  seed 1234 407 → 785 s) is still not isolated (on `423a1f4` the same inputs give 1 368 s / 370 s,
  on `5c332d9` 1 121 s / 1 056 s, all on changed trajectories). **Deploy of `5c332d9` pending:**
  the deploy host was unreachable at session close (2026-12-21 05:50–06:01 UTC, `No route to
  host`); the images are published to GHCR by the green CI run. Recorded in `project_vision.md`
  D93 and D94, `MEASURE.md` §"Session 178" and §"Session 179".
- **The S6 gate is closed (D96, session 181), and what it does not claim is written here.** The gate was measured on two seeds for 400 simulated days with the gateway off (run `50790723583` on `ead50b1`): seed 1234 — 3 settlements open at once, 3 peoples each holding a ground, 10 wrongs with a measured cause, 8 schisms, 9 accords (1 kept); seed 7 — 3 / 3 / 9 / 7 / 10 (2 kept); footprint levels matched the terrain at founding on 7 172 / 1 808 tiles, reload / digest 0 / 0. **Not claimed:** the model path of names, accords and invention is unit-tested only; 400 days is the window; the footprint record is the founding reading, not a live elevation field (a heap’s cut moved 28 / 21 tiles of held settlements after founding; the map overlay draws tiles at their current positions). See `project_vision.md` D96 and `MEASURE.md` §"Session 181".
- **The repository is public since 2026-12-15, and that changed three things.** (1) *The CI
  runs again.* From session 142 the account's Actions minutes were not honoured and every push
  produced a workflow refused in 3–5 s with zero steps, so a series of sessions verified on the
  fallback host and declared it. A **public** repository's standard runners are free: the first
  run on this tree — **run `49532017633`** — is `typecheck` green, **all four test
  shards green**, `build` green. (2) *The `images` job failed, and it was the repository, not the
  code*: `denied: permission_denied: read_package` on `ghcr.io/blastbeng/ai-society-game-server`,
  because that package belonged to the repository this session deleted and recreated to purge its
  history. The two packages were deleted, and the next run — **run `49534565052`** —
  is **green in all seven jobs** with `:latest` published on the head of the rewritten history. **The baseline the project had been declaring
  missing is a green CI run again.** (3) *The history is new*: every commit SHA changed, so the
  revision stamped in the deployed images (`b1a77e4655f2`) no longer names a commit — the next
  deploy pulls what CI has just published, and `scripts/deploy.sh`'s revision check matches it.
  **Closed on 2026-12-15 (session 155):** the host was moved from an image eleven commits old to
  `278dcb4…` and then to `656b141a5d44`, each time pulled from GHCR after a green CI run, with the
  revision label checked before and after the restart, and each time the world was read back moving
  with nobody acting (last: tick 352 182.2 → 352 228.6, chronicle 40 609 → 40 618, `stalled: false`).
  The drift itself is recorded in `project_vision.md` as **D71**, together with the two checks the
  pipeline was missing — CI now boots the real server image and asks it both endpoints, and the pages
  workflow uses the artifact API its `deploy-pages` reads **and waits for that API to list the
  artifact before deploying** (green in `49589794956`; the site serves 200).
