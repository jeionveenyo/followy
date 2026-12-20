#!/bin/bash
# Get the latest code and restart all three apps.
# Run on the server as the followy user:  bash ~/app/deploy/update.sh
# BRANCH defaults to main; set BRANCH=other-branch to deploy a branch.
set -euo pipefail
BRANCH="${BRANCH:-main}"
cd ~/app
git fetch origin "$BRANCH"
git checkout -B "$BRANCH" FETCH_HEAD
pnpm install --frozen-lockfile
pnpm --filter @followy/db run deploy
NODE_OPTIONS=--max-old-space-size=1536 pnpm exec turbo run build --concurrency=1
pm2 restart web vendor admin
