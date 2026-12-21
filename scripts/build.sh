#!/usr/bin/env bash
# Production build, as a check (it also type-checks templates). Extra args go to `ng build`.
# Output goes to a temporary directory, deleted on exit, so the checked-in dist/ (the GitHub
# Pages deploy) is never touched. Set BUILD_OUT=<dir> to keep the output somewhere.
# Deploying is separate: see "Deploying to GitHub Pages" in the README.
set -euo pipefail
cd "$(dirname "$0")/.."
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck disable=SC1091
source "$NVM_DIR/nvm.sh" >/dev/null
nvm use >/dev/null
[ -d node_modules ] || npm ci
if [ -n "${BUILD_OUT:-}" ]; then
  out="$BUILD_OUT"
else
  out=$(mktemp -d "${TMPDIR:-/tmp}/scuba-fix-build.XXXXXX")
  trap 'rm -rf "$out"' EXIT
fi
npx ng build --output-path "$out" "$@"
echo "Build OK (output: $out${BUILD_OUT:+, kept})"
