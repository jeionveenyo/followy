#!/bin/bash
# Resume the first-boot setup from the database seed step (run as root).
# Used once on 2026-12-20 when the first boot stopped because the app
# database URLs were missing from .env. Safe to run again.
exec > /var/log/followy-finish.log 2>&1
set -eu
DOMAIN=followy.veenyo.com
S=/opt/setup-status
st(){ echo "$(date -u +%T) $*" >> $S/status.txt; }
trap 'st "FAILED at line $LINENO"; tail -n 40 /var/log/followy-finish.log > $S/error.txt' ERR
rm -f $S/error.txt
st resumed
cd /home/followy/app
if ! grep -q '^VENDOR_DATABASE_URL' .env; then
  VPW=$(grep '^VENDOR_DB_PASSWORD' .env | cut -d'"' -f2)
  APW=$(grep '^ADMIN_DB_PASSWORD' .env | cut -d'"' -f2)
  echo "VENDOR_DATABASE_URL=\"postgresql://followy_vendor:$VPW@localhost:5432/followy\"" >> .env
  echo "ADMIN_DATABASE_URL=\"postgresql://followy_admin:$APW@localhost:5432/followy\"" >> .env
fi

sudo -u followy -H bash -lc 'cd ~/app && pnpm db:seed'
st database-ready
sudo -u followy -H bash -lc 'cd ~/app && NODE_OPTIONS=--max-old-space-size=1536 pnpm exec turbo run build --concurrency=1'
st built
sudo -u followy -H bash -lc 'cd ~/app && pm2 delete all >/dev/null 2>&1 || true; pm2 start "pnpm --filter @followy/web start" --name web && pm2 start "pnpm --filter @followy/vendor start" --name vendor && pm2 start "pnpm --filter @followy/admin start" --name admin && pm2 save'
env PATH=$PATH pm2 startup systemd -u followy --hp /home/followy

sudo -u followy mkdir -p /home/followy/backups
echo '30 21 * * * followy pg_dump "$(grep ^DATABASE_URL /home/followy/app/.env | cut -d\" -f2)" | gzip > /home/followy/backups/followy-$(date +\%a).sql.gz' > /etc/cron.d/followy-backup

cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
  reverse_proxy localhost:3000
}
app.$DOMAIN {
  reverse_proxy localhost:3001
}
admin.$DOMAIN {
  reverse_proxy localhost:3002
}
CADDY
systemctl reload caddy
st DONE
# Close the temporary status page 30 minutes after setup finishes.
nohup bash -c 'sleep 1800; pkill -f "http.server 8080"; ufw delete allow 8080' >/dev/null 2>&1 &
