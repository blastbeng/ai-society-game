# The game host — the files that live outside this repository

Some of what keeps the world alive is not in the tree, by design (no secrets, no
host-specific configuration in the repository). This file is the copy that makes
those parts reviewable and reinstallable: what is on `192.0.2.10`, what each
piece protects, and how to prove it still works.

Everything here was installed on **2026-12-09 (session 137)**, after a reboot left
the world down for 44 minutes with no container to heal. The files below are the
reason it cannot happen silently again; the script itself is versioned in
[`scripts/host/registry-guard.sh`](../../scripts/host/registry-guard.sh).

## 1. The registry guard

**What went wrong.** The stack unit starts with `Environment=DOCKER_CONFIG=/storage/.docker`,
and `ghcr.io/blastbeng/*` is private, so the unit's `ExecStartPre` pull needs a
credential in `/storage/.docker/config.json`. In the six hours before the
2026-12-09 reboot that single file was rewritten without the `ghcr.io` entry
(measured: `mtime 01:56`, the entry gone, the Docker Hub entries still there; what
wrote it is *not* recoverable from what survives on the host — see §4). The deploy
had pulled successfully minutes earlier, because the daemon had the token in
session; the boot did not, answered

```
Head "https://ghcr.io/v2/blastbeng/ai-society-game-server/manifests/latest": unauthorized
```

in `ExecStartPre`, and the unit went to `failed` **before creating a single
container**. Nothing else looked: the pull has a `-` prefix, so the failure was not
even noisy.

**The guard.** `/storage/docker/bin/registry-guard.sh` (installed copy of
`scripts/host/registry-guard.sh`, mode 755) keeps a root-only copy of that one
credential — `/storage/docker/configs/ai-society-game/registry-auth.json`, mode
600, the `ghcr.io` entry and nothing else — and puts it back when the live file has
lost it, refreshing the copy whenever the live entry is rotated. It never prints
the credential, only file names and the registry host, and it **always exits 0**:
a guard that can block a boot is worse than the fault it guards against.

**Where it is called.** In the template `/storage/.config/system.d/docker-compose@.service`,
immediately **before** the pull (backup of the previous version beside it as
`docker-compose@.service.bak-20261209`):

```ini
ExecStartPre=/storage/docker/bin/registry-guard.sh %i
ExecStartPre=-/storage/docker/bin/docker-compose -f /storage/docker/stacks/%i/docker-compose.yml pull --quiet
```

The guard is a no-op for every stack but `ai-society-game`
(`REGISTRY_GUARD_STACKS`), so the shared template stays safe for the other
twenty-odd stacks. After editing: `systemctl daemon-reload`, then

```sh
systemctl show docker-compose@ai-society-game.service -p ExecStartPre | tr ';' '\n'
# ExecStartPre={ ... argv[]=/storage/docker/bin/registry-guard.sh ai-society-game ... ignore_errors=no
# ExecStartPre={ ... argv[]=/storage/docker/bin/docker-compose ... pull --quiet ... ignore_errors=yes
```

**How it was proved** (2026-12-09, no downtime invented for the test — the fault
was injected into the live file):

| Step | Result |
| --- | --- |
| guard run with a good config | `copy refreshed at .../registry-auth.json`, 128 B, mode 600 |
| `ghcr.io` stripped from a copy, then the guard | `credential restored in /tmp/g.json from /tmp/gcopy.json` |
| nothing anywhere | `no credential in ... and no copy in ...`, exit 0, file untouched |
| `nextcloud` (not guarded) | silence, exit 0 |
| **`ghcr.io` stripped from the live file** | `docker manifest inspect` → **unauthorized** (the fault reproduced) |
| guard on the live file, unit environment | `manifest: OK`, `compose pull` → both images **Pulled** |
| **fault injected again, then `systemctl restart`** | unit **active in 20 s**, `/api/health` ok, guard logged `credential restored` at `06:38:17`, world continued (tick 247 615 → 247 678, events 26 085 → 26 096, digest moved) |

## 2. The healer's second case

`/storage/docker/bin/dockerctl` (backup `dockerctl.bak-20261209`), inside `heal()`,
after the loop over containers and before `rm -f "$tmp" "$down"`:

```sh
  # 3) stack il cui unit e' fallito *prima* di creare un container (pull
  #    rifiutato, registro irraggiungibile al boot): il giro sopra legge i
  #    container e non lo vede, e lo stack resterebbe giu' finche' qualcuno non
  #    guarda. systemd resta la fonte di verita': si richiede lo start dell'unit.
  for d in "$STACKS"/*/; do
    [ -f "$d/docker-compose.yml" ] || continue
    s=$(basename "$d")
    [ "$(systemctl is-active "docker-compose@$s.service" 2>/dev/null)" = failed ] || continue
    [ -z "$(container_ids "$s")" ] || continue
    log "heal: unit docker-compose@$s failed senza container -> start"
    systemctl start "docker-compose@$s.service" >>"$LOG" 2>&1 || log "heal: start di $s fallito"
  done
```

Before it, `heal` only looked at **containers**: a unit that died before creating
one was invisible to the five-minute timer that runs it
(`docker-stacks-retry.timer`), which is why the outage lasted 44 minutes instead of
5. Proved by injecting the fault with a runtime drop-in
(`Environment=DOCKER_CONFIG=/tmp/nocreds`): `heal` logged
`unit ... failed senza container -> start`, the start failed while the fault stood
(correct), and a later `heal` after the fault was removed brought the unit back
(`Result=success`, `ExecMainStatus=0`).

## 3. Reinstalling, after a host reset

```sh
scp scripts/host/registry-guard.sh root@192.0.2.10:/storage/docker/bin/registry-guard.sh
ssh root@192.0.2.10 'chmod 755 /storage/docker/bin/registry-guard.sh'
ssh root@192.0.2.10 '/storage/docker/bin/registry-guard.sh ai-society-game'   # seeds the copy
```

then make sure the template carries the guard line before the pull (§1) and run
`systemctl daemon-reload`. The copy is seeded from a **working** config, so the
login must be in place first:

```sh
ssh root@192.0.2.10 'DOCKER_CONFIG=/storage/.docker docker login ghcr.io -u blastbeng'   # read:packages
```

`scripts/deploy.sh` now names that same directory for every docker call it makes on
the host (`HOST_DOCKER_CONFIG`, default `/storage/.docker`), so a deploy cannot
write a credential the boot will never see.

## 4. What this file does not claim

- **The writer is unknown.** The file is 1.9 kB of mutable JSON that any `docker`
  process on that host can rewrite; the surviving evidence is only that it was
  rewritten once without the registry entry. The guard makes the consequence
  harmless for this stack; it does not explain the cause, and this file does not
  invent one.
- **Nobody is told when the world is down.** `apps/server/src/alerts.ts` speaks
  through the MCP gateway, which this deployment runs with `MCP_ENABLED` unset (the
  game must be identical with the gateway off), and a dead server cannot report its
  own death. The 44 minutes were noticed by a session, not by an alert. A host
  watcher with its own bot is a declared next unit, not a claim (`README.md` §8).
