#!/usr/bin/env bash
# 13asrs.com — build and deploy to Cloudflare Pages (portable, runs on any machine).
#
# Usage:
#   export CLOUDFLARE_API_TOKEN=<your-pages-token>
#   bash ops/redeploy.sh
#
# Or pass the token from a local file (never commit that file):
#   CF_TOKEN_FILE=/path/to/token bash ops/redeploy.sh
#
# Why the staging directory matters:
#   `wrangler pages deploy` only compiles Pages Functions (the /api/* backend and
#   /admin auth) when a `functions/` directory sits in wrangler's working directory
#   (`--cwd`). Running plain `wrangler pages deploy dist` from the repo root deploys
#   a static-only site and silently breaks /api/health, /api/blogs and /admin.
#   This script stages functions/ in an empty temp dir (no root wrangler.toml),
#   so the KV binding and env vars come from the Cloudflare Pages project settings.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAGE="$ROOT/.deploy-staging"
WRANGLER_VERSION="${WRANGLER_VERSION:-4}"

if [ -z "${CLOUDFLARE_API_TOKEN:-}" ] && [ -n "${CF_TOKEN_FILE:-}" ] && [ -f "$CF_TOKEN_FILE" ]; then
  CLOUDFLARE_API_TOKEN="$(tr -d '[:space:]' < "$CF_TOKEN_FILE")"
fi
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  echo "ERROR: set CLOUDFLARE_API_TOKEN (or CF_TOKEN_FILE) first. See ops/README.md section 4." >&2
  exit 1
fi

export CLOUDFLARE_API_TOKEN
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-2a06bd562a95d067d87266af1b076167}"
export CI=true

cleanup() { rm -rf "$STAGE"; }
trap cleanup EXIT

echo "==> 1/4 Build site"
cd "$ROOT"
if [ ! -d node_modules ]; then npm install; fi
npm run build

echo "==> 2/4 Stage Functions in an isolated directory"
mkdir -p "$STAGE"
rm -rf "$STAGE/functions"
cp -r "$ROOT/functions" "$STAGE/functions"

echo "==> 3/4 Deploy to Cloudflare Pages (project: 13asrs, branch: main)"
cd "$STAGE"
npx --yes "wrangler@$WRANGLER_VERSION" pages deploy "$ROOT/dist" \
  --project-name 13asrs --branch main --commit-dirty=true \
  --cwd "$STAGE"

echo "==> 4/4 Smoke test"
for p in / /api/health /blog /case-studies /robots.txt; do
  printf '%s  %s\n' "$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "https://13asrs.com$p")" "$p"
done
echo "Done. https://13asrs.com"
