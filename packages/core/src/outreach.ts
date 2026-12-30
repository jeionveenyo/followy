/**
 * Contacting a customer from their page: Call, WhatsApp, SMS and email.
 *
 * Calls, WhatsApp and SMS happen in another app that can't report back to
 * Followy. Pressing the button saves "opened" under the agent's name at once;
 * when the agent says how it went, the final entry takes its place.
 * Email is sent by Followy itself and saved only once it has gone out.
 */
import { baseClient, type Channel, type Outcome, type VendorDb, type VendorKey } from "@followy/db";
import { emails, sendEmail } from "@followy/mail";
import { logFollowUp, saveCustomerUpdate } from "./followups.ts";
import { DAY } from "./rules.ts";

export class OutreachError extends Error {}

/** All brands share one Gmail account (about 500 emails a day), so no brand may use it up. */
export const CUSTOMER_EMAILS_PER_DAY = 100;
const EMAILED = "customer_emailed";

const RESULTS: Record<string, { channel: Channel; outcome: Outcome }> = {
  CALL_TALKED: { channel: "CALL", outcome: "TALKED" },
  CALL_NO_ANSWER: { channel: "CALL", outcome: "NO_ANSWER" },
  WHATSAPP_SENT: { channel: "WHATSAPP", outcome: "SENT" },
  SMS_SENT: { channel: "SMS", outcome: "SENT" },
};

const APPS: Channel[] = ["CALL", "WHATSAPP", "SMS"];

/** The agent pressed Call, WhatsApp or SMS. Not a finished follow-up yet, so no dates or tasks change. */
export async function startOutreach(db: VendorDb, vendorId: string, input: { customerId: string; agentId: string; channel: string }) {
  const channel = APPS.find((a) => a === input.channel);
  if (!channel) throw new OutreachError("Unknown button.");
  await db.followUp.create({ data: { vendorId, customerId: input.customerId, agentId: input.agentId, channel, outcome: "STARTED" } });
}

export async function logOutreach(db: VendorDb, key: VendorKey, vendorId: string, input: { customerId: string; agentId: string; result: string; note: string }) {
  const r = Object.hasOwn(RESULTS, input.result) ? RESULTS[input.result]! : null;
  if (!r) throw new OutreachError("Pick what happened.");
  const entry = { customerId: input.customerId, agentId: input.agentId, ...r, note: input.note.trim().slice(0, 4000) || null };
  if (r.channel === "CALL") {
    // Same rules as the Update popup: due tasks are done, no answer = try again later.
    await saveCustomerUpdate(db, key, vendorId, { ...entry, decisions: [], newOrders: [] });
  } else {
    await logFollowUp(db, key, vendorId, { ...entry, outgoing: true });
  }
  // The final entry replaces the "opened" one from the same button press.
  const started = await db.followUp.findFirst({
    where: { customerId: input.customerId, agentId: input.agentId, channel: r.channel, outcome: "STARTED" },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (started) await db.followUp.delete({ where: { id: started.id } });
}

export async function sendCustomerEmail(
  db: VendorDb,
  key: VendorKey,
  vendor: { id: string; name: string; contactEmail: string },
  input: { customer: { id: string; emailEnc: string | null }; agentId: string; subject: string; message: string },
) {
  const to = key.decrypt(input.customer.emailEnc);
  const subject = input.subject.replace(/\s+/g, " ").trim();
  const message = input.message.trim();
  if (!to) throw new OutreachError("This customer has no email address.");
  if (!subject) throw new OutreachError("Write a subject.");
  if (!message) throw new OutreachError("Write a message.");
  if (subject.length > 150) throw new OutreachError("Keep the subject under 150 characters.");
  if (message.length > 5000) throw new OutreachError("Keep the message under 5,000 characters.");
  const today = await db.auditLog.count({ where: { action: EMAILED, createdAt: { gte: new Date(Date.now() - DAY) } } });
  if (today >= CUSTOMER_EMAILS_PER_DAY) throw new OutreachError(`Your brand has sent ${CUSTOMER_EMAILS_PER_DAY} emails in the last 24 hours. Try again later.`);

  const sent = await sendEmail(baseClient("vendor"), to, emails.customerMessage(vendor.name, subject, message), { fromName: vendor.name, replyTo: vendor.contactEmail });
  if (!sent.sent) throw new OutreachError("The email could not be sent, so nothing was added to the timeline. Try again in a few minutes.");
  await db.auditLog.create({ data: { vendorId: vendor.id, userId: input.agentId, action: EMAILED } });
  await logFollowUp(db, key, vendor.id, { customerId: input.customer.id, agentId: input.agentId, channel: "EMAIL", outcome: "SENT", note: `Subject: ${subject}\n${message}`, outgoing: true });
}
