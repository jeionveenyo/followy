/**
 * Sending one email.
 *
 * Which way it goes, first match wins:
 *   1. Gmail API, when the owner connected Gmail in the owner console.
 *   2. SMTP, when SMTP_HOST / SMTP_USER / SMTP_PASS are set in .env
 *      (for hosts that allow SMTP; DigitalOcean blocks it).
 *   3. MAIL_OUTBOX_DIR set (local development and tests): the email is saved
 *      there as an .eml file instead of being sent.
 * Otherwise nothing is sent and the caller gets `{ sent: false }`, so a page
 * can fall back (for example, show a temporary password on screen).
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { decryptPlatformSecret, type PrismaClient } from "@followy/db";
import { sendViaGmail, type GmailClient } from "./gmail.ts";
import type { Email } from "./templates.ts";

export type MailDb = Pick<PrismaClient, "mailSettings">;
export type SendResult = { sent: true; via: "gmail" | "smtp" | "outbox" } | { sent: false; error: string };

type Gmail = { client: GmailClient; refreshToken: string; email: string; fromName: string };

/** The connected Gmail account, if any. */
export async function connectedGmail(db: MailDb): Promise<Gmail | null> {
  const s = await db.mailSettings.findUnique({ where: { id: 1 } });
  if (!s?.gmailClientId || !s.gmailClientSecretEnc || !s.gmailRefreshTokenEnc || !s.gmailEmail) return null;
  return {
    client: { clientId: s.gmailClientId, clientSecret: decryptPlatformSecret(s.gmailClientSecretEnc) },
    refreshToken: decryptPlatformSecret(s.gmailRefreshTokenEnc),
    email: s.gmailEmail,
    fromName: s.fromName,
  };
}

function smtpFromEnv() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  const port = Number(SMTP_PORT || 465);
  return {
    from: MAIL_FROM || `Followy <${SMTP_USER}>`,
    transport: nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } }),
  };
}

/** For email a brand sends to its own customer: the brand's name, and where replies go. */
export type SendOptions = { fromName?: string; replyTo?: string };
type From = string | { name: string; address: string };

/** Build the full message (headers, text and HTML parts) as bytes. */
async function compose(from: From, to: string, email: Email, replyTo?: string): Promise<Buffer> {
  const info = await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail({
    from,
    to,
    replyTo,
    subject: email.subject,
    text: email.text,
    html: email.html,
  });
  return info.message as Buffer;
}

/** Whether an email sent now has any way to go out. */
export async function emailReady(db: MailDb): Promise<boolean> {
  return !!(await connectedGmail(db)) || !!smtpFromEnv() || !!process.env.MAIL_OUTBOX_DIR;
}

/** Send an email. Never throws: failures come back as `{ sent: false, error }` and are logged. */
export async function sendEmail(db: MailDb, to: string, email: Email, options: SendOptions = {}): Promise<SendResult> {
  try {
    const gmail = await connectedGmail(db);
    if (gmail) {
      const raw = await compose({ name: options.fromName ?? gmail.fromName, address: gmail.email }, to, email, options.replyTo);
      await sendViaGmail(gmail.client, gmail.refreshToken, raw);
      return { sent: true, via: "gmail" };
    }
    const smtp = smtpFromEnv();
    if (smtp) {
      await smtp.transport.sendMail({ from: options.fromName ? { name: options.fromName, address: process.env.SMTP_USER! } : smtp.from, to, replyTo: options.replyTo, subject: email.subject, text: email.text, html: email.html });
      return { sent: true, via: "smtp" };
    }
    const outbox = process.env.MAIL_OUTBOX_DIR;
    if (outbox) {
      const raw = await compose({ name: options.fromName ?? "Followy", address: "outbox@localhost" }, to, email, options.replyTo);
      await mkdir(outbox, { recursive: true });
      const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${to.replace(/[^a-z0-9@.]/gi, "_")}`;
      await writeFile(path.join(outbox, `${name}.eml`), raw);
      await writeFile(path.join(outbox, `${name}.html`), email.html);
      return { sent: true, via: "outbox" };
    }
    console.warn(`[mail] Email sending is not set up; did not send "${email.subject}" to ${to}.`);
    return { sent: false, error: "Email sending is not set up yet." };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`[mail] Could not send "${email.subject}" to ${to}: ${error}`);
    return { sent: false, error };
  }
}
