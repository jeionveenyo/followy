/**
 * Gmail API over HTTPS.
 *
 * Followy sends email from the owner's Gmail account (veenyolab@gmail.com).
 * Gmail's SMTP ports are blocked on DigitalOcean droplets, so we use the Gmail
 * API on port 443 instead. The owner connects the account once in the owner
 * console (Settings > Email); we keep only the refresh token, encrypted.
 */

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

/** Send mail only, plus the address so we can show which account is connected. */
export const GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.send", "openid", "email"];

export type GmailClient = { clientId: string; clientSecret: string };

/** Where to send the owner to allow Followy to send email. */
export function gmailConsentUrl(client: GmailClient, redirectUri: string, state: string): string {
  const q = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GMAIL_SCOPES.join(" "),
    access_type: "offline",
    // Always ask, so Google always returns a refresh token.
    prompt: "consent",
    state,
  });
  return `${AUTH_URL}?${q}`;
}

/** Swap the code from Google's redirect for a refresh token and the account's address. */
export async function exchangeGmailCode(client: GmailClient, redirectUri: string, code: string): Promise<{ refreshToken: string; email: string }> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: client.clientId,
      client_secret: client.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const body = (await res.json()) as { refresh_token?: string; id_token?: string; error?: string; error_description?: string };
  if (!res.ok || !body.refresh_token) throw new Error(body.error_description || body.error || "Google did not return a refresh token.");
  const email = body.id_token ? idTokenEmail(body.id_token) : null;
  if (!email) throw new Error("Google did not say which account this is.");
  return { refreshToken: body.refresh_token, email };
}

/** The id_token comes straight from Google's token endpoint over TLS, so reading it without a signature check is fine. */
function idTokenEmail(idToken: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8")) as { email?: string };
    return payload.email?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

// Access tokens last an hour. Keep one per refresh token in memory.
const accessTokens = new Map<string, { token: string; expiresAt: number }>();

async function accessToken(client: GmailClient, refreshToken: string): Promise<string> {
  const cached = accessTokens.get(refreshToken);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: client.clientId,
      client_secret: client.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const body = (await res.json()) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!res.ok || !body.access_token) {
    // invalid_grant = the owner removed access, or the Google app is still in "Testing" (tokens die after 7 days).
    throw new Error(`Gmail sign-in failed: ${body.error_description || body.error || res.status}. Reconnect Gmail in Settings.`);
  }
  accessTokens.set(refreshToken, { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 });
  return body.access_token;
}

/** Send a complete MIME message through the Gmail API. */
export async function sendViaGmail(client: GmailClient, refreshToken: string, raw: Buffer): Promise<void> {
  const token = await accessToken(client, refreshToken);
  const res = await fetch(SEND_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ raw: raw.toString("base64url") }),
  });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 401) accessTokens.delete(refreshToken);
    throw new Error(`Gmail refused the email (${res.status}): ${text.slice(0, 300)}`);
  }
}
