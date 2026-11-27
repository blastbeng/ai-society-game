#!/usr/bin/env bash
# Deploy to the hybrid host: the world lives in RAM there and the durable copy is
# a snapshot the server uploads (see apps/server/src/backup.ts).
#
# This host does not build. The images come from the build host, are loaded into
# the remote daemon, and only then is the stack restarted — the restart is the
# moment the restore path runs, so it must not happen on an image that was not
# built from this commit.
#
#   DEPLOY_HOST=root@192.0.2.10 DEPLOY_STACK=ai-society-game ./scripts/deploy-remote.sh
#
# The stack directory is the host's convention (`/storage/docker/stacks/<name>/`,
# one `docker-compose.yml` and one `.env` next to it, started by
# `systemctl restart docker-compose@<name>`). The `.env` is *not* transported:
# it holds keys and belongs to the host.
set -euo pipefail
cd "$(dirname "$0")/.."

DEPLOY_HOST="${DEPLOY_HOST:-root@192.0.2.10}"
DEPLOY_STACK="${DEPLOY_STACK:-ai-society-game}"
STACK_DIR="${STACK_DIR:-/storage/docker/stacks/$DEPLOY_STACK}"
WEB_PORT="${WEB_PORT:-18090}"
IMAGES=("blastbeng/ai-society-game-server:latest" "blastbeng/ai-society-game-web:latest")

say() { printf '\n== %s\n' "$1"; }

say "build ($DEPLOY_HOST)"
PLATFORM="${PLATFORM:-linux/amd64}" ./scripts/build.sh

say "carry the images"
# `docker save | zstd | ssh | docker load`: one stream, no registry, no temporary
# file on either host. The remote stack never pulls (see `pull_policy: never`).
docker save "${IMAGES[@]}" | zstd -T0 -3 -q | ssh -o ConnectTimeout=15 "$DEPLOY_HOST" 'zstd -d -q | docker load'

say "carry the compose file"
ssh -o ConnectTimeout=15 "$DEPLOY_HOST" "mkdir -p '$STACK_DIR'"
scp -q docker-compose.yml "$DEPLOY_HOST:$STACK_DIR/docker-compose.yml"

say "restart the stack"
# Never `docker compose up -d`: the unit is the only supported entry point, and
# its ExecStop brings the old container down before the new one opens the world.
ssh -o ConnectTimeout=15 "$DEPLOY_HOST" "systemctl restart docker-compose@$DEPLOY_STACK"

say "wait for the world"
url="http://${DEPLOY_HOST#*@}:$WEB_PORT/api/health"
for _ in $(seq 1 90); do
  if curl -fsS -m 3 "$url"; then echo; break; fi
  sleep 2
done
curl -fsS -m 5 "http://${DEPLOY_HOST#*@}:$WEB_PORT/api/status" | head -c 600
echo
