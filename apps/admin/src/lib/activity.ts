/** Owner actions on a brand go into that brand's activity log (both sides see them). */
import { adminDb } from "@followy/db";

export async function logVendorEvent(vendorId: string, action: `owner_${string}`, detail?: string | null) {
  await adminDb().$executeRaw`SELECT admin_log_vendor_event(${vendorId}, ${action}, ${detail ?? null})`;
}

export async function vendorIdOfInvoice(invoiceId: string) {
  const i = await adminDb().invoice.findUnique({ where: { id: invoiceId }, select: { vendorId: true, number: true } });
  return i;
}
