## What was wrong

<!-- The defect or the gap, in the present tense, and how you found it. If this
     is a rewrite: what was wrong with the old code and why it could not be
     patched. -->

## What changed

<!-- The single unit of work this PR closes, end to end. Files that matter. -->

## Proof

<!-- Numbers, output, screenshots. Claims without evidence are not merged. -->

- [ ] CI green (typecheck, unit + purity tests, image build, smoke)
- [ ] determinism: same seed + same decision journal → same state hash, and the
      same drawn isometric world
- [ ] cap audit: `grep` of `cap`, `MAX_`, `slice(`, `limit` in `packages/sim`,
      `apps/server`, `apps/web`, every hit annotated
- [ ] sandbox audit: no objective, mission, quest, score, unlock, campaign or
      win/lose condition; no UI element that assigns or grades anything; an idle
      run of N days produces events on its own
- [ ] secrecy gate: `./scripts/secrecy-scan.sh --history` clean — no e-mail,
      private IP, hostname, credential, hash, token or private domain in the tree
      **or in the history**
- [ ] 2D isometric audit: 2D pipeline, elevation levels in the state, y-sorting,
      per-object shadows, north up, no runtime 3D
- [ ] scale audit: on-screen height of a human at every zoom level against the
      floors; the follow camera keeps an NPC in frame
- [ ] art gate: screenshots against `docs/art/style-bible.md`, tiling test on a
      20-tile patch

## Documentation

- [ ] README updated if behaviour, environment, parameters or limits changed
- [ ] `CHANGELOG.md` has the dated entry of this change
- [ ] `MEASURE.md` has the measurement block, if this claim rests on a number
- [ ] `project_vision.md` has a dated decision, if this PR decides something
- [ ] `docs/` updated (architecture, ADR, art) if the change touches them

## Out of scope

<!-- What you noticed and deliberately did not touch. -->
