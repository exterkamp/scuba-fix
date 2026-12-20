#!/usr/bin/env bash
# Dev server for devrun: devrun up --name web --port-env PORT -- ./scripts/dev.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck disable=SC1091
source "$NVM_DIR/nvm.sh" >/dev/null
nvm use >/dev/null            # reads .nvmrc
[ -d node_modules ] || npm ci
exec npx ng serve --host 0.0.0.0 --port "${PORT:-4200}"
