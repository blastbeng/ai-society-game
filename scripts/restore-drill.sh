#!/usr/bin/env bash
# Restore drill: prove a cold boot into an empty RAM volume restores the world
# from a snapshot, and prove a broken snapshot is refused rather than served as
# an empty world.
#
# The drill never touches the live host, the live database or the cloud: its
# "remote" is a directory under a temporary workspace exposed to rclone as a
# local remote, and every container has its own /data. The small fixture world
# is generated on the spot by the image under test (seed `restore-drill`, a few
# seconds), paused at a known minute so the restored tick, event count and
# digest can be compared exactly. No snapshot of the live world is ever read or
# stored.
#
#   ./scripts/restore-drill.sh ais-server:restore-drill
#
# Requires docker, curl and node (the CI runner's own toolchain).
set -euo pipefail

IMAGE="${1:-${IMAGE:-ais-server:restore-drill}}"
PORT="${DRILL_PORT:-18091}"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/ais-restore-drill.XXXXXX")"
NAMES=(
  ais-drill-seed
  ais-drill-fixture
  ais-drill-good
  ais-drill-corrupt
  ais-drill-truncated
)
cleanup() {
  for name in "${NAMES[@]}"; do docker rm -f "$name" >/dev/null 2>&1 || true; done
  rm -rf "$WORK" >/dev/null 2>&1 || true
}
trap cleanup EXIT

say() { printf '\n== %s\n' "$1"; }
die() { printf '\nrestore-drill: %s\n' "$1" >&2; exit 1; }

json_field() { # file, dotted path
  node -e '
  const fs = require("node:fs");
  const j = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  let v = j;
  for (const key of process.argv[2].split(".")) v = v == null ? undefined : v[key];
  process.stdout.write(String(v ?? ""));
  ' "$1" "$2"
}

wait_health() { # container name
  local name="$1"
  for _ in $(seq 1 90); do
    if curl -fsS -m 2 "http://127.0.0.1:$PORT/api/health" -o "$WORK/health.json"; then
      grep -q '"ok":true' "$WORK/health.json" || die "$name answered /api/health without ok: $(cat "$WORK/health.json")"
      grep -q '"db":"ok"' "$WORK/health.json" || die "$name answered /api/health without db ok: $(cat "$WORK/health.json")"
      grep -q '"stalled":false' "$WORK/health.json" || die "$name answered /api/health with stalled: $(cat "$WORK/health.json")"
      return 0
    fi
    if ! docker ps --format '{{.Names}}' | grep -qx "$name"; then
      docker logs "$name" 2>&1 | tail -40 || true
      die "$name exited before answering /api/health"
    fi
    sleep 1
  done
  docker logs "$name" 2>&1 | tail -40 || true
  die "$name did not answer /api/health in 90 s"
}

stop_container() { # container name
  docker stop -t 30 "$1" >/dev/null
  docker rm "$1" >/dev/null
}

status() { # output file
  curl -fsS -m 5 "http://127.0.0.1:$PORT/api/status" -o "$1"
}

say "image under test: $IMAGE"
docker image inspect "$IMAGE" >/dev/null 2>&1 || die "no image $IMAGE — build it first"

mkdir -p "$WORK/remote/history" "$WORK/data" "$WORK/remote-corrupt" "$WORK/remote-truncated"
chmod 777 "$WORK/remote" "$WORK/remote/history" "$WORK/data" "$WORK/remote-corrupt" "$WORK/remote-truncated"
cat > "$WORK/rclone.conf" <<'EOF'
[drill]
type = local
EOF
chmod 644 "$WORK/rclone.conf"

# ---------------------------------------------------------------------------
# 1. A small world, made by the image itself, and kept on a directory the
#    fixture containers can open again. BACKUP_REMOTE is empty here because a
#    configured remote and an empty /data is exactly the refusal the drill
#    tests later; the first run is how a fresh world is created.
# ---------------------------------------------------------------------------
say '1/4 a fresh fixture world'
docker run -d --name ais-drill-seed \
  -p "127.0.0.1:$PORT:8080" \
  -v "$WORK/data:/data" \
  -e DATA_DIR=/data -e PORT=8080 -e WORLD_SEED=restore-drill \
  -e BACKUP_REMOTE= -e MCP_ENABLED=0 -e LOG_LEVEL=warn \
  "$IMAGE" >/dev/null
wait_health ais-drill-seed
tick=0
for _ in $(seq 1 30); do
  status "$WORK/seed.json"
  tick="$(json_field "$WORK/seed.json" world.tick)"
  if node -e 'process.exit(Number(process.argv[1]) > 0 ? 0 : 1)' "$tick"; then break; fi
  sleep 1
done
node -e 'process.exit(Number(process.argv[1]) > 0 ? 0 : 1)' "$tick" || die 'the fresh world did not advance its tick'
stop_container ais-drill-seed
test -s "$WORK/data/world.db" || die 'the fresh world was not saved to /data/world.db'

# ---------------------------------------------------------------------------
# 2. The same world, opened with the durable copy switched on and paused at a
#    known minute. Stopping it gracefully freezes a VACUUM INTO snapshot and
#    uploads it through the real rclone binary to the local remote.
# ---------------------------------------------------------------------------
say '2/4 freeze and upload the fixture snapshot'
docker run -d --name ais-drill-fixture \
  -p "127.0.0.1:$PORT:8080" \
  -v "$WORK/data:/data" \
  -v "$WORK/rclone.conf:/rclone.conf:ro" \
  -v "$WORK/remote:/remote" \
  -e DATA_DIR=/data -e PORT=8080 -e WORLD_SEED=restore-drill \
  -e BACKUP_REMOTE=drill:/remote -e RCLONE_CONFIG=/rclone.conf \
  -e BACKUP_SNAPSHOT_SECONDS=900 -e BACKUP_KEEP_LOCAL=3 -e BACKUP_KEEP_HISTORY=3 \
  -e MCP_ENABLED=0 -e LOG_LEVEL=warn -e COOKIE_SECURE=0 \
  "$IMAGE" >/dev/null
wait_health ais-drill-fixture

# The fresh world's placeholder administrator (owner@example.com / default) is
# put through the real onboarding once, then pauses the world so the restored
# state is compared at an exact minute instead of racing the ticker.
JAR="$WORK/cookies.txt"
DRILL_PASSWORD="DrillPass$(date +%s)Restore"
curl -fsS -m 10 -c "$JAR" -H 'content-type: application/json' \
  -d '{"email":"owner@example.com","password":"default"}' \
  "http://127.0.0.1:$PORT/api/auth/login" >/dev/null
curl -fsS -m 10 -b "$JAR" -c "$JAR" -H 'content-type: application/json' \
  -d "{\"currentPassword\":\"default\",\"newPassword\":\"$DRILL_PASSWORD\"}" \
  "http://127.0.0.1:$PORT/api/auth/password" >/dev/null
curl -fsS -m 10 -b "$JAR" -H 'content-type: application/json' \
  -d '{"speed":1,"paused":true}' \
  "http://127.0.0.1:$PORT/api/world/speed" >/dev/null
status "$WORK/before.json"
sleep 1
status "$WORK/before-again.json"
node -e '
const fs = require("node:fs");
const a = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const b = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (a.world.paused !== true) { console.error("the fixture world did not pause"); process.exit(1); }
if (a.world.tick !== b.world.tick) { console.error("the paused fixture world moved: " + a.world.tick + " → " + b.world.tick); process.exit(1); }
if (typeof a.digest !== "string" || a.digest.length === 0) { console.error("no digest in /api/status"); process.exit(1); }
if (!Number.isFinite(a.world.tick) || a.world.tick <= 0) { console.error("bad tick: " + a.world.tick); process.exit(1); }
' "$WORK/before.json" "$WORK/before-again.json" || die 'the fixture world was not paused at a known minute'
stop_container ais-drill-fixture

HISTORY="$(ls "$WORK/remote/history" | grep -E '\.db\.gz$' | grep -v '\.mem\.db\.gz$' | tail -n 1 || true)"
test -n "$HISTORY" && test -s "$WORK/remote/history/$HISTORY" || die 'no history snapshot reached the local remote'
test -s "$WORK/remote/world.db.gz" || die 'no world.db.gz reached the local remote'
test -s "$WORK/remote/memory.db.gz" || die 'no memory.db.gz reached the local remote'
test -s "$WORK/remote/app.secret" || die 'no app.secret reached the local remote'
SIZE="$(stat -c %s "$WORK/remote/world.db.gz")"
node -e 'const n=Number(process.argv[1]); if (!(n > 0 && n < 20_000_000)) { console.error("fixture snapshot is not small: " + n + " B"); process.exit(1); }' "$SIZE" \
  || die "fixture snapshot too large: $SIZE B"
TICK="$(json_field "$WORK/before.json" world.tick)"
EVENTS="$(json_field "$WORK/before.json" events)"
DIGEST="$(json_field "$WORK/before.json" digest)"
printf '  fixture snapshot: %s B, tick %s, events %s, digest %s\n' "$SIZE" "$TICK" "$EVENTS" "$DIGEST"
gzip -dc "$WORK/remote/world.db.gz" > "$WORK/fixture-snapshot.db"
node -e '
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(process.argv[1], { readOnly: true });
console.log("  DEBUG snapshot events:", JSON.stringify(db.prepare("SELECT id, tick, kind FROM events ORDER BY id DESC LIMIT 6").all()));
db.close();
' "$WORK/fixture-snapshot.db" || true

# ---------------------------------------------------------------------------
# 3. A cold boot into an empty tmpfs volume, the deployment's own arrangement.
#    The world must come back from `latest`, answer both endpoints, and carry
#    the exact tick, event count and digest the fixture snapshot held.
# ---------------------------------------------------------------------------
say '3/4 cold boot into an empty RAM volume restores the snapshot'
docker run -d --name ais-drill-good \
  -p "127.0.0.1:$PORT:8080" \
  --tmpfs /data:rw,size=512m,mode=1777 \
  -v "$WORK/rclone.conf:/rclone.conf:ro" \
  -v "$WORK/remote:/remote" \
  -e DATA_DIR=/data -e PORT=8080 -e WORLD_SEED=restore-drill \
  -e BACKUP_REMOTE=drill:/remote -e RCLONE_CONFIG=/rclone.conf \
  -e MCP_ENABLED=0 -e LOG_LEVEL=info -e COOKIE_SECURE=0 \
  "$IMAGE" >/dev/null
wait_health ais-drill-good
docker logs ais-drill-good > "$WORK/good.log" 2>&1 || true
if ! grep -q 'world restored from latest' "$WORK/good.log"; then
  cat "$WORK/good.log" >&2
  die 'the cold boot did not report a restore from latest'
fi
status "$WORK/restored.json"
docker exec ais-drill-good node -e '
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync("/data/world.db", { readOnly: true });
console.log("  DEBUG restored events:", JSON.stringify(db.prepare("SELECT id, tick, kind FROM events ORDER BY id DESC LIMIT 6").all()));
db.close();
' || true
node -e '
const fs = require("node:fs");
const before = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const after = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
let bad = false;
const same = (name, a, b) => {
  if (a !== b) { console.error("restored " + name + " differs: " + a + " → " + b); bad = true; }
  else console.log("  restored " + name + ": " + b);
};
same("tick", before.world.tick, after.world.tick);
same("events", before.events, after.events);
same("digest", before.digest, after.digest);
same("paused", before.world.paused, after.world.paused);
if (after.ok !== true) { console.error("restored world is not ok: " + JSON.stringify(after)); bad = true; }
process.exit(bad ? 1 : 0);
' "$WORK/before.json" "$WORK/restored.json" || die 'the restored world does not match the fixture snapshot'
stop_container ais-drill-good

# ---------------------------------------------------------------------------
# 4. A corrupted and a truncated snapshot must both be refused with a named
#    error, never served as an empty world. The history folder is absent in
#    these copies so the fallback order cannot quietly find the good snapshot.
# ---------------------------------------------------------------------------
say '4/4 a corrupted and a truncated snapshot are refused'
printf 'not a sqlite database\n' | gzip -c > "$WORK/remote-corrupt/world.db.gz"
head -c $(( $(stat -c %s "$WORK/remote/history/$HISTORY") / 2 )) "$WORK/remote/history/$HISTORY" > "$WORK/remote-truncated/world.db.gz"
chmod 644 "$WORK/remote-corrupt/world.db.gz" "$WORK/remote-truncated/world.db.gz"

expect_refusal() { # container, host remote dir, required log phrase, label
  local name="$1" remote="$2" want="$3" label="$4"
  docker run -d --name "$name" \
    -p "127.0.0.1:$PORT:8080" \
    --tmpfs /data:rw,size=512m,mode=1777 \
    -v "$WORK/rclone.conf:/rclone.conf:ro" \
    -v "$remote:/remote:ro" \
    -e DATA_DIR=/data -e PORT=8080 -e WORLD_SEED=restore-drill \
    -e BACKUP_REMOTE=drill:/remote -e RCLONE_CONFIG=/rclone.conf \
    -e MCP_ENABLED=0 -e LOG_LEVEL=info \
    "$IMAGE" >/dev/null
  local exited=0
  for _ in $(seq 1 30); do
    if ! docker ps --format '{{.Names}}' | grep -qx "$name"; then exited=1; break; fi
    if curl -fsS -m 1 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
      docker logs "$name" >&2 || true
      docker rm -f "$name" >/dev/null 2>&1 || true
      die "$label: the server served /api/health instead of refusing the broken snapshot"
    fi
    sleep 1
  done
  if [ "$exited" = 0 ]; then
    docker logs "$name" >&2 || true
    docker rm -f "$name" >/dev/null 2>&1 || true
    die "$label: the server did not refuse the broken snapshot (still running after 30 s)"
  fi
  local code
  code="$(docker inspect --format '{{.State.ExitCode}}' "$name")"
  docker logs "$name" > "$WORK/$label.log" 2>&1 || true
  docker rm "$name" >/dev/null 2>&1 || true
  [ "$code" != '0' ] || { cat "$WORK/$label.log" >&2; die "$label: the server exited 0 on a broken snapshot"; }
  if ! grep -q "$want" "$WORK/$label.log"; then
    cat "$WORK/$label.log" >&2
    die "$label: the refusal did not name '$want'"
  fi
  if grep -q 'world restored from' "$WORK/$label.log"; then
    cat "$WORK/$label.log" >&2
    die "$label: the server claimed a restore from a broken snapshot"
  fi
  printf '  %s refused (exit %s): %s\n' "$label" "$code" "$(grep -m1 'no world to restore' "$WORK/$label.log" | sed 's/^[[:space:]]*//')"
}

expect_refusal ais-drill-corrupt "$WORK/remote-corrupt" 'integrity check failed' corrupt
expect_refusal ais-drill-truncated "$WORK/remote-truncated" 'no world to restore' truncated

say 'restore drill green'
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  {
    echo '### Restore drill'
    echo ''
    echo "- good snapshot: restored into an empty tmpfs volume — tick **$TICK**, events **$EVENTS**, digest \`$DIGEST\` (fixture **$SIZE B**)"
    echo '- corrupted snapshot: refused, named `integrity check failed`, never served'
    echo '- truncated snapshot: refused, named `no world to restore`, never served'
    echo '- no live host, live database or cloud remote was touched'
  } >> "$GITHUB_STEP_SUMMARY"
fi
