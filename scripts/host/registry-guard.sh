#!/bin/sh
# registry-guard — before a stack pulls, make sure the credential the *unit*
# will use still holds the registry its images come from.
#
# The stack unit runs with DOCKER_CONFIG=/storage/.docker. A docker call made
# from another shell (an unset variable, a different HOME, a tool that writes
# its own config) can rewrite that config.json without the registry entry. The
# deploy keeps working, because it pulls and the credential is still cached in
# the running daemon's session — and then the *next boot* answers
# `unauthorized` in ExecStartPre, leaves no container behind, and the stack
# stays down until a human looks. Measured 2026-12-09, session 137: 44 minutes
# of world lost to exactly that.
#
# The guard keeps a root-only copy of that one entry and puts it back when the
# live file has lost it, refreshing the copy whenever the live one is rotated.
# It never prints the credential — only file names and the registry host.
#
# Installed at /storage/docker/bin/registry-guard.sh and called from
# docker-compose@.service before the pull (see docs/ops/game-host.md).
# It always exits 0: a guard that can block a boot is worse than the fault it
# guards against.
set -u

GUARDED=${REGISTRY_GUARD_STACKS:-ai-society-game}
REGISTRY=${REGISTRY_GUARD_HOST:-ghcr.io}

stack=${1:-}
case " $GUARDED " in
  *" $stack "*) ;;
  *) exit 0 ;;
esac

# Overridable so the guard can be exercised against a copy of the config
# without touching the live one.
CFG=${REGISTRY_GUARD_CONFIG:-${DOCKER_CONFIG:-/storage/.docker}/config.json}
COPY=${REGISTRY_GUARD_COPY:-/storage/docker/configs/ai-society-game/registry-auth.json}
LOG=${REGISTRY_GUARD_LOG:-/storage/docker/logs/dockerctl.log}

msg=$(python3 - "$CFG" "$COPY" "$REGISTRY" 2>&1 <<'PY'
import json, os, sys, tempfile

cfg_p, copy_p, reg = sys.argv[1], sys.argv[2], sys.argv[3]


def load(path):
    """The parsed file, {} when absent, None when present but unreadable."""
    try:
        with open(path) as f:
            data = json.load(f)
    except FileNotFoundError:
        return {}
    except Exception:
        return None
    return data if isinstance(data, dict) else None


def write(path, data):
    directory = os.path.dirname(path) or '.'
    os.makedirs(directory, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=directory)
    try:
        with os.fdopen(fd, 'w') as f:
            json.dump(data, f, indent=2, sort_keys=True)
        os.chmod(tmp, 0o600)
        os.replace(tmp, path)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


live_cfg = load(cfg_p)
if live_cfg is None:
    print('%s: %s is present but not readable JSON — left untouched' % (reg, cfg_p))
    sys.exit(0)

kept_cfg = load(copy_p) or {}
live = (live_cfg.get('auths') or {}).get(reg)
kept = (kept_cfg.get('auths') or {}).get(reg)

if live:
    if live != kept:
        try:
            write(copy_p, {'auths': {reg: live}})
            print('%s: copy refreshed at %s' % (reg, copy_p))
        except Exception as exc:
            print('%s: could not refresh %s (%s)' % (reg, copy_p, exc))
    sys.exit(0)

if kept:
    live_cfg.setdefault('auths', {})[reg] = kept
    try:
        write(cfg_p, live_cfg)
        print('%s: credential restored in %s from %s' % (reg, cfg_p, copy_p))
    except Exception as exc:
        print('%s: could not restore %s (%s)' % (reg, cfg_p, exc))
    sys.exit(0)

print('%s: no credential in %s and no copy in %s' % (reg, cfg_p, copy_p))
PY
)

[ -n "$msg" ] || exit 0
printf 'registry-guard: %s\n' "$msg"
if [ -d "$(dirname "$LOG")" ]; then
  printf '%s registry-guard[%s]: %s\n' \
    "$(date '+%Y-%m-%d %H:%M:%S')" "$stack" "$msg" >>"$LOG" 2>/dev/null || true
fi
exit 0
