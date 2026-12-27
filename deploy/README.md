# Production server

| | |
| --- | --- |
| Host | DigitalOcean droplet `followy-sgp1`, Singapore, 1 GB RAM / 25 GB disk ($6/month) |
| Public site | https://followy.veenyo.com (apps/web, port 3000) |
| Vendor panel | https://app.followy.veenyo.com (apps/vendor, port 3001) |
| Owner console | https://admin.followy.veenyo.com (apps/admin, port 3002) |
| DNS | Cloudflare, three A records, **DNS only** (grey cloud) so Caddy can get certificates |

## How it is built

`setup-server.sh` is the droplet's startup script (user data). On first boot it:

1. Adds 3 GB swap (needed to build Next.js on 1 GB RAM).
2. Installs Node 22, pnpm, pm2, PostgreSQL and Caddy (automatic HTTPS).
3. Creates a `followy` user with its own SSH key. That public key is added to
   the GitHub repo as a read-only deploy key, then the repo is cloned.
4. Generates the database password, the two app role passwords and
   `MASTER_KEY` on the server itself and writes them to `~/app/.env`.
   They never leave the server. **Back up `MASTER_KEY` somewhere safe:
   without it, encrypted customer data cannot be read.**
5. Runs migrations, sets role passwords, seeds demo data, builds the apps
   one at a time and starts them with pm2 (restarts on reboot).
6. Caddy proxies the three hostnames to ports 3000-3002.
7. A nightly cron job (03:30 Dhaka) writes a gzipped `pg_dump` to
   `/home/followy/backups`, one file per weekday.

## Deploying a new version

```bash
ssh root@<server-ip>
su - followy
bash ~/app/deploy/update.sh
```

## Meta ads lead quality

Website signups, approvals and first payments are reported to the Meta dataset
(`packages/core/src/meta.ts`). Connect it once in the owner console: Settings >
Meta ads lead quality, with a Conversions API token from Events Manager. The
hourly billing cron job retries anything Meta didn't accept.

## Courier data and AI

Courier files, API syncs and customer histories are handled by a background loop
inside the vendor app (`apps/vendor/src/lib/courier-worker.ts`); there is no
extra process to run. The list of work is in the database, so a restart loses
nothing. Errors are in `pm2 logs vendor`.

- **Claude key**: owner console, Settings > AI (Claude API). Without a key or
  credit, Excel and CSV files are read by Followy's own rules and histories are
  calculated texts; PDFs and photos wait for the key.
- **Courier keys**: each brand's Courier data page, or the owner console's
  Courier data page for a chosen brand.
- **Webhooks** arrive at `https://<vendor app>/hooks/courier/<brand>/<secret>`.
  The brand finds its full address on its Courier data page.

What each courier's API can and can't deliver is described at the top of
`packages/core/src/courier/api.ts`. `pnpm --filter @followy/core test:db` runs
the whole flow against a local database with stand-in couriers.
