/**
 * Database clients. Each app gets its own Postgres login with only the rights
 * it needs (see prisma/sql/roles.sql):
 *
 *   createVendorDb(vendorId)  vendor panel and public signup. Row Level Security
 *                             limits every query to that one vendor's rows.
 *   adminDb                   owner console. Its database role cannot read any
 *                             customer, order or follow-up table.
 *
 * Never import `ownerOnlyDb` from an app. It is for migrations and seeding.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "./generated/client.ts";

type Role = "vendor" | "admin" | "owner";

const URL_ENV: Record<Role, string> = {
  vendor: "VENDOR_DATABASE_URL",
  admin: "ADMIN_DATABASE_URL",
  owner: "DATABASE_URL",
};

function connectionString(role: Role): string {
  const url = process.env[URL_ENV[role]];
  if (url) return url;
  throw new Error(`${URL_ENV[role]} is not set. See .env.example.`);
}

// Reuse one client per role across hot reloads in development.
const globalForDb = globalThis as unknown as { __followyDb?: Partial<Record<Role, PrismaClient>> };
const cache = (globalForDb.__followyDb ??= {});

export function baseClient(role: Role): PrismaClient {
  return (cache[role] ??= new PrismaClient({
    adapter: new PrismaPg({ connectionString: connectionString(role) }),
  }));
}

/**
 * A client whose every query runs with `app.vendor_id` set, so Postgres Row
 * Level Security only ever returns or changes this vendor's rows.
 */
export function createVendorDb(vendorId: string) {
  const prisma = baseClient("vendor");
  return prisma.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          const [, result] = await prisma.$transaction([
            prisma.$executeRaw`SELECT set_config('app.vendor_id', ${vendorId}, TRUE)`,
            query(args),
          ]);
          return result;
        },
      },
    },
  });
}

export type VendorDb = ReturnType<typeof createVendorDb>;

/**
 * Run one SQL statement as one vendor, under the same Row Level Security. For
 * bulk work only: `createVendorDb(...).$executeRaw` does not set the vendor.
 */
export async function vendorExecute(vendorId: string, sql: Prisma.Sql): Promise<number> {
  const prisma = baseClient("vendor");
  const [, count] = await prisma.$transaction([
    prisma.$executeRaw`SELECT set_config('app.vendor_id', ${vendorId}, TRUE)`,
    prisma.$executeRaw(sql),
  ]);
  return count;
}

/** Brands with courier files, syncs or histories waiting (background job in the vendor app). */
export async function courierWorkQueue(): Promise<string[]> {
  const rows = await baseClient("vendor").$queryRaw<Array<{ vendorId: string }>>`SELECT "vendorId" FROM courier_work_queue()`;
  return rows.map((r) => r.vendorId);
}

/** Owner console client. Lazily created so other apps never need its URL. */
export function adminDb(): PrismaClient {
  return baseClient("admin");
}

/** Full-rights client for migrations and seed scripts only. */
export function ownerOnlyDb(): PrismaClient {
  return baseClient("owner");
}
