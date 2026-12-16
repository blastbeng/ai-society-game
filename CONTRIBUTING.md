# Contributing

Thanks for looking. This project has an unusual rule at its centre, and it is
worth reading before you write code: **the world is not written by hand**. The
engine may contain climate, hydrology, bodies, perception, memory and an
interpreter for invented rules; it may not contain eras, technologies,
religions, laws, professions, goods, names or any other cultural content. If a
behaviour can be decided by the AI, it must be. The full text is
[`project_vision.md`](./project_vision.md) — read it first, it is the
constitution and it outranks this file.

## Before you change anything

- Read [`README.md`](./README.md) for the architecture, the parameters and the
  known limits, and [`docs/`](./docs) for the subsystems.
- Read [`docs/art/style-bible.md`](./docs/art/style-bible.md) before touching
  anything visual: palette, scale, lighting and forbidden shortcuts are gated.
- Read the last entries of [`CHANGELOG.md`](./CHANGELOG.md): they say what was
  wrong and how it was proven, which is the standard this repository holds.

## Working rules

- **One unit of work per pull request**, the smallest one that closes an
  observable behaviour end to end: simulation → persistence → API → UI →
  verification. No half-done features, no dead code, no `TODO` left behind.
- **Nothing private ever enters the repository.** It is public: no e-mail
  addresses, no private/LAN IP addresses, no hostnames of home machines, no
  passwords, hashes, tokens or API keys, no private domains, no screenshots
  containing any of them. Configuration goes in `.env` (never committed);
  documentation uses placeholders (`<ADMIN_EMAIL>`, `192.0.2.10`,
  `owner@example.com`). The rule is executable: `./scripts/secrecy-scan.sh
  --history` reads the tree and every patch of every commit, and CI runs it on
  every push. Run it before you commit anything that touches configuration,
  documentation, tests or screenshots.
- **Your git identity is part of the public record.** A commit object carries an
  author and a committer address, and on a public repository that is as readable
  as the diff — deleting it in a later commit does not remove it. Commit as the
  placeholder identity this history uses: `git config user.name blastbeng` and
  `git config user.email owner@example.com` in this clone. `./scripts/secrecy-scan.sh
  --history` does not read commit metadata, so this one is on you (the session
  of 2026-12-16 had to rewrite a day of history for it).
- **No magic constants.** Every threshold is a documented parameter with a
  default in `.env.example` and a row in the README table.
- **No cap on the simulated state.** Limits may apply to rendering, streaming,
  LLM context and telemetry, never to what the world contains.
- **No synchronous LLM or MCP call inside the tick.** The world keeps running
  when a model is slow, wrong or absent.
- **Bugs first.** A known defect takes priority over a new feature, and it is
  never postponed to a later session.

## Verification

Nothing is built or tested on a developer machine or on a deployment host: CI
does install, typecheck, the unit and purity tests, the image build and the
smoke tests, and a pull request is expected to be green there. Locally you may
run the focused suite of the package you touched if you want a faster loop, but
the green that counts is the workflow's.

A change is accepted when, besides CI being green:

- the determinism check holds — same seed, same decision journal, same state
  hash, and the same drawn isometric world;
- the cap, sandbox, secrecy, 2D-isometric, scale and art audits of the affected
  area are re-run and reported (see [`MEASURE.md`](./MEASURE.md) for the shape of
  those blocks);
- the documentation moves with the code: README when behaviour, environment,
  parameters or limits change, `CHANGELOG.md` with one dated entry, `docs/` when
  a decision or an asset is added.

## Commits and pull requests

- Subject in the imperative, scoped by area (`fix(world): …`, `feat(web): …`,
  `docs(session N): …`), body that says **what was wrong and why** — the diff
  says what changed.
- One logical change per commit; rewrites are declared as rewrites, with their
  rollback path being a `revert`.
- Fill in the pull request template: it asks for the tests you ran, the audits
  you executed and the measurement that justifies the change.

## Conduct

Participation is covered by [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md). Report
security problems privately through [`SECURITY.md`](./SECURITY.md), never in a
public issue.

## License

By contributing you agree that your contribution is licensed under the
[MIT License](./LICENSE) of this repository.
