#!/usr/bin/env bash
# Vercel preview deploy. Hosted previews need the NEXT_PUBLIC_* values at build time (.env.local is not uploaded)
# and the same-origin API relay turned on (NEXT_PUBLIC_API_PROXY=/api/proxy), or the seat maps cannot reach the backend.
set -euo pipefail
cd "$(dirname "$0")/.."
args=(--build-env "NEXT_PUBLIC_API_PROXY=/api/proxy" --env "NEXT_PUBLIC_API_PROXY=/api/proxy")
while IFS= read -r l; do
  case "$l" in NEXT_PUBLIC_API_PROXY=*) continue;; NEXT_PUBLIC_*=*)
    k="${l%%=*}"; v="${l#*=}"; v="${v%\"}"; v="${v#\"}"
    args+=(--build-env "$k=$v" --env "$k=$v");; esac
done < .env.local
vercel deploy --yes "${args[@]}"
