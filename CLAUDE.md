# Followy: notes for AI assistants and developers

- Monorepo: pnpm workspaces + Turborepo. Apps in `apps/` (web, vendor, admin), shared code in `packages/`.
- Next.js 16 with breaking changes: read `apps/<app>/node_modules/next/dist/docs/` before using a Next API you're unsure of.
- Keep the three apps separate. Shared logic goes in a package, never imported app-to-app.
- Business rules belong in `packages/core`, not in pages.
- Vendor data access must go through `createVendorDb(vendorId)` (Row Level Security). The admin app must only use `adminDb()` and never read tenant tables.
- Encrypted columns end in `Enc`; use `VendorKey` to read/write them.
- Money is whole Taka (Int). UI text is English; times shown in Asia/Dhaka.
- Brand colours come from `packages/config/brand.css` (teal, coral, amber, ink, sand).
