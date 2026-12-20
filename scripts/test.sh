#!/usr/bin/env bash
# Unit tests, headless, single run. Extra args go to `ng test`.
set -euo pipefail
cd "$(dirname "$0")/.."
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck disable=SC1091
source "$NVM_DIR/nvm.sh" >/dev/null
nvm use >/dev/null
[ -d node_modules ] || npm ci
export CHROME_BIN="${CHROME_BIN:-$(command -v google-chrome || command -v chromium || true)}"
exec npx ng test --watch=false --browsers=ChromeHeadless "$@"
