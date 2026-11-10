#!/usr/bin/env bash
# Typecheck, test, build the bundles and the two images. Nothing is deployed
# here: deployment is scripts/deploy.sh, which restarts the systemd unit.
set -euo pipefail
cd "$(dirname "$0")/.."

npm install --include=dev --no-audit --no-fund
npm run typecheck
npm test
npm run build

docker build -f apps/server/Dockerfile -t blastbeng/ai-society-game-server:latest .
docker build -f apps/web/Dockerfile -t blastbeng/ai-society-game-web:latest .
