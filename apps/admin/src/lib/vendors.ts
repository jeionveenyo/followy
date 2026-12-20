/** Owner console data. Vendors, counts and billing only: never customer data. */
import { BILLING_TONE_STYLE, billingState, getSettings, monthlyFee, runBilling, type BillingTone } from "@followy/core";
import { adminDb } from "@followy/db";
import { requireOwner } from "@/lib/session";

type Usage = { vendorId: string; customerCount: number; agentCount: number; lastActiveAt: Date | null };

export async function loadConsole() {
  await requireOwner();
  const db = adminDb();
  // Billing is also run by an hourly cron; running it here keeps the console exact.
  await runBilling(db);
  const [vendors, usage, settings, invoices, submissions] = await Promise.all([
    db.vendor.findMany({ orderBy: { createdAt: "desc" } }),
    db.$queryRaw<Usage[]>`SELECT * FROM vendor_usage`,
    getSettings(db),
    db.invoice.findMany({ orderBy: { createdAt: "desc" } }),
    db.paymentSubmission.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, vendorId: true, invoiceId: true, amount: true, reference: true, paidOn: true, note: true, status: true, reviewNote: true, createdAt: true, screenshotType: true },
    }),
  ]);
  const byId = new Map(usage.map((u) => [u.vendorId, u]));
  const rows = vendors.map((v) => {
    const u = byId.get(v.id);
    const inv = invoices.filter((i) => i.vendorId === v.id);
    const subs = submissions.filter((s) => s.vendorId === v.id);
    const state = billingState(v, inv, subs);
    return {
      id: v.id,
      name: v.name,
      contactEmail: v.contactEmail,
      contactPhone: v.contactPhone,
      status: v.status,
      activatedAt: v.activatedAt,
      trialEndsAt: v.trialEndsAt,
      createdAt: v.createdAt,
      customerCount: Number(u?.customerCount ?? 0),
      agentCount: Number(u?.agentCount ?? 0),
      lastActiveAt: u?.lastActiveAt ?? null,
      monthlyFee: monthlyFee(settings, Number(u?.agentCount ?? 0)),
      billing: state,
      openTotal: inv.filter((i) => i.status === "DUE" || i.status === "OVERDUE").reduce((s, i) => s + i.total, 0),
      paidTotal: inv.filter((i) => i.status === "PAID").reduce((s, i) => s + i.total, 0),
    };
  });
  return { db, rows, settings, invoices, submissions, vendorName: new Map(vendors.map((v) => [v.id, v.name])) };
}

export type VendorRow = Awaited<ReturnType<typeof loadConsole>>["rows"][number];
export { BILLING_TONE_STYLE, type BillingTone };

export const VENDOR_STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  PENDING: BILLING_TONE_STYLE.pending,
  TRIAL: BILLING_TONE_STYLE.trial,
  ACTIVE: BILLING_TONE_STYLE.paid,
  SUSPENDED: BILLING_TONE_STYLE.suspended,
  CANCELLED: BILLING_TONE_STYLE.overdue,
};

export const INVOICE_STYLE: Record<string, { bg: string; fg: string }> = {
  PAID: BILLING_TONE_STYLE.paid,
  DUE: BILLING_TONE_STYLE.due,
  OVERDUE: BILLING_TONE_STYLE.overdue,
  VOID: BILLING_TONE_STYLE.trial,
};
