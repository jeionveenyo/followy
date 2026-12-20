"use server";
import { revalidatePath } from "next/cache";
import { approvePayment, markInvoicePaid, rejectPayment, voidInvoice as voidInvoiceCore } from "@followy/core";
import { adminDb } from "@followy/db";
import { logVendorEvent, vendorIdOfInvoice } from "@/lib/activity";
import { requireOwner } from "@/lib/session";

function refresh() {
  revalidatePath("/invoices", "layout");
  revalidatePath("/");
  revalidatePath("/vendors", "layout");
}

export async function approve(submissionId: string) {
  await requireOwner();
  const sub = await submissionInfo(submissionId);
  await approvePayment(adminDb(), submissionId);
  if (sub) await logVendorEvent(sub.vendorId, "owner_payment_approved", sub.label);
  refresh();
}

export async function reject(submissionId: string, reason: string) {
  await requireOwner();
  const sub = await submissionInfo(submissionId);
  await rejectPayment(adminDb(), submissionId, reason);
  if (sub) await logVendorEvent(sub.vendorId, "owner_payment_rejected", sub.label);
  refresh();
}

export async function markPaid(invoiceId: string, reference: string) {
  await requireOwner();
  await markInvoicePaid(adminDb(), invoiceId, reference.trim() || null);
  const inv = await vendorIdOfInvoice(invoiceId);
  if (inv) await logVendorEvent(inv.vendorId, "owner_invoice_paid", inv.number);
  refresh();
}

export async function voidInvoice(invoiceId: string) {
  await requireOwner();
  await voidInvoiceCore(adminDb(), invoiceId);
  const inv = await vendorIdOfInvoice(invoiceId);
  if (inv) await logVendorEvent(inv.vendorId, "owner_invoice_voided", inv.number);
  refresh();
}

async function submissionInfo(id: string) {
  const s = await adminDb().paymentSubmission.findUnique({ where: { id }, select: { vendorId: true, amount: true, invoice: { select: { number: true } } } });
  return s ? { vendorId: s.vendorId, label: `${s.invoice.number} · ৳${s.amount.toLocaleString("en-US")}` } : null;
}
