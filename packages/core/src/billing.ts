/**
 * Subscription billing (decided by the owner, 2026-12-20):
 *
 *   1. A vendor gets a free trial from the day it is activated (7 days by
 *      default, PlatformSettings.trialDays).
 *   2. When the trial ends, the first invoice is issued: base fee + per-agent
 *      fee × active agents. The vendor has `payDays` (7) days to pay.
 *      Example: activated on the 1st → free until the 8th → invoice on the
 *      8th, pay by the 15th.
 *   3. After that, a new invoice is issued every month on the same day.
 *   4. Payment is a bank transfer. The vendor uploads a screenshot; it stays
 *      "under review" until the owner approves it (invoice PAID) or rejects it.
 *   5. An invoice not paid by its due date is OVERDUE. If `autoSuspend` is on,
 *      the vendor is suspended `suspendAfterDays` days after the due date
 *      (unless a payment is waiting for review). Approving the payment turns
 *      the account back on.
 *
 * `runBilling` is safe to run as often as you like (hourly cron + whenever the
 * owner opens the console): it only creates invoices that don't exist yet.
 * It uses the owner console's database role, which sees vendors, invoices and
 * counts only.
 */
import type { Invoice, PaymentSubmission, PlatformSettings, PrismaClient, Vendor } from "@followy/db";
import { DAY } from "./rules.ts";
import { notifyInvoiceIssued, notifyInvoicePaid, notifyPaymentRejected, notifyVendorApproved } from "./notify.ts";
import { flushMetaEvents, reportStage } from "./meta.ts";

export const DEFAULT_SETTINGS = {
  baseFee: 1000,
  perAgentFee: 200,
  trialDays: 7,
  payDays: 7,
  autoSuspend: true,
  suspendAfterDays: 7,
};

/** Same day of the month, n months later (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(date: Date, n: number): Date {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/** Start of every billing period that has begun by `now`. */
export function periodStarts(trialEndsAt: Date, now: Date): Date[] {
  const out: Date[] = [];
  for (let i = 0; i < 240; i++) {
    const start = addMonths(trialEndsAt, i);
    if (start > now) break;
    out.push(start);
  }
  return out;
}

export function monthlyFee(settings: Pick<PlatformSettings, "baseFee" | "perAgentFee">, agents: number): number {
  return settings.baseFee + settings.perAgentFee * agents;
}

type Usage = { vendorId: string; customerCount: number; agentCount: number; lastActiveAt: Date | null };

export async function getSettings(db: PrismaClient) {
  return (await db.platformSettings.findUnique({ where: { id: 1 } })) ?? { id: 1, ...DEFAULT_SETTINGS, updatedAt: new Date() } as PlatformSettings;
}

export async function getUsage(db: PrismaClient): Promise<Map<string, Usage>> {
  const rows = await db.$queryRaw<Usage[]>`SELECT * FROM vendor_usage`;
  return new Map(rows.map((r) => [r.vendorId, r]));
}

async function nextInvoiceNumber(db: PrismaClient): Promise<string> {
  const [row] = await db.$queryRaw<{ n: bigint }[]>`SELECT nextval('invoice_number_seq') AS n`;
  return `INV-${row!.n.toString()}`;
}

/** Create due invoices, mark overdue ones and suspend late payers. */
export async function runBilling(db: PrismaClient, now = new Date()) {
  const settings = await getSettings(db);
  const usage = await getUsage(db);
  const vendors = await db.vendor.findMany({
    where: { status: { in: ["TRIAL", "ACTIVE", "SUSPENDED"] } },
    include: { invoices: true, payments: { where: { status: "SUBMITTED" }, select: { invoiceId: true } } },
  });
  const result = { invoicesCreated: 0, markedOverdue: 0, suspended: 0 };

  for (const v of vendors) {
    // 1. New invoices (not while suspended: they can't use Followy then).
    if (v.trialEndsAt && v.status !== "SUSPENDED") {
      const have = new Set(v.invoices.map((i) => i.periodStart.getTime()));
      // Bill the current period only. The job runs every hour, so nothing is
      // skipped in normal use, and periods that passed while the vendor was
      // suspended are never billed afterwards.
      const current = periodStarts(v.trialEndsAt, now).at(-1);
      const toBill = current && !have.has(current.getTime()) ? [current] : [];
      for (const start of toBill) {
        const agents = usage.get(v.id)?.agentCount ?? 0;
        const invoice = await db.invoice.create({
          data: {
            number: await nextInvoiceNumber(db),
            vendorId: v.id,
            periodStart: start,
            periodEnd: addMonths(start, 1),
            baseFee: settings.baseFee,
            perAgentFee: settings.perAgentFee,
            agentCount: agents,
            total: monthlyFee(settings, agents),
            // Always give the full payment window from the day the invoice is issued.
            dueAt: new Date(Math.max(start.getTime(), now.getTime()) + settings.payDays * DAY),
            status: "DUE",
          },
        });
        v.invoices.push(invoice);
        result.invoicesCreated++;
        await notifyInvoiceIssued(db, invoice.id);
      }
      if (v.status === "TRIAL" && v.trialEndsAt <= now) {
        await db.vendor.update({ where: { id: v.id }, data: { status: "ACTIVE" } });
        v.status = "ACTIVE";
      }
    }

    // 2. Past due date → overdue.
    for (const inv of v.invoices) {
      if (inv.status === "DUE" && inv.dueAt < now) {
        await db.invoice.update({ where: { id: inv.id }, data: { status: "OVERDUE" } });
        inv.status = "OVERDUE";
        result.markedOverdue++;
      }
    }

    // 3. Too late → suspend (a payment waiting for review holds it off).
    if (settings.autoSuspend && v.status === "ACTIVE") {
      const waiting = new Set(v.payments.map((p) => p.invoiceId));
      const tooLate = v.invoices.some(
        (i) => i.status === "OVERDUE" && !waiting.has(i.id) && i.dueAt.getTime() + settings.suspendAfterDays * DAY < now.getTime(),
      );
      if (tooLate) {
        await db.vendor.update({ where: { id: v.id }, data: { status: "SUSPENDED" } });
        result.suspended++;
      }
    }
  }
  return result;
}

/** Turn a suspended vendor back on once nothing is overdue any more. */
async function reactivateIfClear(db: PrismaClient, vendorId: string) {
  const vendor = await db.vendor.findUnique({ where: { id: vendorId } });
  if (!vendor || vendor.status !== "SUSPENDED") return;
  const overdue = await db.invoice.count({ where: { vendorId, status: "OVERDUE" } });
  if (overdue === 0) await db.vendor.update({ where: { id: vendorId }, data: { status: "ACTIVE" } });
}

export async function approvePayment(db: PrismaClient, submissionId: string) {
  const sub = await db.paymentSubmission.findUniqueOrThrow({ where: { id: submissionId } });
  await db.paymentSubmission.update({ where: { id: sub.id }, data: { status: "APPROVED", reviewedAt: new Date() } });
  await db.invoice.update({
    where: { id: sub.invoiceId },
    data: { status: "PAID", paidAt: new Date(), method: "BANK", paymentRef: sub.reference },
  });
  // Any other screenshot sent for the same invoice is no longer needed.
  await db.paymentSubmission.updateMany({
    where: { invoiceId: sub.invoiceId, status: "SUBMITTED" },
    data: { status: "REJECTED", reviewNote: "Another payment for this invoice was approved.", reviewedAt: new Date() },
  });
  await reactivateIfClear(db, sub.vendorId);
  await notifyInvoicePaid(db, sub.invoiceId);
  await reportStage(db, sub.vendorId, "CUSTOMER");
}

export async function rejectPayment(db: PrismaClient, submissionId: string, reason: string) {
  await db.paymentSubmission.update({
    where: { id: submissionId },
    data: { status: "REJECTED", reviewNote: reason.trim() || "Payment could not be verified.", reviewedAt: new Date() },
  });
  await notifyPaymentRejected(db, submissionId);
}

/** Owner approves a website signup, also one declined earlier: the free trial starts now. */
export async function approveVendor(db: PrismaClient, vendorId: string, now = new Date()) {
  const settings = await getSettings(db);
  await db.vendor.update({
    where: { id: vendorId, status: { in: ["PENDING", "REJECTED"] } },
    data: { status: "TRIAL", activatedAt: now, trialEndsAt: new Date(now.getTime() + settings.trialDays * DAY) },
  });
  await notifyVendorApproved(db, vendorId);
  await reportStage(db, vendorId, "QUALIFIED", now);
}

/** Owner declines a website signup: it is kept as rejected and Meta is told it was a poor lead. */
export async function declineVendor(db: PrismaClient, vendorId: string) {
  await db.vendor.update({ where: { id: vendorId, status: "PENDING" }, data: { status: "REJECTED" } });
  await reportStage(db, vendorId, "DISQUALIFIED");
}

/**
 * Remove a vendor and all its data for good. A signup that was never approved
 * is first reported to Meta as a poor lead. If Meta can't be told, nothing is
 * deleted and its error is returned, unless `skipMeta` is set.
 */
export async function removeVendor(db: PrismaClient, vendorId: string, skipMeta = false): Promise<string | null> {
  const vendor = await db.vendor.findUniqueOrThrow({ where: { id: vendorId } });
  if (!skipMeta) {
    if (vendor.status === "PENDING" || vendor.status === "REJECTED") await reportStage(db, vendorId, "DISQUALIFIED");
    const error = await flushMetaEvents(db, vendorId);
    if (error) return error;
  }
  await db.vendor.delete({ where: { id: vendorId } });
  return null;
}

/** Owner pauses a brand by hand. Billing stops until the hold is lifted. */
export async function holdVendor(db: PrismaClient, vendorId: string) {
  await db.vendor.update({ where: { id: vendorId, status: { in: ["TRIAL", "ACTIVE", "SUSPENDED"] } }, data: { status: "ON_HOLD" } });
}

/** Owner cancels an invoice (e.g. billed by mistake). Turns access back on if nothing else is overdue. */
export async function voidInvoice(db: PrismaClient, invoiceId: string) {
  const inv = await db.invoice.update({ where: { id: invoiceId }, data: { status: "VOID" } });
  await db.paymentSubmission.updateMany({
    where: { invoiceId, status: "SUBMITTED" },
    data: { status: "REJECTED", reviewNote: "This invoice was cancelled.", reviewedAt: new Date() },
  });
  await reactivateIfClear(db, inv.vendorId);
}

/**
 * Owner turns a suspended or held vendor back on by hand. Late invoices get a
 * fresh payment window, so the hourly billing job doesn't suspend them again
 * straight away.
 */
export async function resumeVendor(db: PrismaClient, vendorId: string, now = new Date()) {
  const settings = await getSettings(db);
  await db.invoice.updateMany({
    where: { vendorId, OR: [{ status: "OVERDUE" }, { status: "DUE", dueAt: { lt: now } }] },
    data: { status: "DUE", dueAt: new Date(now.getTime() + settings.payDays * DAY) },
  });
  const vendor = await db.vendor.findUniqueOrThrow({ where: { id: vendorId } });
  const onTrial = vendor.trialEndsAt !== null && vendor.trialEndsAt > now;
  await db.vendor.update({ where: { id: vendorId, status: { in: ["SUSPENDED", "ON_HOLD", "CANCELLED"] } }, data: { status: onTrial ? "TRIAL" : "ACTIVE" } });
}

/** Owner marks an invoice paid without a screenshot (e.g. paid in cash). */
export async function markInvoicePaid(db: PrismaClient, invoiceId: string, reference: string | null) {
  const inv = await db.invoice.update({
    where: { id: invoiceId },
    data: { status: "PAID", paidAt: new Date(), method: "BANK", paymentRef: reference || "Marked paid by owner" },
  });
  await reactivateIfClear(db, inv.vendorId);
  await notifyInvoicePaid(db, invoiceId);
  await reportStage(db, inv.vendorId, "CUSTOMER");
}

export type BillingTone = "pending" | "rejected" | "hold" | "trial" | "paid" | "due" | "review" | "overdue" | "suspended";

/** One label for a vendor's billing state, used by both the vendor and owner apps. */
export function billingState(
  vendor: Pick<Vendor, "status" | "trialEndsAt">,
  invoices: Array<Pick<Invoice, "id" | "status" | "dueAt" | "total">>,
  submissions: Array<Pick<PaymentSubmission, "invoiceId" | "status">>,
  now = new Date(),
): { tone: BillingTone; label: string } {
  if (vendor.status === "PENDING") return { tone: "pending", label: "Waiting for approval" };
  if (vendor.status === "REJECTED") return { tone: "rejected", label: "Rejected" };
  if (vendor.status === "ON_HOLD") return { tone: "hold", label: "On hold" };
  if (vendor.status === "SUSPENDED") return { tone: "suspended", label: "Suspended" };
  const open = invoices.filter((i) => i.status === "DUE" || i.status === "OVERDUE");
  const reviewing = new Set(submissions.filter((s) => s.status === "SUBMITTED").map((s) => s.invoiceId));
  if (open.length && open.every((i) => reviewing.has(i.id))) return { tone: "review", label: "Payment under review" };
  if (open.some((i) => i.status === "OVERDUE")) return { tone: "overdue", label: "Overdue" };
  if (open.length) return { tone: "due", label: "Due" };
  if (vendor.status === "TRIAL" || (vendor.trialEndsAt && vendor.trialEndsAt > now && invoices.length === 0)) {
    return { tone: "trial", label: "Free trial" };
  }
  return { tone: "paid", label: "Paid" };
}

/** Colours for billing badges (brand palette). */
export const BILLING_TONE_STYLE: Record<BillingTone, { bg: string; fg: string }> = {
  pending: { bg: "#FCEBC2", fg: "#7A5410" },
  rejected: { bg: "#FFE1DC", fg: "#9A2E22" },
  hold: { bg: "#13212E", fg: "#F7F3EC" },
  trial: { bg: "#E4E7EB", fg: "#13212E" },
  paid: { bg: "#D7EFEA", fg: "#0A5F52" },
  due: { bg: "#FCEBC2", fg: "#7A5410" },
  review: { bg: "#E6F4F1", fg: "#0A5F52" },
  overdue: { bg: "#FFE1DC", fg: "#9A2E22" },
  suspended: { bg: "#13212E", fg: "#F7F3EC" },
};
