"use server";
import { revalidatePath } from "next/cache";
import { adminDb, encryptPlatformSecret } from "@followy/db";
import { emails, sendEmail } from "@followy/mail";
import { requireOwner } from "@/lib/session";
import type { FormState } from "./actions";

/** Owner pastes the Google OAuth client (from Google Cloud console) for the Gmail API. */
export async function saveGmailClient(_prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const clientId = String(form.get("clientId") ?? "").trim();
  const clientSecret = String(form.get("clientSecret") ?? "").trim();
  const fromName = String(form.get("fromName") ?? "").trim().slice(0, 60) || "Followy";
  if (!clientId.endsWith(".apps.googleusercontent.com")) return { error: "The Client ID ends with .apps.googleusercontent.com. Copy it from Google Cloud." };
  const db = adminDb();
  const current = await db.mailSettings.findUnique({ where: { id: 1 } });
  if (!clientSecret && !current?.gmailClientSecretEnc) return { error: "Paste the Client secret too." };
  const clientChanged = current?.gmailClientId !== clientId || !!clientSecret;
  const data = {
    gmailClientId: clientId,
    fromName,
    ...(clientSecret && { gmailClientSecretEnc: encryptPlatformSecret(clientSecret) }),
    // A different Google client needs Gmail connected again.
    ...(clientChanged && { gmailRefreshTokenEnc: null, gmailEmail: null, connectedAt: null }),
  };
  await db.mailSettings.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
  revalidatePath("/settings");
  return { ok: clientChanged ? "Saved. Now click Connect Gmail." : "Saved." };
}

export async function disconnectGmail(): Promise<void> {
  await requireOwner();
  await adminDb().mailSettings.updateMany({ where: { id: 1 }, data: { gmailRefreshTokenEnc: null, gmailEmail: null, connectedAt: null } });
  revalidatePath("/settings");
}

export async function sendTestEmail(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const to = String(form.get("to") ?? "").trim() || owner.email;
  const r = await sendEmail(adminDb(), to, emails.test());
  return r.sent ? { ok: `Test email sent to ${to}. Check the inbox (and spam folder).` } : { error: `Not sent: ${r.error}` };
}
