# Followy

Repeat-customer CRM for Bangladeshi e-commerce brands. A subscription SaaS:
brands (vendors) sign up on the public site, work their customers in the vendor
panel, and the software owner manages vendors and billing in the owner console.

## The three apps

| App | Folder | Local URL | Production | Who uses it |
| --- | --- | --- | --- | --- |
| Public site | `apps/web` | http://localhost:3000 | followy.veenyo.com | Visitors: landing page, free-trial signup |
| Vendor panel | `apps/vendor` | http://localhost:3001 | app.followy.veenyo.com | Brand admins and their agents |
| Owner console | `apps/admin` | http://localhost:3002 | admin.followy.veenyo.com | The software owner (super admin) |

Each app is its own Next.js project with its own pages, sign-in cookie and
database login. They share code only through the packages below.

## Shared packages

| Package | What's inside |
| --- | --- |
| `packages/db` | Prisma schema, migrations, database clients, per-vendor encryption, seed data |
| `packages/core` | Business rules: customer merge, orders, automatic follow-ups, delivery rating |
| `packages/auth` | Passwords and sign-in sessions for vendor users and the owner |
| `packages/ui` | Side menu shell, buttons, cards, tables, formatting (Taka, dates) |
| `packages/config` | Shared TypeScript config and brand colours (`brand.css`) |

Rule of thumb: **pages show things, `core` decides things, `db` stores things.**
If you're changing how the business works (e.g. when a follow-up is scheduled),
look in `packages/core/src/rules.ts` first.

## Getting started

Requirements: Node 22+, pnpm 10+, Docker (or a local PostgreSQL 16+).

```bash
pnpm install
cp .env.example .env          # then fill in MASTER_KEY and the DB passwords
pnpm db:up                    # starts PostgreSQL and Redis in Docker
pnpm db:migrate               # creates the tables, roles and security rules
pnpm db:roles                 # lets the app database users sign in
pnpm db:seed                  # demo data
pnpm dev                      # runs all three apps
```

Demo sign-ins (password `followy123` for all):

- Owner console: `owner@followy.cc`
- Vendor panel, brand admin: `nadia@demo.store`
- Vendor panel, agent: `mim@demo.store`

Run one app only: `pnpm dev:web`, `pnpm dev:vendor`, `pnpm dev:admin`.

## How customer data is protected

The owner must never see a vendor's customers. Three layers make sure of that:

1. **Separate database logins.** The owner console connects as
   `followy_admin`, which has no rights on customer, order, follow-up, task,
   user or audit tables. It gets counts only, through the `vendor_usage` view.
2. **Row Level Security.** The vendor panel connects as `followy_vendor`.
   Every query runs with `app.vendor_id` set (see `createVendorDb` in
   `packages/db/src/client.ts`), and Postgres only returns that vendor's rows.
3. **Per-vendor encryption.** Customer names, phones, emails, addresses and
   notes are encrypted with the vendor's own key (`packages/db/src/crypto.ts`).
   Phone and email also get a keyed hash so duplicates can be found without
   decrypting.

The rules live in `packages/db/prisma/migrations/*_security/migration.sql`.

## Key business rules (packages/core)

- One phone or email = one customer. Adding a known phone/email merges into
  the existing customer instead of creating a new ID. The contact typed first
  becomes the customer's identity.
- New order → delivery check in 3 days. Delivered → feedback in 7 days.
  Returned/cancelled → ask why in 1 day. No answer → try again in 3 hours.
- Delivery rating: Awesome 80%+ delivered, Average 50–79%, Alert under 50%,
  New with fewer than 2 decided orders.
- Pricing: ৳1,000/month + ৳200 per active agent (editable in `PlatformSettings`).

## Folder map of an app

```
apps/vendor/src
├── app/
│   ├── login/              sign-in page + server action
│   └── (panel)/            everything behind sign-in, shares the side menu
│       ├── page.tsx        dashboard
│       ├── customers/      list, [id] profile, new
│       └── agents | reports | billing | settings
├── components/             pieces used by several pages
└── lib/
    ├── session.ts          who is signed in + vendor database handle
    └── data/               read queries for pages
```

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | All apps in development mode |
| `pnpm build` | Production build of everything |
| `pnpm typecheck` | TypeScript check everywhere |
| `pnpm db:migrate` | Create a migration from schema changes and apply it |
| `pnpm db:studio` | Browse the database |
| `pnpm --filter @followy/core test` | Business rule tests |

## Not built yet

Update popup (log call, voice note, decide orders), AI summaries, bulk assign,
reports, settings pages, invoices, payments, deployment. See the issue list.

## Production

See [deploy/README.md](deploy/README.md) for the server, DNS and how to deploy a new version.
