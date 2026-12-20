/**
 * Sign-in for the vendor panel (brand admins and agents).
 * Framework free: the app reads and writes the cookie, this file does the rest.
 */
import { baseClient, createVendorDb } from "@followy/db";
import { DUMMY_HASH, verifyPassword } from "./password.ts";
import { newToken, sessionExpiry, tokenId } from "./token.ts";

export type VendorUser = {
  id: string;
  vendorId: string;
  vendorName: string;
  name: string;
  email: string;
  role: "VENDOR_ADMIN" | "AGENT";
  permissions: string[];
};

type FoundUser = { id: string; vendorId: string; passwordHash: string; active: boolean };

/** Returns a session token, or null when the email or password is wrong. */
export async function signInVendorUser(email: string, password: string): Promise<string | null> {
  const db = baseClient("vendor");
  const [found] = await db.$queryRaw<FoundUser[]>`SELECT * FROM auth_find_user(${email.trim()})`;
  // Always run a hash check so a wrong email takes as long as a wrong password.
  const ok = await verifyPassword(password, found?.passwordHash ?? DUMMY_HASH);
  if (!found || !ok || !found.active) return null;

  const token = newToken();
  const vdb = createVendorDb(found.vendorId);
  await vdb.userSession.create({
    data: { id: tokenId(token), userId: found.id, vendorId: found.vendorId, expiresAt: sessionExpiry() },
  });
  await vdb.user.update({ where: { id: found.id }, data: { lastLoginAt: new Date() } });
  await vdb.auditLog.create({ data: { vendorId: found.vendorId, userId: found.id, action: "signed_in" } });
  return token;
}

/** The signed-in user for a cookie token, or null if missing, expired or disabled. */
export async function getVendorUser(token: string | undefined): Promise<VendorUser | null> {
  if (!token) return null;
  const session = await baseClient("vendor").userSession.findUnique({ where: { id: tokenId(token) } });
  if (!session || session.expiresAt < new Date()) return null;

  const user = await createVendorDb(session.vendorId).user.findUnique({
    where: { id: session.userId },
    include: { vendor: { select: { name: true, status: true } } },
  });
  if (!user || !user.active || user.vendor.status === "CANCELLED") return null;

  return {
    id: user.id,
    vendorId: user.vendorId,
    vendorName: user.vendor.name,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions: user.permissions,
  };
}

export async function signOutVendorUser(token: string | undefined): Promise<void> {
  if (!token) return;
  await baseClient("vendor").userSession.deleteMany({ where: { id: tokenId(token) } });
}

/** Brand admins can do everything; agents need the named permission. */
export function can(user: VendorUser, permission: string): boolean {
  return user.role === "VENDOR_ADMIN" || user.permissions.includes(permission);
}
