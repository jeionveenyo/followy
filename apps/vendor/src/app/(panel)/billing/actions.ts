"use server";
import { revalidatePath } from "next/cache";
import { adminContext } from "@/lib/require-admin";

const MAX_BYTES = 3 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];

export type PayState = { ok?: string; error?: string };

/** Vendor sends a bank-transfer screenshot for an invoice. It waits for the owner's review. */
export async function submitPayment(_prev: PayState, form: FormData): Promise<PayState> {
  const { db, vendor } = await adminContext({ allowSuspended: true });
  const invoiceId = String(form.get("invoiceId") ?? "");
  const reference = String(form.get("reference") ?? "").trim();
  const paidOnRaw = String(form.get("paidOn") ?? "");
  const note = String(form.get("note") ?? "").trim();
  const file = form.get("screenshot");

  const invoice = await db.invoice.findFirst({ where: { id: invoiceId, vendorId: vendor.id } });
  if (!invoice || invoice.status === "PAID" || invoice.status === "VOID") return { error: "This invoice is not open for payment." };
  if (!reference) return { error: "Enter the transaction or reference number." };
  if (!(file instanceof File) || file.size === 0) return { error: "Attach the payment screenshot." };
  if (file.size > MAX_BYTES) return { error: "The screenshot must be 3 MB or smaller." };
  if (!TYPES.includes(file.type)) return { error: "Upload a PNG, JPG, WEBP or PDF file." };
  const waiting = await db.paymentSubmission.count({ where: { invoiceId, status: "SUBMITTED" } });
  if (waiting) return { error: "A payment for this invoice is already under review." };

  const paidOn = paidOnRaw ? new Date(`${paidOnRaw}T12:00:00+06:00`) : new Date();
  await db.paymentSubmission.create({
    data: {
      vendorId: vendor.id,
      invoiceId,
      amount: invoice.total,
      reference: reference.slice(0, 120),
      paidOn,
      note: note.slice(0, 500) || null,
      screenshot: new Uint8Array(await file.arrayBuffer()),
      screenshotType: file.type,
    },
  });
  revalidatePath("/billing");
  return { ok: `Payment for ${invoice.number} sent. It shows as Pending until Followy checks it.` };
}
