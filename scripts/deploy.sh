#!/usr/bin/env bash
# Deploy only a green build. The unit runs `docker compose up`, never `up -d`.
set -euo pipefail
cd "$(dirname "$0")/.."

./scripts/build.sh

sudo systemctl restart docker-compose@ai-society-game
sleep 6
sudo systemctl status docker-compose@ai-society-game --no-pager -n 15 || true
curl -fsS -m 5 http://127.0.0.1:"${WEB_PORT:-18090}"/api/health && echo
