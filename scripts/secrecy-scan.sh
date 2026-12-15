#!/usr/bin/env bash
# The secrecy gate: nothing private in a repository that is public.
#
# Run in CI on every push, and by hand before a commit that touches config,
# docs, tests or screenshots:
#
#   ./scripts/secrecy-scan.sh            # the working tree
#   ./scripts/secrecy-scan.sh --history  # every patch of every commit, too
#
# It fails on what must never be committed: a real e-mail address, a private or
# LAN address, a token, a key, a password hash. Documentation placeholders are
# allowed, and they are the only reason this script can be strict:
# `owner@example.com`, `user@example.test`, `192.0.2.0/24` (TEST-NET-1),
# `198.51.100.0/24` (TEST-NET-2), `203.0.113.0/24` (TEST-NET-3) and loopback are
# documentation values, not leaks.
#
# A hit is not automatically a defect: the script prints the lines and exits 1,
# and the answer is either to replace the value with its placeholder or to say,
# in the commit message and in the session report, why that occurrence is
# legitimate. What must never happen is a hit nobody looked at.
set -euo pipefail

cd "$(dirname "$0")/.."

# What a leak looks like. One pattern per line, no blanks: an empty pattern
# matches every line, which is how this gate once "found" a whole repository.
PATTERNS=$(cat <<'EOF'
[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}
\b10\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\b
\b192\.168\.[0-9]{1,3}\.[0-9]{1,3}\b
\b172\.(1[6-9]|2[0-9]|3[01])\.[0-9]{1,3}\.[0-9]{1,3}\b
gh[pousr]_[A-Za-z0-9]{20,}
sk-[A-Za-z0-9]{20,}
xox[baprs]-[A-Za-z0-9-]{10,}
BEGIN [A-Z ]*PRIVATE KEY
scrypt\$[A-Za-z0-9+/=]{20,}
EOF
)

# Values that are documentation, not leaks.
# `.invalid` is a reserved TLD (RFC 2606): an address there cannot exist, so
# it is a placeholder like `example.com`; `users.noreply.github.com` is
# GitHub's own commit identity.
ALLOW='example\.(com|org|test)|example\.internal|\.invalid|users\.noreply\.github\.com|noreply@|@localhost|127\.0\.0\.1|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.|docker-compose@'

scan() {
  grep -nE -f <(printf '%s\n' "$PATTERNS") | grep -vE "$ALLOW" || true
}

status=0

# 1. The tree: tracked and not-yet-tracked text files (a png is not a leak, a
# doc is). Untracked files are included on purpose — a stray note is exactly what
# an author forgets, and it is caught here before `git add`.
echo '── tree ─────────────────────────────────────────────────────────────'
files=$(
  { git ls-files; git ls-files --others --exclude-standard; } \
    | sort -u \
    | grep -viE '\.(png|jpe?g|gif|ico|webp|woff2?|ttf|otf|gz|zip|mp4|webm|pdf)$' || true
)
hits=''
for f in $files; do
  found=$(scan < "$f")
  if [ -n "$found" ]; then
    hits+=$(printf '%s\n' "$found" | sed "s|^|$f:|")$'\n'
  fi
done
if [ -n "${hits//[$'\n']/}" ]; then
  printf '%s' "$hits" | head -60
  status=1
else
  echo 'clean'
fi

# 2. The history, optionally: a value deleted in a later commit is not deleted.
if [ "${1:-}" = '--history' ]; then
  echo '── history ──────────────────────────────────────────────────────────'
  hist=$(git log --all -p | grep '^+' | scan || true)
  if [ -n "${hist//[$'\n']/}" ]; then
    printf '%s\n' "$hist" | head -60
    status=1
  else
    echo 'clean'
  fi
fi

exit "$status"
