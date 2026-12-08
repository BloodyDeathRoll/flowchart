#!/usr/bin/env bash
# Render a model to its HTML page with Archify (references/model.md).
# Usage: scripts/render.sh <dir>/<name>.workflow.json [output.html]
# Output defaults to <dir>/<name>.html. A model traced from code is checked
# against the git repo it lives in; FLOWCHART_REPO_ROOT overrides that repo.
# It must also cover every part of the product (scripts/coverage.mjs).
set -euo pipefail
MODEL="${1:?usage: render.sh <name>.workflow.json [output.html]}"
NAME=$(basename "$MODEL" .workflow.json)
OUT="${2:-$(dirname "$MODEL")/$NAME.html}"
MIN_ARCHIFY=3.3.5
HERE=$(cd "$(dirname "$0")" && pwd)

archify=""
for d in "${ARCHIFY_DIR:-}" .claude/skills/archify "$HOME/.claude/skills/archify"; do
  if [ -n "$d" ] && [ -f "$d/bin/archify.mjs" ]; then archify="$d"; break; fi
done
if [ -z "$archify" ]; then
  echo "Archify not found. Install it as a skill in ~/.claude/skills/archify" \
    "(https://github.com/tt-a1i/archify), or set ARCHIFY_DIR." >&2
  exit 1
fi
version=$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).version' "$archify/package.json")
if [ "$(printf '%s\n%s\n' "$MIN_ARCHIFY" "$version" | sort -V | head -1)" != "$MIN_ARCHIFY" ]; then
  echo "Archify $version in $archify is older than $MIN_ARCHIFY. Update it." >&2
  exit 1
fi

node "$HERE/check-model.mjs" "$MODEL"

args=()
SRC="$MODEL"
if node -e 'process.exit(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).meta?.repository ? 0 : 1)' "$MODEL"; then
  root="${FLOWCHART_REPO_ROOT:-}"
  if [ -z "$root" ] && ! root=$(git -C "$(dirname "$MODEL")" rev-parse --show-toplevel 2>/dev/null); then
    echo "$MODEL cites source files, so it needs the git repo they are in." \
      "Put the model inside that repo or set FLOWCHART_REPO_ROOT." >&2
    exit 1
  fi
  args=(--repo-root "$root")
  # Every part of the product is drawn or listed as not drawn (references/coverage.md).
  covered=$(FLOWCHART_REPO_ROOT="$root" node "$HERE/coverage.mjs" "$MODEL") || exit 1
  # The page says how much of the product it draws: rendered from a copy whose subtitle carries it.
  TMP=$(mktemp -d)
  trap 'rm -rf "$TMP"' EXIT
  SRC="$TMP/$NAME.workflow.json"
  node -e '
    const fs = require("fs");
    const m = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const note = process.argv[3].replace(/^coverage: /, "");
    m.meta.subtitle = m.meta.subtitle ? `${m.meta.subtitle} ${note[0].toUpperCase()}${note.slice(1)}.` : `${note[0].toUpperCase()}${note.slice(1)}.`;
    fs.writeFileSync(process.argv[2], JSON.stringify(m));' "$MODEL" "$SRC" "$covered"
fi
export ARCHIFY_UPDATE_CHECK_DISABLED=1
# ${args[@]+...} keeps an empty array safe under set -u on bash 3.2 (macOS).
node "$archify/bin/archify.mjs" render workflow "$SRC" "$OUT" --quality standard ${args[@]+"${args[@]}"} >/dev/null
node "$archify/bin/archify.mjs" check "$OUT" >/dev/null
echo "$OUT"
