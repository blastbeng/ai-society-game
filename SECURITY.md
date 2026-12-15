# Security policy

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

Report it privately through GitHub Security Advisories:

1. open <https://github.com/blastbeng/ai-society-game/security/advisories/new>;
2. describe the problem, the affected version or commit, and the smallest
   reproduction you can produce;
3. expect an acknowledgement within a few days.

You will be credited in the advisory and in `CHANGELOG.md` unless you ask not to
be. Please give the maintainers a reasonable window to ship a fix before
publishing anything about the issue.

## Scope

Anything that lets someone read or change what they should not:

- authentication, sessions, TOTP, password and onboarding flows
  (`apps/server/src/auth*`, `apps/server/src/db.ts`);
- authorization between users, worlds and roles — a world is visible only to the
  people who were granted access to it;
- the administration surface (seed/reset, catastrophes, LLM configuration,
  export/import);
- the model and tool exits: a prompt, a tool name or a URL that could exfiltrate
  a secret or reach a service it should not;
- the public web surface: XSS, CSRF, path traversal in the static build, any
  place where user text reaches the DOM;
- dependency and container issues that affect the two shipped images.

Out of scope: the content of the simulated world (it is generated, and a strange
invention is not a vulnerability), denial of service by pushing the simulation
itself to its limits, and anything that requires an already-compromised host.

## What this repository will never ask you for

Nothing in this project needs your password, your API key or your private data
to reproduce a bug. Debug information that is safe to attach: the commit SHA, the
`/api/health` and `/api/status` responses with credentials stripped, a browser
console error, a screenshot of the map. **Never paste `.env`, `app.secret`, a
`rclone.conf`, a database dump or a password hash into an issue or an advisory
comment** — the repository is public and the history is forever.

## Supported versions

The project ships continuously from `main`; only the current `main` receives
fixes. There are no versioned maintenance branches.
