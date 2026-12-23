# A Society — a persistent world simulator

[![CI](https://github.com/blastbeng/ai-society-game/actions/workflows/ci.yml/badge.svg)](https://github.com/blastbeng/ai-society-game/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/node-22-43853d.svg)](https://nodejs.org/)
[![Sponsor](https://img.shields.io/badge/sponsor-%E2%9D%A4-ff69b4.svg)](https://github.com/sponsors/blastbeng)

**A 2D isometric planet, generated from a seed, in which nothing cultural is
written by hand.**

The world is built: elevation, climate, hydrology, weather, biomes, flora and
fauna. The people are built: bodies, needs, perception, memory, relationships and
a policy that changes with what each of them lives through. **Culture is not
built.** At `t=0` there is a planet, a biosphere and a band of human beings with
empty hands — no words, no fire, no tools, no law. Everything after that has to
be invented inside the world, by someone in the world, and recorded in a
chronicle nobody scripts.

![A band and the isometric world at the default zoom](docs/verification/band-1x-1600.png)

## What this is

A simulation you watch, and occasionally touch, rather than a game you play
through. A deterministic tick runs on the server whether or not anyone is
looking; the browser is a window onto it, drawn by a 2D sprite pipeline in fixed
isometric projection — north always up, the camera panning, zooming and
following, never rotating.

- **An infinite world, made of tiles.** Terrain, biomes and resources are
  generated on demand from the seed, so walking in any direction crosses
  grassland → forest → taiga → tundra → glacier, with ecotones rather than
  borders. There is no map edge, and no cubes: the world is a 2D isometric tile
  world with real elevation levels, drawn with vertical faces and depth sorting.
- **Weather that is simulated, not painted.** Atmosphere from temperature,
  humidity, wind and solar radiation; rain shadows behind ridges, coastal
  breezes, valley fog, storms that move and dissipate. The same state feeds the
  sky, the shadows, the header, the soil moisture and the rivers. The chronicle's
  climate history is exportable with provenance, so two runs compare seed against
  seed.
- **Water on the elevation field.** Rivers descend from ridge to mouth, lakes sit
  in basins at a constant level, deltas and wetlands follow from runoff. Water
  never climbs a slope.
- **A history that names its own ages.** An era opens the first minute a new
  generation is born into the world, and its label is composed only of the
  counts the world itself recorded in that span — lives begun and ended, ideas
  first seen, lost and rediscovered, places founded, groups come apart. Never a
  written calendar; exportable with provenance, comparable seed against seed.
- **Groups that can be told apart.** Each open group of living people is read
  by what its holders say and what they do — the words of its lexicon, the
  ideas they hold, the practices they keep, the places they go back to, what
  they raised — compared pair by pair, and called distinguishable only when
  both the lexicon and the doing differ. Exported with provenance, comparable
  seed against seed.
- **People who are agents.** Every inhabitant has needs, wounds, fatigue,
  relationships with a history, an episodic memory, skills that decay, and a
  personal policy network whose weights change with their own measured outcomes
  — with a checkpoint, a rollback, and an explicit *learning not yet
  demonstrated* when the data is not there.
- **An open ontology.** Concepts and rules are records produced at runtime and
  executed by an interpreter over a small closed core of operations — never
  compiled, never written into the engine as content.
- **Determinism and replay.** A seeded integer RNG and a decision journal: every
  model answer the world used is stored with the input that produced it, so the
  same seed plus the same journal rebuilds the same state hash and the same
  drawn world.
- **Persistence you can trust.** The live database is SQLite in memory; snapshots
  are frozen, compressed and copied off the host on a schedule, and a cold boot
  refuses to start rather than inventing an empty world.

## What this is not

- **Not a game with a plot.** No level, no mission, no quest, no objective
  tracker, no score, no unlock, no win or lose condition, no campaign, no
  cutscene, no ending — and no authored content that assigns anything to anyone.
- **Not a village to grow.** You control no one. You observe, you talk to people,
  and you act on the world only through physical and indirect means; doing
  nothing is a legitimate way to play.
- **Not a 3D scene with an isometric camera.** It is a 2D world: tiles, sprites,
  height levels, computed depth sorting, per-object shadows.
- **Not a language-model demo.** Every model call is optional; with the gateway
  off the world runs identically, on reflexes and deterministic fallbacks.
- **Not finished.** It is a working world under continuous construction; where
  the milestones stand is in [`docs/status.md`](./docs/status.md).

## Quick start

The whole stack is two containers: nginx serving the built interface and proxying
the API, and the Node server that owns the world.

```sh
git clone https://github.com/blastbeng/ai-society-game.git
cd ai-society-game
cp .env.example .env       # every default is a placeholder: set your own
docker compose up -d       # interface on http://localhost:18090, api on :8080
```

From source, with hot reload:

```sh
npm install
npm run dev                # Vite dev server for the interface
npm run dev:server         # API + deterministic tick
```

Node 22 is the floor: the server talks to SQLite through `node:sqlite` directly,
and that database is the only datastore. No broker and no cache server — the
model queue lives in the process.

## Configuration

Everything is read from the environment. A few keys matter from the first
minute; the full table — every parameter, its default and what it does — is in
[`docs/configuration.md`](./docs/configuration.md).

| Key | Default | What it is |
| --- | --- | --- |
| `SEED_ADMIN_EMAIL` / `SEED_MEMBER_EMAIL` | *(empty)* | the two accounts a fresh world is bootstrapped with — the first one owns it and is the administrator; empty = documented placeholders |
| `MASTER_ADMIN_EMAIL` | *(first seed account)* | the one account that owns the game's own configuration |
| `APP_SECRET` | *(generated)* | the key behind session cookies and encrypted TOTP secrets |
| `LITELLM_BASE_URL` / `LITELLM_API_KEY` | `http://127.0.0.1:4000/v1` / *(empty)* | the single exit point to the language models; empty key = the world runs without them |
| `WORLD_SEED` | `society` | the seed of the initial world |
| `WEB_PORT` | `18090` | the published port of the interface |
| `HUMAN_HEIGHT_PX` / `DEFAULT_ZOOM` | `64` / `1` (`0.75` on mobile) | how tall a person is drawn: the floors that cannot be violated are in [`docs/configuration.md`](./docs/configuration.md) |

Every model call goes through one OpenAI-compatible gateway: the chains, the
per-model blacklist with its backoff, the budget and the observability are
documented in [`docs/configuration.md`](./docs/configuration.md). Nothing is
hardcoded to a provider.

## Documentation

| Document | What it is |
| --- | --- |
| [`docs/status.md`](./docs/status.md) | where the project stands: milestones, known limits, what each session verified |
| [`docs/configuration.md`](./docs/configuration.md) | every environment variable and every scale parameter, with defaults |
| [`docs/operations.md`](./docs/operations.md) | how a deployment is put together: containers, volumes, unit, registry, backup and restore |
| [`docs/art/style-bible.md`](./docs/art/style-bible.md) | palette, scale chart, lighting, forbidden shortcuts — the referee for anything visual |
| [`project_vision.md`](./project_vision.md) | the constitution: binding decisions and their dated log |
| [`CHANGELOG.md`](./CHANGELOG.md) | what changed, why, and the defect it found; one entry per session |
| [`MEASURE.md`](./MEASURE.md) | the numbers behind every claim, and the audits each session ran |
| [`docs/verification/`](./docs/verification) | the screenshots taken as evidence |
| [the issue tracker](https://github.com/blastbeng/ai-society-game/issues) | the work that is missing, in milestone order, each with its acceptance criteria |

## Repository layout

```
apps/server      Fastify API, auth, deterministic worker, persistence, backup
apps/web         React SPA and the 2D isometric renderer (PixiJS over WebGL2)
packages/world   terrain, biomes, hydrology, weather, bodies, the ontology, policy
packages/policy  the individual policy network (forward and backward, in TypeScript)
packages/llm     the OpenAI-compatible client, chains, blacklist, budget
packages/mcp     the optional MCP client, used outside the tick only
packages/memory  episodic memory over SQLite FTS5
docs             status, configuration, operations, art direction, verification
site             the project site published to GitHub Pages
```

## How it is built and shipped

TypeScript monorepo, no build step on any of our machines: a push starts GitHub
Actions, which typechecks every package, runs the suite, builds the two
multi-architecture images (`linux/amd64` and `linux/arm64`, one manifest list)
and publishes them. The deployment host pulls `:latest` and restarts a systemd
unit. The workflow, the images and the deployment are described in
[`docs/operations.md`](./docs/operations.md).

## Contributing

Issues and pull requests are welcome. Read
[`CONTRIBUTING.md`](./CONTRIBUTING.md) first — this project has one rule that is
unlike most: **the world is not written by hand**, and a change that adds
cultural content, a cap on the simulated state or a goal for the player is
rejected on principle. [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) applies to
every space of the project.

**Found a security problem?** Please report it privately — see
[`SECURITY.md`](./SECURITY.md). Never in a public issue, and never with a
secret, a dump or a password in it: this repository is public and the history is
forever.

## License

[MIT](./LICENSE). The project is developed in the open and is not a product;
there is no hosted service to depend on.

## Sponsor

If you find the world worth watching, you can
[sponsor its development](https://github.com/sponsors/blastbeng). Sponsorship
buys time on the project, not features on demand.

**Project site:** <https://blastbeng.github.io/ai-society-game/>
