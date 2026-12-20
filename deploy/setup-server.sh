#!/bin/bash
# Followy server setup (Ubuntu 24.04). Full log: /var/log/followy-setup.log
exec > /var/log/followy-setup.log 2>&1
set -eu
export DEBIAN_FRONTEND=noninteractive
DOMAIN=followy.veenyo.com
S=/opt/setup-status; mkdir -p $S
st(){ echo "$(date -u +%T) $*" >> $S/status.txt; }
trap 'st "FAILED at line $LINENO"; tail -n 40 /var/log/followy-setup.log > $S/error.txt' ERR
st start
cd $S && nohup python3 -m http.server 8080 >/dev/null 2>&1 &

fallocate -l 3G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

apt-get update
apt-get install -y curl git ufw postgresql debian-keyring debian-archive-keyring apt-transport-https gpg
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
apt-get update && apt-get install -y caddy
npm install -g pnpm@10.28.0 pm2
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw allow 8080 && ufw --force enable
st packages-installed

useradd -m -s /bin/bash followy || true
sudo -u followy mkdir -p /home/followy/.ssh
sudo -u followy ssh-keygen -t ed25519 -N '' -C followy-server -f /home/followy/.ssh/id_ed25519
ssh-keyscan github.com | sudo -u followy tee /home/followy/.ssh/known_hosts
cp /home/followy/.ssh/id_ed25519.pub $S/key.pub
st waiting-for-deploy-key

PGPW=$(openssl rand -hex 24); VPW=$(openssl rand -hex 24); APW=$(openssl rand -hex 24)
sudo -u postgres psql -c "CREATE ROLE followy LOGIN SUPERUSER PASSWORD '$PGPW';"
sudo -u postgres psql -c "CREATE DATABASE followy OWNER followy;"

until sudo -u followy git clone git@github.com:jeionveenyo/followy.git /home/followy/app; do sleep 15; done
st cloned
cd /home/followy/app
cat > .env <<ENV
DATABASE_URL="postgresql://followy:$PGPW@localhost:5432/followy"
MASTER_KEY="$(openssl rand -base64 32)"
VENDOR_DB_PASSWORD="$VPW"
ADMIN_DB_PASSWORD="$APW"
VENDOR_DATABASE_URL="postgresql://followy_vendor:$VPW@localhost:5432/followy"
ADMIN_DATABASE_URL="postgresql://followy_admin:$APW@localhost:5432/followy"
NEXT_PUBLIC_WEB_URL="https://$DOMAIN"
NEXT_PUBLIC_VENDOR_URL="https://app.$DOMAIN"
NEXT_PUBLIC_ADMIN_URL="https://admin.$DOMAIN"
ENV
chown followy:followy .env && chmod 600 .env

sudo -u followy -H bash -lc 'cd ~/app && pnpm install --frozen-lockfile'
st installed
sudo -u followy -H bash -lc 'cd ~/app && pnpm --filter @followy/db run deploy && pnpm db:roles && pnpm db:seed'
st database-ready
sudo -u followy -H bash -lc 'cd ~/app && NODE_OPTIONS=--max-old-space-size=1536 pnpm exec turbo run build --concurrency=1'
st built
sudo -u followy -H bash -lc 'cd ~/app && pm2 start "pnpm --filter @followy/web start" --name web && pm2 start "pnpm --filter @followy/vendor start" --name vendor && pm2 start "pnpm --filter @followy/admin start" --name admin && pm2 save'
env PATH=$PATH pm2 startup systemd -u followy --hp /home/followy

# Free nightly database copy (keeps 7 days) in /home/followy/backups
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
