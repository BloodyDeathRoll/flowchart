#!/usr/bin/env bash
# Render every example model with scripts/render.sh. A model that cites source
# files is checked against its pinned commit in a fresh clone of the cited repository.
# Usage: scripts/check-examples.sh <archify skill dir> <output dir>
set -euo pipefail
ARCHIFY="${1:?usage: scripts/check-examples.sh <archify skill dir> <output dir>}"
OUT="${2:?usage: scripts/check-examples.sh <archify skill dir> <output dir>}"
mkdir -p "$OUT"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
export ARCHIFY_UPDATE_CHECK_DISABLED=1

shopt -s globstar nullglob
files=(examples/**/*.workflow.json)
[ ${#files[@]} -gt 0 ] || { echo "no example models in examples/" >&2; exit 1; }

HERE=$(dirname "$0")
# Every model's own rules first, before any clone; render.sh checks them again.
node "$HERE/check-model.mjs" "${files[@]}"

for f in "${files[@]}"; do
  info=$(node -e '
    const m = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).meta.repository || {};
    console.log(m.url || "-", m.revision || "-");' "$f")
  read -r url rev <<<"$info"
  repo=""
  # A model with sources but no meta.repository fails inside Archify itself.
  if [ "$url" != "-" ]; then
    [[ "$rev" =~ ^[0-9a-f]{40}$ ]] || { echo "$f: meta.repository.revision is not a full commit SHA" >&2; exit 1; }
    # Archify reads cited files from git objects at the pinned revision, so no checkout is needed.
    repo="$WORK/$(printf %s "$url" | tr -c 'A-Za-z0-9' _)"
    if ! git -C "$repo" cat-file -e "$rev^{commit}" 2>/dev/null; then
      [ -d "$repo" ] || { git init -q "$repo" && git -C "$repo" remote add origin "$url"; }
      git -C "$repo" fetch -q --depth 1 origin "$rev"
    fi
  fi
  echo "== $f"
  ARCHIFY_DIR="$ARCHIFY" FLOWCHART_REPO_ROOT="$repo" \
    "$HERE/render.sh" "$f" "$OUT/$(basename "$f" .workflow.json).html"
done
