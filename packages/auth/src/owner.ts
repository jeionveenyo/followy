/** Sign-in for the owner console (super admin). */
import { adminDb } from "@followy/db";
import { DUMMY_HASH, verifyPassword } from "./password.ts";
import { newToken, sessionExpiry, tokenId } from "./token.ts";

export type OwnerUser = { id: string; name: string; email: string };

export async function signInOwner(email: string, password: string): Promise<string | null> {
  const db = adminDb();
  const owner = await db.ownerUser.findUnique({ where: { email: email.trim().toLowerCase() } });
  const ok = await verifyPassword(password, owner?.passwordHash ?? DUMMY_HASH);
  if (!owner || !ok) return null;

  const token = newToken();
  await db.ownerSession.create({ data: { id: tokenId(token), ownerId: owner.id, expiresAt: sessionExpiry() } });
  return token;
}

export async function getOwner(token: string | undefined): Promise<OwnerUser | null> {
  if (!token) return null;
  const session = await adminDb().ownerSession.findUnique({
    where: { id: tokenId(token) },
    include: { owner: { select: { id: true, name: true, email: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  return session.owner;
}

export async function signOutOwner(token: string | undefined): Promise<void> {
  if (!token) return;
  await adminDb().ownerSession.deleteMany({ where: { id: tokenId(token) } });
}
