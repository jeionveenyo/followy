/** Shared by the Gmail connect and callback routes. */
export const STATE_COOKIE = "followy_gmail_state";

/** Must match an "Authorized redirect URI" of the Google OAuth client. */
export function gmailCallbackUrl() {
  return `${process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3002"}/email/callback`;
}
