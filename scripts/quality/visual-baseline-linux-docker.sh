#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/../.."
npm ci
npx playwright-core install chromium
npm run build-storybook
CHROME_PATH="$(ls /ms-playwright/chromium-*/chrome-linux/chrome 2>/dev/null | head -1)"
if [ -z "$CHROME_PATH" ] || [ ! -f "$CHROME_PATH" ]; then
  echo "Could not find Playwright Chrome under /ms-playwright" >&2
  exit 1
fi
export CHROME_PATH
echo "Using Chrome: $CHROME_PATH"
npm run visual:update -- --static --platform linux