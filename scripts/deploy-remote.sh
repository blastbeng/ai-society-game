#!/usr/bin/env bash
# Deploy to the hybrid host: the world lives in RAM there and the durable copy is
# a snapshot the server uploads (see apps/server/src/backup.ts).
#
# Run this **on the host that can reach both machines** — the deck, the Raspberry
# Pi, the machine you are sitting at. The two ends cannot see each other:
#
#   you ──> build host (192.0.2.12, x86, 16 cores)   builds the images
#    └───> deploy host (192.0.2.10, x86, 4 cores)   runs them
#
# The build host carries no world and the deploy host carries no toolchain, so
# neither can do the other's job. This script is the only place they meet.
#
#   ./scripts/deploy-remote.sh
#   BUILD_HOST=ops@192.0.2.12 DEPLOY_HOST=root@192.0.2.10 ./scripts/deploy-remote.sh
#
# What it will not do: build for the wrong architecture (the images are tagged
# for `linux/amd64` and the far end is x86), pull from a registry (the stack runs
# with `pull_policy: never`), or restart the stack on an image that was not built
# from this commit — the build reads the build host's checkout, which is pulled
# from the mirror first.
set -euo pipefail
cd "$(dirname "$0")/.."

BUILD_HOST="${BUILD_HOST:-ops@192.0.2.12}"
DEPLOY_HOST="${DEPLOY_HOST:-root@192.0.2.10}"
REMOTE_DIR="${REMOTE_DIR:-/home/ops/ai-society-game}"
DEPLOY_STACK="${DEPLOY_STACK:-ai-society-game}"
STACK_DIR="${STACK_DIR:-/storage/docker/stacks/$DEPLOY_STACK}"
PLATFORM="${PLATFORM:-linux/amd64}"
WEB_PORT="${WEB_PORT:-18090}"
SSH="ssh -o ConnectTimeout=15"
IMAGES=(blastbeng/ai-society-game-server:latest blastbeng/ai-society-game-web:latest)

say() { printf '\n== %s\n' "$1"; }

say "build on $BUILD_HOST ($PLATFORM)"
# The build host pulls from its own mirror; it must be the commit pushed here, or
# the deploy would carry somebody else's work. `--ff-only`: if that checkout has
# diverged the deploy stops and says so, and no work is discarded to make it fit.
$SSH "$BUILD_HOST" "cd $REMOTE_DIR && git fetch -q origin && git merge --ff-only -q origin/main && git log --oneline -1"
$SSH "$BUILD_HOST" "cd $REMOTE_DIR && npm install --include=dev --no-audit --no-fund >/dev/null && npm run typecheck && npm test && npm run build >/dev/null"
$SSH "$BUILD_HOST" "cd $REMOTE_DIR && for i in server web; do docker build --platform $PLATFORM -f apps/\$i/Dockerfile -t blastbeng/ai-society-game-\$i:latest . >/dev/null; done && docker images --format '{{.Repository}}:{{.Tag}} {{.CreatedSince}}' | grep ai-society"

say "carry the images to $DEPLOY_HOST"
# One stream, no registry, no file on either end. `gzip -1` because the layers are
# already compressed and the LAN is the only thing being saved.
$SSH "$BUILD_HOST" "docker save ${IMAGES[*]} | gzip -1" | $SSH "$DEPLOY_HOST" 'gunzip | docker load'

say "carry the compose file"
$SSH "$DEPLOY_HOST" "mkdir -p $STACK_DIR"
scp -q docker-compose.yml "$DEPLOY_HOST:$STACK_DIR/docker-compose.yml"

say "restart the stack"
# Never `docker compose up -d`: the unit is the only supported entry point, and
# its ExecStop brings the old container down before the new one opens the world.
$SSH "$DEPLOY_HOST" "systemctl restart docker-compose@$DEPLOY_STACK"

say "wait for the world"
url="http://${DEPLOY_HOST#*@}:$WEB_PORT/api/health"
for _ in $(seq 1 90); do
  if curl -fsS -m 3 "$url" >/dev/null 2>&1; then break; fi
  sleep 2
done
curl -fsS -m 5 "$url"; echo
curl -fsS -m 10 "http://${DEPLOY_HOST#*@}:$WEB_PORT/api/status" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log(JSON.stringify({tick:j.world.tick,events:j.events,digest:j.digest,backup:j.backup},null,1));})'
