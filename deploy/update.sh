#!/bin/bash
# Pull the latest main branch and restart all three apps.
# Run on the server as the followy user:  bash ~/app/deploy/update.sh
set -euo pipefail
cd ~/app
git pull --ff-only
pnpm install --frozen-lockfile
pnpm --filter @followy/db run deploy
NODE_OPTIONS=--max-old-space-size=1536 pnpm exec turbo run build --concurrency=1
pm2 restart web vendor admin
