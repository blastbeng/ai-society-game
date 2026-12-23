#!/usr/bin/env bash
# Deploy the image GitHub CI published for this commit, and restart the stack.
#
# Nothing is built here and nothing is built on any machine of ours. CI
# (`.github/workflows/ci.yml`) typechecks, runs the whole suite, bundles the two
# applications and builds the two multi-architecture images (`linux/amd64` and
# `linux/arm64`, one manifest list); a green run on `main` pushes them to GHCR
# as `sha-<commit>` and moves `:latest` onto that commit. The game host holds no
# toolchain and builds nothing: this script makes it pull `:latest`, carries the
# compose file, restarts the unit, and refuses to leave a stack running that is
# not this commit, for the architecture the host actually is.
#
#   ./scripts/deploy.sh
#   DEPLOY_HOST=blast@192.0.2.10 ./scripts/deploy.sh
#
# One-time, on the game host — if the package is private, the host needs a
# credential to pull, and the credential must live where the unit's
# `DOCKER_CONFIG` points (or in the deploying user's `~/.docker` when the unit
# sets none), or the deploy pulls and the next boot does not:
#
#   docker login ghcr.io -u <GHCR_USER>          # read:packages
#
# ...or hand the credential to this script and it logs in for you, in that same
# directory, without the token ever reaching the repository or a log:
#
#   GHCR_TOKEN=... ./scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# The host is configuration, never repository content (this repository is
# public). The shipped default is the documentation placeholder; a machine that
# deploys names its own host in the environment, or in `.env.local` — which is
# git-ignored and is the file an operator writes once instead of remembering an
# address every session. Only `DEPLOY_HOST` is read from it, and nothing from
# that file is ever printed.
if [ -z "${DEPLOY_HOST:-}" ] && [ -f .env.local ]; then
  DEPLOY_HOST="$(sed -n 's/^[[:space:]]*DEPLOY_HOST=//p' .env.local | tail -n 1 | tr -d '\r')"
fi
DEPLOY_HOST="${DEPLOY_HOST:-blast@192.0.2.10}"
DEPLOY_STACK="${DEPLOY_STACK:-ai-society-game}"
STACK_DIR="${STACK_DIR:-/opt/docker/compose/$DEPLOY_STACK}"
WEB_PORT="${WEB_PORT:-18090}"
REGISTRY="${REGISTRY:-ghcr.io}"
OWNER="${OWNER:-blastbeng}"
REPO="${REPO:-$OWNER/ai-society-game}"
SERVER_IMAGE="$REGISTRY/$OWNER/ai-society-game-server"
WEB_IMAGE="$REGISTRY/$OWNER/ai-society-game-web"
# A run is typecheck + four shards + build + two images: measured under ten
# minutes, but a cold cache and a queue can triple it.
WAIT_SECONDS="${WAIT_SECONDS:-2700}"
POLL_SECONDS="${POLL_SECONDS:-20}"
SSH="ssh -o ConnectTimeout=15"
# Where the *unit* keeps its registry credential: its `DOCKER_CONFIG` when it
# sets one, and the deploying user's `~/.docker` otherwise (which is what a unit
# without the variable sees). A login written anywhere else is a credential the
# boot will never read: the deploy pulls fine and the next reboot answers
# `unauthorized` and stays down (measured 2026-12-09, session 137: 44 minutes of
# world lost to exactly this). Name a directory in `HOST_DOCKER_CONFIG` when the
# host's unit does, and every docker call this script makes on the host carries
# it; leave it empty to use the plain `docker` the unit itself runs.
HOST_DOCKER_CONFIG="${HOST_DOCKER_CONFIG:-}"
if [ -n "$HOST_DOCKER_CONFIG" ]; then
  DKR="DOCKER_CONFIG=$HOST_DOCKER_CONFIG docker"
else
  DKR="docker"
fi

say() { printf '\n== %s\n' "$1"; }
die() { printf '\ndeploy: %s\n' "$1" >&2; exit 1; }

say 'the commit this deploy carries'
# The image CI published is a commit, not a working copy: a dirty tree would
# deploy something that was never verified.
[ -z "$(git status --porcelain)" ] || die 'the tree has changes — commit and push, CI publishes commits'
git fetch -q origin main
SHA="$(git rev-parse HEAD)"
[ "$(git rev-parse origin/main)" = "$SHA" ] || die "HEAD ($SHA) is not origin/main; push first — CI publishes what is on main"
printf '  %s %s\n' "${SHA:0:12}" "$(git log --oneline -1 --format=%s)"

if [ -n "${GHCR_TOKEN:-}" ]; then
  say "log $DEPLOY_HOST in to $REGISTRY"
  printf '%s' "$GHCR_TOKEN" \
    | $SSH "$DEPLOY_HOST" "$DKR login $REGISTRY -u '${GHCR_USER:-blastbeng}' --password-stdin" >/dev/null
fi

say "wait for CI to publish sha-${SHA:0:12}"
# The tag is the commit. A manifest that is not there yet is a run still going,
# a run that went red, or a credential the host does not have — the three are
# told apart by the message rather than by guessing.
deadline=$(( $(date +%s) + WAIT_SECONDS ))
until $SSH "$DEPLOY_HOST" "$DKR manifest inspect $SERVER_IMAGE:sha-$SHA >/dev/null 2>&1 \
  && $DKR manifest inspect $WEB_IMAGE:sha-$SHA >/dev/null 2>&1"; do
  left=$(( deadline - $(date +%s) ))
  if [ "$left" -le 0 ]; then
    die "no image for ${SHA:0:12} after ${WAIT_SECONDS}s.
       A run that is red publishes nothing: https://github.com/$REPO/actions
       A package the host cannot see answers 'unauthorized': docker login $REGISTRY there,
       in the directory the unit pulls with (its DOCKER_CONFIG, or ~/.docker when it sets none)."
  fi
  printf '  not yet — %ss left\n' "$left"
  sleep "$POLL_SECONDS"
done

say "pull :latest on $DEPLOY_HOST"
$SSH "$DEPLOY_HOST" "$DKR pull $SERVER_IMAGE:latest >/dev/null \
  && $DKR pull $WEB_IMAGE:latest >/dev/null \
  && $DKR image inspect --format '  {{.RepoTags}} {{.Architecture}}' $SERVER_IMAGE:latest $WEB_IMAGE:latest"

# `:latest` is an alias, and an alias can have been moved by a newer push
# between the manifest check above and this pull. What is deployed is what the
# label says it is, so the label is the condition.
say 'the pulled images must be this commit, for the architecture of the host'
# The published tag is a manifest list carrying both halves (CI builds
# linux/amd64 and linux/arm64), so what is pulled is whatever architecture this
# host is — which is checked against the machine rather than assumed.
HOST_ARCH="$($SSH "$DEPLOY_HOST" 'uname -m')"
case "$HOST_ARCH" in
  x86_64|amd64) WANT_ARCH=amd64 ;;
  aarch64|arm64) WANT_ARCH=arm64 ;;
  *) die "uname -m on $DEPLOY_HOST answered '$HOST_ARCH'; cannot say which architecture this host runs" ;;
esac
printf '  %s is %s (%s)\n' "$DEPLOY_HOST" "$HOST_ARCH" "$WANT_ARCH"
for image in "$SERVER_IMAGE:latest" "$WEB_IMAGE:latest"; do
  revision="$($SSH "$DEPLOY_HOST" "$DKR image inspect --format '{{index .Config.Labels \"org.opencontainers.image.revision\"}}' $image")"
  arch="$($SSH "$DEPLOY_HOST" "$DKR image inspect --format '{{.Architecture}}' $image")"
  [ "$revision" = "$SHA" ] || die "$image carries $revision, not $SHA — a newer commit has moved :latest; deploy that one instead"
  [ "$arch" = "$WANT_ARCH" ] || die "$image is $arch, and $DEPLOY_HOST is $HOST_ARCH ($WANT_ARCH) — the tag must be the multi-architecture manifest CI publishes"
  printf '  %s → %s (%s)\n' "$image" "${SHA:0:12}" "$arch"
done

say 'carry the compose file'
$SSH "$DEPLOY_HOST" "mkdir -p $STACK_DIR"
scp -q docker-compose.yml "$DEPLOY_HOST:$STACK_DIR/docker-compose.yml"

say 'restart the stack'
# Never `docker compose up -d`: the unit is the only supported entry point, and
# its ExecStop brings the old container down before the new one opens the world.
# A host that logs in as root restarts it directly; a host that logs in as a
# plain user needs `sudo -n`, because a system unit is not that user's to start.
restart="if [ \"\$(id -u)\" = 0 ]; then systemctl restart docker-compose@$DEPLOY_STACK; else sudo -n systemctl restart docker-compose@$DEPLOY_STACK; fi"
$SSH "$DEPLOY_HOST" "$restart"

say 'wait for the world'
url="http://${DEPLOY_HOST#*@}:$WEB_PORT/api/health"
healthy=0
for _ in $(seq 1 90); do
  if curl -fsS -m 3 "$url" >/dev/null 2>&1; then healthy=1; break; fi
  sleep 2
done
if [ "$healthy" = 0 ]; then
  $SSH "$DEPLOY_HOST" "$DKR logs --tail 40 \$($DKR ps -aq --filter label=com.docker.compose.project=$DEPLOY_STACK --filter label=com.docker.compose.service=game-server)" >&2 || true
  die "no answer from $url after 180 s"
fi
curl -fsS -m 5 "$url"; echo

# The health endpoint answers from whatever is running; the container is the
# one that was asked for.
container="$($SSH "$DEPLOY_HOST" "$DKR ps -q --filter label=com.docker.compose.project=$DEPLOY_STACK --filter label=com.docker.compose.service=game-server")"
[ -n "$container" ] || die 'no game-server container is running'
running="$($SSH "$DEPLOY_HOST" "$DKR inspect --format '{{index .Config.Labels \"org.opencontainers.image.revision\"}}' $container")"
[ "$running" = "$SHA" ] || die "the running server is $running, not $SHA"
printf 'running revision %s\n' "${running:0:12}"

curl -fsS -m 10 "http://${DEPLOY_HOST#*@}:$WEB_PORT/api/status" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log(JSON.stringify({tick:j.world.tick,events:j.events,digest:j.digest,backup:j.backup},null,1));})'
