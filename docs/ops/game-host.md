# The game host — the files that live outside this repository

> **Moved on 2026-12-23 (D104).** The world now runs on an ARM64 Linux host: the
> stack directory is `/opt/docker/compose/ai-society-game`, the unit comes from
> `/usr/lib/systemd/system/docker-compose@.service` (`docker compose up
> --abort-on-container-exit`, as an unprivileged user; the deploy restarts it
> with `sudo -n systemctl restart docker-compose@ai-society-game`), the live
> world is the tmpfs `/opt/docker/ram/ai-society-game`. The images are one
> manifest list carrying `linux/amd64` and `linux/arm64`. Sections 1–3 below
> describe the **previous** game host — a LibreELEC host whose systemd template
> lived under `/storage` — and are kept as the record of the two faults they
> fixed (the registry guard and the healer's case for a unit that failed before
> creating a container); reinstall them there, not on the new host, and re-check
> what the new host's unit needs before assuming either is in place.

Some of what keeps the world alive is not in the tree, by design (no secrets, no
host-specific configuration in the repository). This file is the copy that makes
those parts reviewable and reinstallable: what is on `192.0.2.10`, what each
piece protects, and how to prove it still works.

Sections 1–3 were installed on **2026-12-09 (session 137)**, after a reboot left the
world down for 44 minutes with no container to heal. Section 4 is the other half of
that fault, installed the same day (**session 139**): the part that *says so*. The
scripts themselves are versioned in
[`scripts/host/`](../../scripts/host/) — `registry-guard.sh` and `world-watch.sh`.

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

## 4. The watcher — the world telling a phone it is down

**What was missing.** Section 2 made the healer *see* a stack that died before
creating a container; nothing yet made anybody *hear* it. `apps/server/src/alerts.ts`
speaks through the MCP gateway, which this deployment runs off by design
(`MCP_ENABLED` unset — the game must be identical with the gateway off), and a dead
server cannot report its own death. The 44 minutes were noticed by a session.

**The watcher.** `/storage/docker/bin/world-watch.sh` (installed copy of
[`scripts/host/world-watch.sh`](../../scripts/host/world-watch.sh), mode 755), run by
`world-watch.timer` every five minutes. `sh` + `curl` + `grep`, no runtime of its own,
**independent of the stack** (no `After=`/`BindsTo=` on `docker-compose@…`), so it runs
while the world is down, which is the only time it matters.

Its state machine, each rule a failure that would otherwise stay silent:

| Rule | Value | Why |
| --- | --- | --- |
| up means | HTTP 200 **and** `"ok":true` in `/api/health` | a proxy answering 502 with HTML is not a healthy world |
| stalled means | it answers, `/api/status` says `"stalled":true` | the tick is the only thing that says the world is alive (session 154) |
| a failure is an outage after | `WATCH_FAILS_BEFORE` = 2 probes (5 min apart) | a restart or a deploy is not an outage |
| one line per episode | the down (or stalled) line, then at most one repeat per `WATCH_COOLDOWN_S` = 6 h | a phone that buzzes every five minutes gets muted |
| recovery | one line, the moment a probe answers (or the tick moves again) | silence after an outage is the same fault again |
| every probe and every send | bounded (`WATCH_TIMEOUT_S` 10 s, send 20 s) and the script **always exits 0** | a watcher that can fail a boot is worse than the fault |

**Three states, not two.** A process that answers is not a world that moves: the
server publishes the age of its own tick (`stall` in `/api/status`, the rule in
`apps/server/src/stall.ts`), and this probe reads it. A **paused** world
(`"paused":true`) is a legitimate stop and is logged as `world up (paused at …)`;
a world that is unpaused and has held its tick past `WORLD_STALL_SECONDS` is
announced as *stalled*, once, with the tick and the age, and announced again as
*moving* when it recovers. The server says the same thing about itself in one
warning line and in `/api/health → stalled`, for any monitor that never reads
this script.

It only **reports**: it never starts the stack (that is `dockerctl heal`, section 2).
Its state (`fails`, `announced`, `since_epoch`, `since_text`, `last_sent`) is five tiny
files under `/storage/docker/state/world-watch/`; it logs to
`/storage/docker/logs/world-watch.log` and to the journal.

**The credential.** The bot token and the chat id live in
`/storage/docker/configs/ai-society-game/alert.env`, **mode 600, root, outside this
repository** — the same pattern as `registry-auth.json` and `rclone.conf`. It is the
notify bot this environment already uses (`TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`), so
the alert arrives on the phone that already receives the session notifications; what
matters is that the game host holds its own copy and does **not** depend on the MCP
gateway, the media host or this repository. The token is handed to curl through
`--config -` (read from stdin), so it never appears in `argv` and therefore never in
`ps`; the script never prints it, and the only thing it logs about a delivery is the
message id.

**Install / reinstall.**

```sh
scp scripts/host/world-watch.sh root@192.0.2.10:/storage/docker/bin/world-watch.sh
ssh root@192.0.2.10 'chmod 755 /storage/docker/bin/world-watch.sh'
# the credential, from wherever the bot token lives (never printed, never committed):
printf 'TELEGRAM_BOT_TOKEN=%s\nTELEGRAM_CHAT_ID=%s\n' "$TOKEN" "$CHAT" |
  ssh root@192.0.2.10 'umask 077; mkdir -p /storage/docker/configs/ai-society-game
    cat > /storage/docker/configs/ai-society-game/alert.env
    chmod 600 /storage/docker/configs/ai-society-game/alert.env'
```

then the two units, `/storage/.config/system.d/world-watch.service` (`Type=oneshot`,
`ExecStart=/storage/docker/bin/world-watch.sh`, `TimeoutStartSec=120`, `Nice=10`) and
`world-watch.timer`:

```ini
[Timer]
OnBootSec=5min
OnUnitActiveSec=5min
AccuracySec=30s
Unit=world-watch.service
```

with `systemctl daemon-reload && systemctl enable --now world-watch.timer`. The probe
reads `http://127.0.0.1:18090/api/health` — the **published** port; if `WEB_PORT` in
the stack's `.env` ever changes, pass `WATCH_URL` in the unit as well.

**How it was proved** (2026-12-09, session 139 — no downtime invented: the down arm
was the probe pointed at a closed port, which is exactly what "nothing is listening"
looks like from the host):

| Step | Result |
| --- | --- |
| world up, fresh state | `world up`, no message, exit 0 |
| one failed probe | `probe failed (1/2), not yet an outage`, no message |
| second failed probe | **one** message delivered — `delivered message_id:37626` |
| a third failed probe, same state | `still down (0 s), quiet for another 6 h 0 min` — suppressed |
| the probe answering again | **one** recovery message: `down for … (since …)`, `tick:… events:…`, unit state |
| the probe answering again, second run | `world up` — silent |
| installed unit, first run | `Result=success`, `ExecMainStatus=0`, `world-watch: world up` |
| timer | `list-timers`: `world-watch.timer` **NEXT 09:27:01**, last trigger 09:22:01 — scheduled every 5 min |
| **the timer firing on its own** | it triggered at **09:27:18**, logged `world up`, sent nothing, and scheduled **09:32:18** — the cadence is real, not just configured |

The two test messages carried a `WATCH_TAG` line saying they were delivery tests, so a
phone that buzzed at 09:21:22 and 09:21:23 could not be mistaken for a real outage.

**What it does not cover** (declared, not implied):
- **A world that answers but does not advance.** A paused world is legitimate
  (`paused:true` is a normal admin state) and a quiet one goes twenty minutes without an
  event, so "no progress" is not a signal this probe can trust. It reads health, not
  the clock of the world; `tick`/`events` in the recovery line are for the human.
- **The game host itself being off, or having no route to Telegram.** Then nothing is
  sent, by construction — the watcher is on the machine it watches. A second watcher
  outside that host is a different unit, not this one.
- **A revoked or rotated bot token.** The next real outage logs
  `delivery failed (curl 22): …` (or Telegram's own `401`), and the state does not move
  to `down`, so it keeps trying on every probe. The log is the alarm about the alarm.

## 5. What this file does not claim

- **The writer is unknown.** The file is 1.9 kB of mutable JSON that any `docker`
  process on that host can rewrite; the surviving evidence is only that it was
  rewritten once without the registry entry. The guard makes the consequence
  harmless for this stack; it does not explain the cause, and this file does not
  invent one.
- **The 44 minutes are now covered, and only by a host-side watcher.** Since session
  139 a phone is told when the world stops answering (§4), which is the half
  `apps/server/src/alerts.ts` cannot do: it speaks through the MCP gateway, this
  deployment runs with `MCP_ENABLED` unset (the game must be identical with the gateway
  off), and a dead server cannot report its own death. What is still not covered is
  written in §4, item by item: a world that answers while the tick is stopped, the game
  host being off altogether, and a revoked credential (which is logged, not alarmed).
