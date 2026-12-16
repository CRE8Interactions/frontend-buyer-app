#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/../.."
CHROME_PATH="$(ls /ms-playwright/chromium-*/chrome-linux/chrome 2>/dev/null | head -1)"
export CHROME_PATH
npm run visual -- --static --platform linux