import { createHash, randomBytes } from "node:crypto";

/** How long a sign-in lasts. */
export const SESSION_DAYS = 30;

/** A new random token for the browser cookie. */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** The database stores only this hash, never the token itself. */
export function tokenId(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sessionExpiry(): Date {
  return new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
}
