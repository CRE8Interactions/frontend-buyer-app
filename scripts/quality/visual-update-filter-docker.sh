#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/../.."
FILTER="${1:-}"
CHROME_PATH="$(ls /ms-playwright/chromium-*/chrome-linux/chrome 2>/dev/null | head -1)"
export CHROME_PATH
if [ -z "$FILTER" ]; then
  npm run visual:update -- --static --platform linux
else
  npm run visual:update -- --static --platform linux --filter "$FILTER"
fi