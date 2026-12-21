/**
 * Google sends the owner back here after they allow (or refuse) sending.
 * The owner's session cookie is SameSite=Strict, so it isn't sent on this
 * redirect from Google; the one-time state cookie set by /email/connect
 * (only reachable when signed in) proves the request is the owner's.
 */
import { cookies } from "next/headers";
import { adminDb, decryptPlatformSecret, encryptPlatformSecret } from "@followy/db";
import { exchangeGmailCode } from "@followy/mail";
import { gmailCallbackUrl, STATE_COOKIE } from "@/lib/gmail-connect";

/** Go back to Settings with a page load that starts on our own site, so the Strict session cookie is sent. */
function backToSettings(result: string) {
  const to = `/settings?gmail=${encodeURIComponent(result)}#email`;
  return new Response(`<!DOCTYPE html><meta http-equiv="refresh" content="0;url=${to}"><a href="${to}">Back to Settings</a>`, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const expected = jar.get(STATE_COOKIE)?.value;
  jar.delete({ name: STATE_COOKIE, path: "/email" });
  if (!expected || url.searchParams.get("state") !== expected) return backToSettings("expired");
  if (url.searchParams.get("error")) return backToSettings("denied");
  const code = url.searchParams.get("code");
  if (!code) return backToSettings("denied");

  const db = adminDb();
  const s = await db.mailSettings.findUnique({ where: { id: 1 } });
  if (!s?.gmailClientId || !s.gmailClientSecretEnc) return backToSettings("no-client");
  try {
    const { refreshToken, email } = await exchangeGmailCode({ clientId: s.gmailClientId, clientSecret: decryptPlatformSecret(s.gmailClientSecretEnc) }, gmailCallbackUrl(), code);
    await db.mailSettings.update({
      where: { id: 1 },
      data: { gmailRefreshTokenEnc: encryptPlatformSecret(refreshToken), gmailEmail: email, connectedAt: new Date() },
    });
    return backToSettings("connected");
  } catch (err) {
    console.error("[mail] Gmail connect failed:", err);
    return backToSettings("failed");
  }
}
