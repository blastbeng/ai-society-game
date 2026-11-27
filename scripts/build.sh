#!/usr/bin/env bash
# Typecheck, test, build the bundles and the two images. Nothing is deployed
# here: deployment is scripts/deploy.sh (this host) or scripts/deploy-remote.sh
# (the hybrid host, where the world lives in RAM and in the cloud).
#
# PLATFORM=linux/amd64 builds the images for another architecture: the deploy
# host is an x86 box and the build host is the ARM board, and an image built for
# the wrong architecture only fails at the far end, at start time.
set -euo pipefail
cd "$(dirname "$0")/.."

PLATFORM="${PLATFORM:-}"

npm install --include=dev --no-audit --no-fund
npm run typecheck
npm test
npm run build

if [ -n "$PLATFORM" ]; then
  docker build --platform "$PLATFORM" -f apps/server/Dockerfile -t blastbeng/ai-society-game-server:latest .
  docker build --platform "$PLATFORM" -f apps/web/Dockerfile -t blastbeng/ai-society-game-web:latest .
else
  docker build -f apps/server/Dockerfile -t blastbeng/ai-society-game-server:latest .
  docker build -f apps/web/Dockerfile -t blastbeng/ai-society-game-web:latest .
fi
