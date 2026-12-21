/**
 * Owner console → Settings → "Connect Gmail". Sends the owner to Google to
 * allow Followy to send email from their Gmail account.
 */
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getOwner } from "@followy/auth";
import { adminDb, decryptPlatformSecret } from "@followy/db";
import { gmailConsentUrl } from "@followy/mail";
import { gmailCallbackUrl, STATE_COOKIE } from "@/lib/gmail-connect";
import { readSessionToken } from "@/lib/session";

export async function GET(req: Request) {
  const back = new URL("/settings", req.url);
  if (!(await getOwner(await readSessionToken()))) return Response.redirect(new URL("/login", req.url));
  const s = await adminDb().mailSettings.findUnique({ where: { id: 1 } });
  if (!s?.gmailClientId || !s.gmailClientSecretEnc) {
    back.searchParams.set("gmail", "no-client");
    return Response.redirect(back);
  }
  const state = randomBytes(24).toString("base64url");
  // Lax, not strict: the browser must send it back when Google redirects here.
  (await cookies()).set(STATE_COOKIE, state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/email", maxAge: 600 });
  return Response.redirect(gmailConsentUrl({ clientId: s.gmailClientId, clientSecret: decryptPlatformSecret(s.gmailClientSecretEnc) }, gmailCallbackUrl(), state));
}
