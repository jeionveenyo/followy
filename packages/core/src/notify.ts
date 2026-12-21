/**
 * Emails to a brand about its account and billing. Sent to the brand's
 * contact email from the owner side (owner console and the billing job).
 * Sending never fails the action that triggered it.
 */
import type { PrismaClient } from "@followy/db";
import { emails, sendEmail } from "@followy/mail";

function vendorUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_VENDOR_URL ?? "http://localhost:3001"}${path}`;
}

export async function notifyVendorApproved(db: PrismaClient, vendorId: string) {
  const v = await db.vendor.findUnique({ where: { id: vendorId } });
  if (!v) return;
  await sendEmail(db, v.contactEmail, emails.vendorApproved(v.name, vendorUrl("/login"), v.trialEndsAt));
}

export async function notifyInvoiceIssued(db: PrismaClient, invoiceId: string) {
  const inv = await db.invoice.findUnique({ where: { id: invoiceId }, include: { vendor: true } });
  if (!inv || inv.total <= 0) return;
  await sendEmail(db, inv.vendor.contactEmail, emails.invoiceIssued(inv.vendor.name, inv.number, inv.total, inv.dueAt, vendorUrl(`/billing/${inv.id}`)));
}

export async function notifyInvoicePaid(db: PrismaClient, invoiceId: string) {
  const inv = await db.invoice.findUnique({ where: { id: invoiceId }, include: { vendor: true } });
  if (!inv) return;
  await sendEmail(db, inv.vendor.contactEmail, emails.paymentApproved(inv.vendor.name, inv.number, inv.total));
}

export async function notifyPaymentRejected(db: PrismaClient, submissionId: string) {
  const sub = await db.paymentSubmission.findUnique({ where: { id: submissionId }, include: { invoice: true, vendor: true } });
  if (!sub) return;
  await sendEmail(
    db,
    sub.vendor.contactEmail,
    emails.paymentRejected(sub.vendor.name, sub.invoice.number, sub.reviewNote ?? "Payment could not be verified.", vendorUrl(`/billing/${sub.invoiceId}`)),
  );
}
