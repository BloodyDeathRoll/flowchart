#!/usr/bin/env bash
# Render every example model with Archify. A model that cites source files is
# checked against its pinned commit in a fresh clone of the cited repository.
# Usage: scripts/check-examples.sh <archify skill dir> <output dir>
set -euo pipefail
ARCHIFY="$1"
OUT="$2"
mkdir -p "$OUT"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
export ARCHIFY_UPDATE_CHECK_DISABLED=1

shopt -s globstar nullglob
files=(examples/**/*.workflow.json)
[ ${#files[@]} -gt 0 ] || { echo "no example models in examples/" >&2; exit 1; }

for f in "${files[@]}"; do
  read -r url rev < <(node -e '
    const m = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).meta.repository || {};
    console.log(m.url || "-", m.revision || "-");' "$f")
  args=()
  if [ "$url" != "-" ]; then
    repo="$WORK/$(printf %s "$url" | tr -c 'A-Za-z0-9' _)"
    if ! git -C "$repo" cat-file -e "$rev^{commit}" 2>/dev/null; then
      [ -d "$repo" ] || { git init -q "$repo" && git -C "$repo" remote add origin "$url"; }
      git -C "$repo" fetch -q --depth 1 origin "$rev"
    fi
    args=(--repo-root "$repo")
  fi
  echo "== $f"
  node "$ARCHIFY/bin/archify.mjs" finalize workflow "$f" "$OUT/$(basename "$f" .workflow.json).html" \
    --quality standard --no-update-notice "${args[@]}"
done
