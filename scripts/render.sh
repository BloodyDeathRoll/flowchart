#!/usr/bin/env bash
# Render a model to its HTML page with Archify (references/model.md).
# Usage: scripts/render.sh <dir>/<name>.workflow.json [output.html]
#        scripts/render.sh <dir>/<name>.simple.workflow.json [output dir]
# The first form renders one model; output defaults to <dir>/<name>.html.
# The second renders a whole product: the overview, every flow's Simple and
# Advanced page, the Advanced overview, and <name>.html showing both views as
# tabs (references/model.md, "Pages"); output defaults to <dir>.
# A model traced from code is checked against the git repo it lives in;
# FLOWCHART_REPO_ROOT overrides that repo.
# It must also cover every part of the product (scripts/coverage.mjs).
set -euo pipefail
MODEL="${1:?usage: render.sh <name>.workflow.json [output.html] | <name>.simple.workflow.json [output dir]}"
NAME=$(basename "$MODEL" .workflow.json)
PRODUCT=""
case "$NAME" in
  *.simple.*) echo "$MODEL is a flow's page; render its product from <name>.simple.workflow.json" >&2; exit 1 ;;
  *.advanced.*) echo "$MODEL is a flow's page; render its product from <name>.simple.workflow.json" >&2; exit 1 ;;
  *.simple) PRODUCT="${NAME%.simple}" ;;
esac
if [ -n "$PRODUCT" ]; then OUT="${2:-$(dirname "$MODEL")}"; else OUT="${2:-$(dirname "$MODEL")/$NAME.html}"; fi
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

# Every model this render covers: one, or the product's pages, overview first.
if [ -n "$PRODUCT" ]; then
  MODELS=()
  while IFS= read -r m; do MODELS+=("$m"); done < <(node "$HERE/product.mjs" pages "$MODEL")
else
  MODELS=("$MODEL")
fi
node "$HERE/check-model.mjs" "${MODELS[@]}"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
args=()
covered=""
if node -e 'process.exit(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).meta?.repository ? 0 : 1)' "$MODEL"; then
  root="${FLOWCHART_REPO_ROOT:-}"
  if [ -z "$root" ] && ! root=$(git -C "$(dirname "$MODEL")" rev-parse --show-toplevel 2>/dev/null); then
    echo "$MODEL cites source files, so it needs the git repo they are in." \
      "Put the model inside that repo or set FLOWCHART_REPO_ROOT." >&2
    exit 1
  fi
  args=(--repo-root "$root")
  # Every part of the product is drawn or listed as not drawn (references/coverage.md).
  covered=$(FLOWCHART_REPO_ROOT="$root" node "$HERE/coverage.mjs" "${MODELS[@]}") || exit 1
fi

# The overview says how much of the product it draws: rendered from a copy whose subtitle carries it.
with_note() {
  node -e '
    const fs = require("fs");
    const m = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const note = process.argv[3].replace(/^coverage: /, "");
    if (note) {
      const s = note[0].toUpperCase() + note.slice(1) + ".";
      m.meta.subtitle = m.meta.subtitle ? `${m.meta.subtitle} ${s}` : s;
    }
    fs.writeFileSync(process.argv[2], JSON.stringify(m));' "$1" "$2" "$covered"
}

export ARCHIFY_UPDATE_CHECK_DISABLED=1
draw() { # <model> <page>
  # ${args[@]+...} keeps an empty array safe under set -u on bash 3.2 (macOS).
  node "$archify/bin/archify.mjs" render workflow "$1" "$2" --quality standard ${args[@]+"${args[@]}"} >/dev/null
  node "$archify/bin/archify.mjs" check "$2" >/dev/null
  echo "$2"
}

if [ -z "$PRODUCT" ]; then
  with_note "$MODEL" "$TMP/$NAME.workflow.json"
  draw "$TMP/$NAME.workflow.json" "$OUT"
  exit 0
fi
mkdir -p "$OUT"
with_note "$MODEL" "$TMP/$NAME.workflow.json"
draw "$TMP/$NAME.workflow.json" "$OUT/$PRODUCT.simple.html"
node "$HERE/product.mjs" advanced "$TMP/$NAME.workflow.json" "$TMP/$PRODUCT.advanced.workflow.json"
draw "$TMP/$PRODUCT.advanced.workflow.json" "$OUT/$PRODUCT.advanced.html"
for m in "${MODELS[@]:1}"; do
  draw "$m" "$OUT/$(basename "$m" .workflow.json).html"
done
# <name>.html: both views as tabs, every page sharing one width
node "$HERE/product.mjs" tabs "$MODEL" "$OUT"
