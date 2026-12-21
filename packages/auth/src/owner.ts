/** Sign-in for the owner console (super admin). */
import { adminDb } from "@followy/db";
import { emails, sendEmail } from "@followy/mail";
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

const MIN_PASSWORD = 10;

/** Is this one-time setup link still usable? Returns the owner's email. */
export async function checkOwnerSetupToken(token: string): Promise<string | null> {
  if (!token) return null;
  const row = await adminDb().ownerSetupToken.findUnique({ where: { id: tokenId(token) }, include: { owner: { select: { email: true } } } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return null;
  return row.owner.email;
}

/** Owner sets their own password from the one-time link. Signs them in. */
export async function setOwnerPasswordWithToken(token: string, password: string): Promise<{ token?: string; error?: string }> {
  if (password.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters.` };
  const db = adminDb();
  const row = await db.ownerSetupToken.findUnique({ where: { id: tokenId(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return { error: "This link has expired or was already used." };
  const { hashPassword } = await import("./password.ts");
  await db.ownerUser.update({ where: { id: row.ownerId }, data: { passwordHash: await hashPassword(password) } });
  await db.ownerSetupToken.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  await db.ownerSession.deleteMany({ where: { ownerId: row.ownerId } });
  const session = newToken();
  await db.ownerSession.create({ data: { id: tokenId(session), ownerId: row.ownerId, expiresAt: sessionExpiry() } });
  return { token: session };
}

/** Owner changes their password from Settings (needs the current one). */
export async function changeOwnerPassword(ownerId: string, current: string, next: string): Promise<string | null> {
  if (next.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  const db = adminDb();
  const owner = await db.ownerUser.findUnique({ where: { id: ownerId } });
  if (!owner || !(await verifyPassword(current, owner.passwordHash))) return "Your current password is wrong.";
  const { hashPassword } = await import("./password.ts");
  await db.ownerUser.update({ where: { id: ownerId }, data: { passwordHash: await hashPassword(next) } });
  return null;
}

/**
 * Owner console "Forgot password?": emails a one-time /setup link (1 hour) when
 * the email is an owner's. Says nothing either way.
 */
export async function requestOwnerPasswordReset(email: string): Promise<void> {
  const db = adminDb();
  const owner = await db.ownerUser.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!owner) return;
  const recent = await db.ownerSetupToken.count({ where: { ownerId: owner.id, createdAt: { gt: new Date(Date.now() - 3_600_000) } } });
  if (recent >= 5) return;
  await db.ownerSetupToken.updateMany({ where: { ownerId: owner.id, usedAt: null }, data: { usedAt: new Date() } });
  const token = newToken();
  await db.ownerSetupToken.create({ data: { id: tokenId(token), ownerId: owner.id, expiresAt: new Date(Date.now() + 3_600_000) } });
  const base = process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3002";
  await sendEmail(db, owner.email, emails.ownerPasswordReset(`${base}/setup?token=${token}`));
}
