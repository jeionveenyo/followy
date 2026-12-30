/**
 * Email-based account flows for the vendor panel (brand admins and agents):
 * forgot password, set-password links for new agents, and the 6-digit code
 * that confirms an email address after signing up.
 *
 * Only a hash of each link or code is stored (UserToken.secretHash).
 */
import { randomInt } from "node:crypto";
import { baseClient, createVendorDb } from "@followy/db";
import { emailReady, emails, sendEmail, type Email, type SendResult } from "@followy/mail";
import { hashPassword } from "./password.ts";
import { newToken, sessionExpiry, tokenId } from "./token.ts";

const HOUR = 3_600_000;
export const MIN_VENDOR_PASSWORD = 8;
/** How long a forgot-password link works. */
export const RESET_HOURS = 1;
/** How long a new agent's set-password link works. */
export const INVITE_HOURS = 7 * 24;
const CODE_MINUTES = 30;
const MAX_CODE_TRIES = 5;
/** At most this many links or codes per user per hour, so nobody can flood an inbox. */
const MAX_PER_HOUR = 5;

type FoundUser = { id: string; vendorId: string; active: boolean };

async function findUser(email: string): Promise<FoundUser | null> {
  const [found] = await baseClient("vendor").$queryRaw<FoundUser[]>`SELECT id, "vendorId", active FROM auth_find_user(${email.trim()})`;
  return found ?? null;
}

function vendorUrl(pathAndQuery: string) {
  return `${process.env.NEXT_PUBLIC_VENDOR_URL ?? "http://localhost:3001"}${pathAndQuery}`;
}

export function sendVendorEmail(to: string, email: Email): Promise<SendResult> {
  return sendEmail(baseClient("vendor"), to, email);
}

async function tooMany(vendorId: string, userId: string, kind: "PASSWORD" | "VERIFY") {
  const recent = await createVendorDb(vendorId).userToken.count({
    where: { userId, kind, createdAt: { gt: new Date(Date.now() - HOUR) } },
  });
  return recent >= MAX_PER_HOUR;
}

/** A new one-time set-password link for a user. Older unused links stop working. */
export async function createPasswordLink(vendorId: string, userId: string, hours: number): Promise<string> {
  const db = createVendorDb(vendorId);
  await db.userToken.updateMany({ where: { userId, kind: "PASSWORD", usedAt: null }, data: { usedAt: new Date() } });
  const token = newToken();
  await db.userToken.create({
    data: { vendorId, userId, kind: "PASSWORD", secretHash: tokenId(token), expiresAt: new Date(Date.now() + hours * HOUR) },
  });
  return vendorUrl(`/reset?token=${token}`);
}

/**
 * "Forgot password?" Sends a reset link when the email belongs to an active
 * user. Says nothing either way, so the form can't be used to test emails.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const found = await findUser(email);
  if (!found || !found.active) return;
  if (await tooMany(found.vendorId, found.id, "PASSWORD")) return;
  const user = await createVendorDb(found.vendorId).user.findUniqueOrThrow({ where: { id: found.id } });
  const link = await createPasswordLink(found.vendorId, found.id, RESET_HOURS);
  await sendVendorEmail(user.email, emails.passwordReset(user.name, link));
}

async function tokenOwner(token: string) {
  if (!token) return null;
  const [row] = await baseClient("vendor").$queryRaw<{ id: string; vendorId: string; userId: string }[]>`
    SELECT * FROM auth_find_password_token(${tokenId(token)})`;
  if (!row) return null;
  const user = await createVendorDb(row.vendorId).user.findUnique({ where: { id: row.userId } });
  if (!user || !user.active) return null;
  return { row, user };
}

/** Who a set-password link is for, or null if it is expired, used or wrong. */
export async function checkPasswordLink(token: string): Promise<{ name: string; email: string } | null> {
  const found = await tokenOwner(token);
  return found ? { name: found.user.name, email: found.user.email } : null;
}

/** Set a new password from a link. Signs the user in everywhere else out, and returns a new session. */
export async function setPasswordWithLink(token: string, password: string): Promise<{ session?: string; error?: string }> {
  if (password.length < MIN_VENDOR_PASSWORD) return { error: `Use at least ${MIN_VENDOR_PASSWORD} characters.` };
  const found = await tokenOwner(token);
  if (!found) return { error: "This link has expired or was already used. Ask for a new one." };
  const { row, user } = found;
  const db = createVendorDb(row.vendorId);
  const now = new Date();
  // Mark the link used first, and only if nobody else just did.
  const { count } = await db.userToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
  if (count === 0) return { error: "This link has expired or was already used. Ask for a new one." };
  await db.user.update({
    where: { id: user.id },
    // Opening a link from the inbox proves the email address too.
    data: { passwordHash: await hashPassword(password), emailVerifiedAt: user.emailVerifiedAt ?? now },
  });
  await markVendorContactVerified(row.vendorId, user, now);
  await db.userSession.deleteMany({ where: { userId: user.id } });
  const session = newToken();
  await db.userSession.create({ data: { id: tokenId(session), userId: user.id, vendorId: row.vendorId, expiresAt: sessionExpiry() } });
  await db.auditLog.create({ data: { vendorId: row.vendorId, userId: user.id, action: "password_set_by_email" } });
  return { session };
}

async function markVendorContactVerified(vendorId: string, user: { role: string; email: string }, now: Date) {
  if (user.role !== "VENDOR_ADMIN") return;
  const db = createVendorDb(vendorId);
  const vendor = await db.vendor.findUniqueOrThrow({ where: { id: vendorId } });
  if (!vendor.contactVerifiedAt && vendor.contactEmail === user.email) {
    await db.vendor.update({ where: { id: vendorId }, data: { contactVerifiedAt: now } });
  }
}

function codeHash(userId: string, code: string) {
  return tokenId(`verify:${userId}:${code}`);
}

/** Email a new 6-digit code to confirm the address. Earlier codes stop working. */
export async function sendVerifyCode(email: string): Promise<SendResult | { sent: false; error: string }> {
  const found = await findUser(email);
  if (!found) return { sent: false, error: "No account with this email." };
  const db = createVendorDb(found.vendorId);
  const user = await db.user.findUniqueOrThrow({ where: { id: found.id } });
  if (user.emailVerifiedAt) return { sent: false, error: "This email is already confirmed." };
  if (await tooMany(found.vendorId, found.id, "VERIFY")) return { sent: false, error: "Too many codes. Wait an hour and try again." };
  await db.userToken.updateMany({ where: { userId: user.id, kind: "VERIFY", usedAt: null }, data: { usedAt: new Date() } });
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.userToken.create({
    data: { vendorId: found.vendorId, userId: user.id, kind: "VERIFY", secretHash: codeHash(user.id, code), expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000) },
  });
  return sendVendorEmail(user.email, emails.verifyCode(user.name, code));
}

/** Check a 6-digit code. Returns an error message, or null when the email is now confirmed. */
export async function confirmEmailCode(email: string, code: string): Promise<string | null> {
  const clean = code.replace(/\D/g, "");
  if (clean.length !== 6) return "Enter the 6-digit code from the email.";
  const found = await findUser(email);
  if (!found) return "That code is not right.";
  const db = createVendorDb(found.vendorId);
  const user = await db.user.findUniqueOrThrow({ where: { id: found.id } });
  if (user.emailVerifiedAt) return null;
  const pending = await db.userToken.findFirst({ where: { userId: user.id, kind: "VERIFY", usedAt: null }, orderBy: { createdAt: "desc" } });
  if (!pending || pending.expiresAt < new Date()) return "This code has expired. Send a new one.";
  if (pending.attempts >= MAX_CODE_TRIES) return "Too many wrong tries. Send a new code.";
  if (pending.secretHash !== codeHash(user.id, clean)) {
    await db.userToken.update({ where: { id: pending.id }, data: { attempts: { increment: 1 } } });
    return "That code is not right.";
  }
  const now = new Date();
  await db.userToken.update({ where: { id: pending.id }, data: { usedAt: now } });
  await db.user.update({ where: { id: user.id }, data: { emailVerifiedAt: now } });
  await markVendorContactVerified(found.vendorId, user, now);
  return null;
}

/** Whether brands can email their customers right now (the owner connected Gmail). */
export function customerEmailReady(): Promise<boolean> {
  return emailReady(baseClient("vendor"));
}
