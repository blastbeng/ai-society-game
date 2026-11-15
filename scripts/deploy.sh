#!/usr/bin/env bash
# Deploy only a green build. The unit runs `docker compose up`, never `up -d`.
set -euo pipefail
cd "$(dirname "$0")/.."

./scripts/build.sh

sudo systemctl restart docker-compose@ai-society-game
sudo systemctl status docker-compose@ai-society-game --no-pager -n 15 || true
# A restart is not a ready server: on the Pi the container takes tens of seconds
# to open the database and the port, and a single probe six seconds after the
# restart reported a *healthy* deploy as a failure. The deploy waits for the
# health endpoint the compose healthcheck itself waits for.
url="http://127.0.0.1:${WEB_PORT:-18090}/api/health"
for _ in $(seq 1 60); do
  if curl -fsS -m 3 "$url"; then echo; exit 0; fi
  sleep 2
done
echo "deploy: no answer from $url after 120 s" >&2
exit 1
