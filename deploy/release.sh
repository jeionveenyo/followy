#!/bin/bash
# One-time release step, run as root from the DigitalOcean console:
#   BRANCH=main bash /home/followy/app/deploy/release.sh [owner-email]
# 1. deploys the code, 2. reloads the two demo vendors, 3. adds the hourly
# billing job, 4. (with an email) creates the owner login, removes the demo
# owner and prints a one-time link where the owner sets their password.
set -euo pipefail
BRANCH="${BRANCH:-main}"
OWNER_EMAIL="${1:-}"
cd /home/followy/app
sudo -u followy -H git fetch origin "$BRANCH"
sudo -u followy -H git checkout -B "$BRANCH" FETCH_HEAD
sudo -u followy -H env BRANCH="$BRANCH" bash -lc 'bash ~/app/deploy/update.sh'
sudo -u followy -H bash -lc 'cd ~/app && pnpm db:seed'
echo '17 * * * * followy bash -lc "cd ~/app && pnpm -s billing:run" >> /home/followy/billing.log 2>&1' > /etc/cron.d/followy-billing
if [ -n "$OWNER_EMAIL" ]; then
  sudo -u followy -H bash -lc "cd ~/app && pnpm -s owner:invite $OWNER_EMAIL Owner"
fi
echo "RELEASE DONE"
