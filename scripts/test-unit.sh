#!/usr/bin/env bash
# Unit tests, watched: nothing the suites write may land in the run directory.
#
# A suite builds its world in a temporary directory by naming its own `dbFile`.
# It used to still open the memory store and the app secret of the directory the
# run was started from, because those two paths came from `DATA_DIR` and not from
# the database it was given. On this machine that directory is `./data`, which the
# container mounts at `/data`, so `npm test` wrote bodies' memories into the
# shipped world and `forgetWorld` deleted from them — 844 records became 6
# (session 75). `worldPaths` closes the hole; this watch keeps it closed.
#
# How it watches:
#   a game-server container running   → skipped, and said so. `data/` is supposed
#                                       to change under its own writer, so a
#                                       comparison there would prove nothing.
#   no `data/` directory              → a sentinel is planted for the run and the
#                                       directory is removed afterwards. A suite
#                                       that reaches the run directory is caught
#                                       even on a host that ships no world.
#   `data/` exists, nothing running   → its hashes must come back identical.
set -euo pipefail
cd "$(dirname "$0")/.."

planted=0

server_running() { docker ps --format '{{.Names}}' 2>/dev/null | grep -q 'game-server'; }

snapshot() {
  find data -type f -print0 2>/dev/null | sort -z | xargs -0 -r sha256sum
}

if server_running; then
  echo 'watch skipped: a game-server container is running and writes data/ itself'
  npm test
  exit $?
fi

if [ ! -d data ]; then
  mkdir -p data
  printf 'the watch planted this; a test run must not write here\n' > data/WATCH.txt
  planted=1
fi

before="$(snapshot)"
set +e
npm test
status=$?
set -e
after="$(snapshot)"

if [ "$planted" = 1 ]; then
  rm -rf data
fi

if [ "$before" != "$after" ]; then
  echo 'FAIL: data/ changed during the run — a suite reached the directory it was run from' >&2
  diff <(printf '%s\n' "$before") <(printf '%s\n' "$after") >&2 || true
  exit 1
fi

if [ "$status" -ne 0 ]; then
  exit "$status"
fi
echo 'watch ok: data/ is byte-identical after the run'
