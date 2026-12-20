#!/usr/bin/env bash
# Production build (type-checks templates). Output goes to dist/; do not commit it from a feature branch.
set -euo pipefail
cd "$(dirname "$0")/.."
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck disable=SC1091
source "$NVM_DIR/nvm.sh" >/dev/null
nvm use >/dev/null
[ -d node_modules ] || npm ci
exec npx ng build "$@"
