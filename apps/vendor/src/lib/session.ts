/**
 * Who is signed in, and the database handle for their vendor.
 * Every page and action in the panel starts with `vendorContext()`.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getVendorUser, SESSION_DAYS } from "@followy/auth";
import { createVendorDb, VendorKey } from "@followy/db";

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
export const vendorContext = cache(async () => {
  const user = await requireUser();
  const db = createVendorDb(user.vendorId);
  const vendor = await db.vendor.findUniqueOrThrow({ where: { id: user.vendorId } });
  return { user, db, vendor, key: new VendorKey(vendor.wrappedDataKey) };
});
