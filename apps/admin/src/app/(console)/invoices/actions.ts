"use server";
import { revalidatePath } from "next/cache";
import { approvePayment, markInvoicePaid, rejectPayment } from "@followy/core";
import { adminDb } from "@followy/db";
import { requireOwner } from "@/lib/session";

function refresh() {
  revalidatePath("/invoices");
  revalidatePath("/");
  revalidatePath("/vendors", "layout");
}

export async function approve(submissionId: string) {
  await requireOwner();
  await approvePayment(adminDb(), submissionId);
  refresh();
}

export async function reject(submissionId: string, reason: string) {
  await requireOwner();
  await rejectPayment(adminDb(), submissionId, reason);
  refresh();
}

export async function markPaid(invoiceId: string, reference: string) {
  await requireOwner();
  await markInvoicePaid(adminDb(), invoiceId, reference.trim() || null);
  refresh();
}

export async function voidInvoice(invoiceId: string) {
  await requireOwner();
  await adminDb().invoice.update({ where: { id: invoiceId }, data: { status: "VOID" } });
  refresh();
}
