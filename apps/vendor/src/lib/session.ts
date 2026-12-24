/**
 * Who is signed in, and the database handle for their vendor.
 * Every page and action in the panel starts with `vendorContext()`.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { can, getVendorUser, SESSION_DAYS, type VendorUser } from "@followy/auth";
import { PERMISSIONS } from "@followy/core";
import { createVendorDb, VendorKey, type Prisma, type VendorStatus } from "@followy/db";

export const SESSION_COOKIE = "followy_vendor";

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function readSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/** The signed-in user, or a redirect to /login. Cached for one request. */
export const requireUser = cache(async () => {
  const user = await getVendorUser(await readSessionToken());
  if (!user) redirect("/login");
  return user;
});

/** User + vendor-scoped database + the vendor's encryption key. */
export const loadContext = cache(async () => {
  const user = await requireUser();
  const db = createVendorDb(user.vendorId);
  const vendor = await db.vendor.findUniqueOrThrow({ where: { id: user.vendorId } });
  return { user, db, vendor, key: new VendorKey(vendor.wrappedDataKey) };
});

/** Where a brand that can't use the panel at all is sent, or null when it can. */
export function closedPage(status: VendorStatus): string | null {
  if (status === "PENDING" || status === "REJECTED") return "/pending";
  return status === "ON_HOLD" ? "/hold" : null;
}

/**
 * Context for normal pages and actions. A suspended vendor can only open
 * Billing (to pay) and their own account settings.
 */
export async function vendorContext(options: { allowSuspended?: boolean } = {}) {
  const ctx = await loadContext();
  const closed = closedPage(ctx.vendor.status);
  if (closed) redirect(closed);
  if (ctx.vendor.status === "SUSPENDED" && !options.allowSuspended) {
    redirect(ctx.user.role === "VENDOR_ADMIN" ? "/billing" : "/suspended");
  }
  return ctx;
}

/** Agents with "Assigned only" access see just their own customers. */
export function customerScope(user: VendorUser): Prisma.CustomerWhereInput {
  return can(user, PERMISSIONS.allCustomers) ? {} : { assignedToId: user.id };
}

export function seesAllCustomers(user: VendorUser) {
  return can(user, PERMISSIONS.allCustomers);
}
