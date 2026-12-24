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
  const [vendors, usage, settings, invoices, submissions, profiles] = await Promise.all([
    db.vendor.findMany({ orderBy: { createdAt: "desc" } }),
    db.$queryRaw<Usage[]>`SELECT * FROM vendor_usage`,
    getSettings(db),
    db.invoice.findMany({ orderBy: { createdAt: "desc" } }),
    db.paymentSubmission.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, vendorId: true, invoiceId: true, amount: true, reference: true, paidOn: true, note: true, status: true, reviewNote: true, createdAt: true, screenshotType: true },
    }),
    db.vendorProfile.findMany({ select: { vendorId: true, website: true } }),
  ]);
  const byId = new Map(usage.map((u) => [u.vendorId, u]));
  const website = new Map(profiles.map((p) => [p.vendorId, p.website]));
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
      website: website.get(v.id) ?? null,
      contactVerifiedAt: v.contactVerifiedAt,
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
  REJECTED: BILLING_TONE_STYLE.rejected,
  TRIAL: BILLING_TONE_STYLE.trial,
  ACTIVE: BILLING_TONE_STYLE.paid,
  SUSPENDED: BILLING_TONE_STYLE.suspended,
  ON_HOLD: BILLING_TONE_STYLE.hold,
  CANCELLED: BILLING_TONE_STYLE.overdue,
};

export const INVOICE_STYLE: Record<string, { bg: string; fg: string }> = {
  PAID: BILLING_TONE_STYLE.paid,
  DUE: BILLING_TONE_STYLE.due,
  OVERDUE: BILLING_TONE_STYLE.overdue,
  VOID: BILLING_TONE_STYLE.trial,
};

type TeamMember = { name: string; email: string; phone: string | null; role: string; active: boolean; lastLoginAt: Date | null; createdAt: Date };
type ActivityRow = { createdAt: Date; action: string; detail: string | null; userName: string | null; role: string | null; ip: string | null };
type VendorStats = { customersAdded: number; ordersAdded: number; followUps: number; signIns: number };

/** One vendor's page: account details, team, counts and activity. Still no customer data. */
export async function loadVendorDetail(id: string) {
  const c = await loadConsole();
  const v = c.rows.find((r) => r.id === id);
  if (!v) return null;
  const db = c.db;
  const [team, activity, [stats], profile, notes] = await Promise.all([
    db.$queryRaw<TeamMember[]>`SELECT * FROM admin_vendor_team(${id})`,
    db.$queryRaw<ActivityRow[]>`SELECT * FROM admin_vendor_activity(${id}, 100)`,
    db.$queryRaw<VendorStats[]>`SELECT * FROM admin_vendor_stats(${id})`,
    db.vendorProfile.findUnique({ where: { vendorId: id } }),
    db.ownerNote.findMany({ where: { vendorId: id }, orderBy: [{ talkedAt: "desc" }, { createdAt: "desc" }] }),
  ]);
  const invoices = c.invoices.filter((i) => i.vendorId === id).sort((a, b) => b.periodStart.getTime() - a.periodStart.getTime());
  const submissions = c.submissions.filter((s) => s.vendorId === id);
  return { v, team, activity, stats, profile, notes, invoices, submissions, settings: c.settings };
}
