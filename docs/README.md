# Documentation

The repository root holds the four documents that describe the project as a
whole; everything else lives here, one file per subject, and every one of them
is meant to be read by someone who just cloned the repository.

## At the root

| Document | What it is |
| --- | --- |
| [`README.md`](../README.md) | the front door: what the project is, how to run it, where everything else lives |
| [`project_vision.md`](../project_vision.md) | the constitution: binding decisions, dated decision log, open questions |
| [`CHANGELOG.md`](../CHANGELOG.md) | one dated entry per session: what was wrong, what changed, how it was proven |
| [`MEASURE.md`](../MEASURE.md) | the numbers: measurements, and the cap / sandbox / secrecy / 2D-isometric / scale audits of each session |

## Here

| Document | What it is |
| --- | --- |
| [`status.md`](./status.md) | where the project stands: the milestones and their gates, what each session verified, the known limits |
| [`configuration.md`](./configuration.md) | every environment variable and every scale parameter, with defaults and meaning |
| [`operations.md`](./operations.md) | how a deployment is put together: containers, volumes, unit, registry, backup and restore order |
| [`ops/game-host.md`](./ops/game-host.md) | how the reference deployment is put together: containers, volumes, systemd unit, registry, backup and restore order, the scripts of `scripts/host/` |
| [`art/style-bible.md`](./art/style-bible.md) | palette, scale chart, lighting and outline rules, the UI kit, forbidden shortcuts — the referee for anything visual |
| [`art/scale-chart.png`](./art/scale-chart.png) | the scale chart the style bible refers to |
| [`verification/`](./verification) | the screenshots taken as evidence, one named file per claim |

## Where the open work is

The **issue tracker** is the list of what is missing: one issue per gap that has left this
documentation, written with its acceptance criteria and labelled by milestone (`s5`, `s6`, `s7`,
`s9`, `s10`) or by kind (`performance`, `operations`, `tests`, `art`, `documentation`). `status.md`
says where the world stands; the issues say what would move it. A session picks one of the two — a
milestone gate close, or an issue — and never opens new work that neither describes.

## Where a subject belongs

- A new **architecture decision** → a dated entry in `project_vision.md`.
- A new **subsystem or protocol** → a new file here, linked from the table above.
- A **number** that a claim rests on → `MEASURE.md`, with the host it was measured
  on and the command that produced it.
- Anything **private** (addresses, credentials, hostnames) → nowhere: `.env` on
  the machine that runs the world. This repository is public.
