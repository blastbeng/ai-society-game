#!/bin/sh
# world-watch — tell the operator when the world stops answering.
#
# The server cannot report its own death: `apps/server/src/alerts.ts` speaks
# through the MCP gateway, which this deployment runs off by design (the game
# must be identical with the gateway off), and a dead process sends nothing.
# Measured 2026-12-09, session 137: 44 minutes of world lost to a stack unit
# that died before creating a container, noticed by a session and not by an
# alert. The healer now restarts such a unit; this script is the other half —
# the part that *says so*.
#
# Four rules, each one a failure that would otherwise be silent:
#
# - **One line per episode.** The probe runs every five minutes; a phone that
#   buzzes every five minutes is a phone that gets muted. A failure is announced
#   only after `WATCH_FAILS_BEFORE` consecutive failed probes (a restart is not
#   an outage), and while the world stays down it repeats at most once per
#   `WATCH_COOLDOWN_S` — the recovery is announced once, the moment it answers.
# - **Its own credential, outside the repository.** The bot token and the chat
#   are read from `$WATCH_ENV` (mode 600, on the host, never in the tree). The
#   token is handed to curl through `--config -` and never appears in `argv`,
#   so it is not readable in `ps` either.
# - **It never blocks anything.** Every probe and every send is bounded by a
#   timeout, the script always exits 0 and a send that fails is only logged: a
#   watcher that can fail a boot is worse than the fault it watches.
# - **It only reports.** It does not start the stack — that is the healer's job
#   (`dockerctl heal`, already on a five-minute timer). Two jobs, two owners.
#
# What it reads, and what it still cannot see. Three states, not two: the world
# is **down** (nothing answers), **stalled** (it answers, it is not paused, and
# the tick has held past the server's own `WORLD_STALL_SECONDS`) or **up**. The
# stalled state is read from `/api/status`, never guessed from a chronicle that
# may legitimately be quiet. What is still outside its reach is a process whose
# loop is blocked so completely that `/api/health` does not answer either — that
# is reported as *down*, which is what it looks like from the host. Declared in
# docs/ops/game-host.md.
#
# Installed at /storage/docker/bin/world-watch.sh, run by
# world-watch.timer (see docs/ops/game-host.md §4).
set -u

URL=${WATCH_URL:-http://127.0.0.1:18090/api/health}
STATUS_URL=${WATCH_STATUS_URL:-http://127.0.0.1:18090/api/status}
ENVFILE=${WATCH_ENV:-/storage/docker/configs/ai-society-game/alert.env}
STATE=${WATCH_STATE:-/storage/docker/state/world-watch}
LOG=${WATCH_LOG:-/storage/docker/logs/world-watch.log}
FAILS_BEFORE=${WATCH_FAILS_BEFORE:-2}
COOLDOWN_S=${WATCH_COOLDOWN_S:-21600}
TIMEOUT_S=${WATCH_TIMEOUT_S:-10}
DRY_RUN=${WATCH_DRY_RUN:-0}
UNIT=${WATCH_UNIT:-docker-compose@ai-society-game.service}

mkdir -p "$STATE" 2>/dev/null || true
mkdir -p "$(dirname "$LOG")" 2>/dev/null || true

log() {
  line="$(date '+%Y-%m-%d %H:%M:%S') world-watch: $*"
  echo "$line"
  printf '%s\n' "$line" >>"$LOG" 2>/dev/null || true
}

# --- the little state store -------------------------------------------------
get() { # get <file> <default>
  if [ -r "$STATE/$1" ]; then
    v=$(cat "$STATE/$1" 2>/dev/null)
    [ -n "$v" ] && { printf '%s' "$v"; return 0; }
  fi
  printf '%s' "$2"
}

put() { # put <file> <value>
  printf '%s' "$2" >"$STATE/$1" 2>/dev/null || true
}

is_int() {
  case ${1:-} in
    ''|*[!0-9]*) return 1 ;;
  esac
  return 0
}

duration() { # duration <seconds> -> "47 min" / "3 h 12 min"
  s=${1:-0}
  [ "$s" -lt 60 ] && { printf '%s s' "$s"; return 0; }
  m=$((s / 60))
  if [ "$m" -lt 60 ]; then
    printf '%s min' "$m"
    return 0
  fi
  printf '%s h %s min' "$((m / 60))" "$((m % 60))"
}

# --- the probe --------------------------------------------------------------
# Up means: HTTP 200 *and* the body says `"ok":true`. A gateway answering 502
# with an HTML page is not a healthy world.
probe() {
  body="$STATE/probe.json"
  code=$(curl -sS -m "$TIMEOUT_S" -o "$body" -w '%{http_code}' "$URL" 2>"$STATE/probe.err")
  rc=$?
  if [ "$rc" -eq 0 ] && [ "$code" = 200 ] && grep -q '"ok":true' "$body" 2>/dev/null; then
    return 0
  fi
  # The line goes to a phone: keep the fault short and free of curl's noise.
  reason=$(head -c 160 "$STATE/probe.err" 2>/dev/null | tr '\n' ' ' |
    sed -e 's/curl: ([0-9][0-9]*) //' -e 's/  */ /g' -e 's/ *$//' | cut -c1-120)
  [ -n "$reason" ] || reason="HTTP $code"
  printf '%s' "$code|$reason" >"$STATE/last_fault" 2>/dev/null || true
  return 1
}

last_fault() { cat "$STATE/last_fault" 2>/dev/null || printf '?|could not tell'; }

# --- the message ------------------------------------------------------------
send() { # send <text>; 0 when the gateway accepted it
  text=$1
  # WATCH_TAG is how a proof run says on the phone that it is a proof run.
  if [ -n "${WATCH_TAG:-}" ]; then
    text="$text
$WATCH_TAG"
  fi
  if [ "$DRY_RUN" = 1 ]; then
    printf 'world-watch: would send: %s\n' "$text"
    return 0
  fi
  if [ ! -r "$ENVFILE" ]; then
    log "no credential file at $ENVFILE — the alert was not sent"
    return 1
  fi
  # Read the two keys without eval: a config file is not shell code.
  token=$(sed -n 's/^TELEGRAM_BOT_TOKEN=//p' "$ENVFILE" 2>/dev/null | head -n1 | tr -d '\r')
  chat=$(sed -n 's/^TELEGRAM_CHAT_ID=//p' "$ENVFILE" 2>/dev/null | head -n1 | tr -d '\r')
  if [ -z "$token" ] || [ -z "$chat" ]; then
    log "credential file at $ENVFILE has no bot token or no chat — the alert was not sent"
    return 1
  fi
  # The token travels in the config file curl reads from stdin, never in argv.
  out=$(printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$token" |
    curl -sS -m 20 --config - \
      --data-urlencode "chat_id=$chat" \
      --data-urlencode "text=$text" 2>&1)
  rc=$?
  if [ "$rc" -eq 0 ] && printf '%s' "$out" | grep -q '"ok":true'; then
    # The id is the proof the phone was reached; the token is never echoed.
    mid=$(printf '%s' "$out" | grep -o '"message_id":[0-9]*' | head -n1 | tr -d '"')
    log "delivered ${mid:-message}"
    return 0
  fi
  log "delivery failed (curl $rc): $(printf '%s' "$out" | head -c 200)"
  return 1
}

unit_state() {
  s=$(systemctl is-active "$UNIT" 2>/dev/null)
  [ -n "$s" ] || s="unknown"
  printf '%s' "$s"
}

# --- the cycle --------------------------------------------------------------
now=$(date +%s)
fails=$(get fails 0)
is_int "$fails" || fails=0
announced=$(get announced up)

if probe; then
  put fails 0
  # A process that answers is not a world that moves (session 154, issue #20).
  # The status endpoint carries the numbers: the tick, whether it is paused (a
  # legitimate stop), and how long the tick has held against the server's own
  # threshold. Reading them is what lets this probe say "stalled" instead of
  # "up", and keeps it from calling a paused world a fault.
  st=$(curl -sS -m "$TIMEOUT_S" "$STATUS_URL" 2>/dev/null | head -c 2000)
  tip=$(printf '%s' "$st" | grep -o '"tick":[0-9.]*' | head -n1 | tr -d '"')
  ev=$(printf '%s' "$st" | grep -o '"events":[0-9]*' | head -n1 | tr -d '"')
  held=$(printf '%s' "$st" | grep -o '"unmovedSeconds":[0-9.]*' | head -n1 | sed 's/.*://')
  limit=$(printf '%s' "$st" | grep -o '"thresholdSeconds":[0-9.]*' | head -n1 | sed 's/.*://')
  paused=0
  printf '%s' "$st" | grep -q '"paused":true' && paused=1
  stalled=0
  printf '%s' "$st" | grep -q '"stalled":true' && stalled=1

  if [ "$stalled" = 1 ]; then
    if [ "$announced" != stalled ]; then
      put since_epoch "$now"
      put since_text "$(date '+%Y-%m-%d %H:%M %Z')"
      text="🟠 ai-society-game: the world answers but is NOT moving
tick $tip held for ${held:-?} s (threshold ${limit:-?} s)
stalled since $(get since_text '?')
unit $UNIT: $(unit_state)"
    else
      last=$(get last_sent 0)
      is_int "$last" || last=0
      wait_left=$((COOLDOWN_S - (now - last)))
      if [ "$wait_left" -gt 0 ]; then
        log "still stalled (tick $tip, held ${held:-?} s), quiet for another $(duration "$wait_left")"
        exit 0
      fi
      since=$(get since_epoch "$now")
      is_int "$since" || since=$now
      text="🟠 ai-society-game: STILL not moving
tick $tip held for ${held:-?} s (threshold ${limit:-?} s)
stalled for $(duration "$((now - since))") (since $(get since_text '?'))
unit $UNIT: $(unit_state)"
    fi
    if send "$text"; then
      log "told: world stalled (tick $tip, held ${held:-?} s)"
      put announced stalled
      put last_sent "$now"
    else
      log "world stalled (tick $tip) but the line did not go out"
    fi
    exit 0
  fi

  if [ "$announced" = down ]; then
    since=$(get since_epoch "$now")
    is_int "$since" || since=$now
    down_for=$((now - since))
    seen=$(get since_text '?')
    text="🟢 ai-society-game: the world is answering again
down for $(duration "$down_for") (since $seen)
$tip $ev
unit $UNIT: $(unit_state)"
    if send "$text"; then
      log "recovered after $(duration "$down_for") — told"
      put announced up
      put last_sent "$now"
    fi
  elif [ "$announced" = stalled ]; then
    since=$(get since_epoch "$now")
    is_int "$since" || since=$now
    text="🟢 ai-society-game: the world is moving again
it was stuck for $(duration "$((now - since))") (since $(get since_text '?'))
$tip $ev
unit $UNIT: $(unit_state)"
    if send "$text"; then
      log "moving again after $(duration "$((now - since))") — told"
      put announced up
      put last_sent "$now"
    fi
  elif [ "$paused" = 1 ]; then
    log "world up (paused at $tip)"
  else
    log "world up"
  fi
  exit 0
fi

fails=$((fails + 1))
put fails "$fails"
fault=$(last_fault)

if [ "$fails" -lt "$FAILS_BEFORE" ]; then
  log "probe failed ($fails/$FAILS_BEFORE), not yet an outage: $fault"
  exit 0
fi

if [ "$announced" = down ]; then
  last=$(get last_sent 0)
  is_int "$last" || last=0
  since=$(get since_epoch "$now")
  is_int "$since" || since=$now
  down_for=$((now - since))
  wait_left=$((COOLDOWN_S - (now - last)))
  if [ "$wait_left" -gt 0 ]; then
    log "still down ($(duration "$down_for")), quiet for another $(duration "$wait_left")"
    exit 0
  fi
  text="🔴 ai-society-game: STILL down
down for $(duration "$down_for") (since $(get since_text '?'))
last probe: $fault
unit $UNIT: $(unit_state)"
else
  put since_epoch "$now"
  put since_text "$(date '+%Y-%m-%d %H:%M %Z')"
  text="🔴 ai-society-game: the world is NOT answering
$URL → $fault
down since $(get since_text '?') ($fails failed probes, ${TIMEOUT_S}s timeout each)
unit $UNIT: $(unit_state)"
fi

if send "$text"; then
  log "told: world down ($fault, unit $(unit_state))"
  put announced down
  put last_sent "$now"
else
  log "world down ($fault) but the line did not go out"
fi

exit 0
