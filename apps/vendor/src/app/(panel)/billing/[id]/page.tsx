import Link from "next/link";
import { notFound } from "next/navigation";
import { BILLING_TONE_STYLE } from "@followy/core";
import { Card, CardTitle, Chip, FollowyWordmark, PageHeader, dateTime, shortDate, taka } from "@followy/ui";
import { PrintButton } from "@/components/print-button";
import { adminContext } from "@/lib/require-admin";

export const metadata = { title: "Invoice" };

const INVOICE_STYLE: Record<string, { bg: string; fg: string }> = {
  PAID: BILLING_TONE_STYLE.paid, DUE: BILLING_TONE_STYLE.due, OVERDUE: BILLING_TONE_STYLE.overdue, VOID: BILLING_TONE_STYLE.trial,
};
const REVIEW_LABEL = { SUBMITTED: "Pending review", APPROVED: "Approved", REJECTED: "Rejected" } as const;
const REVIEW_STYLE = { SUBMITTED: BILLING_TONE_STYLE.review, APPROVED: BILLING_TONE_STYLE.paid, REJECTED: BILLING_TONE_STYLE.overdue };

export default async function VendorInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, vendor } = await adminContext({ allowSuspended: true });
  const [inv, settings] = await Promise.all([
    db.invoice.findUnique({
      where: { id },
      include: { payments: { orderBy: { createdAt: "desc" }, select: { id: true, status: true, reference: true, amount: true, paidOn: true, note: true, reviewNote: true, createdAt: true, screenshotType: true } } },
    }),
    db.platformSettings.findUnique({ where: { id: 1 } }),
  ]);
  if (!inv) notFound();
  const reviewing = inv.payments.some((p) => p.status === "SUBMITTED");
  const statusLabel = inv.status === "PAID" ? "Paid" : reviewing ? "Pending review" : inv.status === "OVERDUE" ? "Overdue" : inv.status === "VOID" ? "Void" : "Due";

  return (
    <>
      <div className="print:hidden">
        <PageHeader title={`Invoice ${inv.number}`} subtitle={<Link href="/billing" className="text-teal">Billing</Link>} actions={<PrintButton />} />
      </div>
      <Card className="flex flex-col gap-5 print:border-0 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <FollowyWordmark height={28} />
          <div className="text-right">
            <div className="text-xl font-bold">Invoice {inv.number}</div>
            <Chip style={INVOICE_STYLE[inv.status]}>{statusLabel}</Chip>
          </div>
        </div>
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <div className="text-muted">Billed to</div>
            <div className="font-semibold">{vendor.name}</div>
            <div>{vendor.contactEmail}</div>
            {vendor.contactPhone && <div>{vendor.contactPhone}</div>}
          </div>
          <dl className="m-0 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted">Issued</dt><dd className="m-0">{shortDate(inv.createdAt)}</dd>
            <dt className="text-muted">Period</dt><dd className="m-0">{shortDate(inv.periodStart)} to {shortDate(inv.periodEnd)}</dd>
            <dt className="text-muted">Due</dt><dd className="m-0">{shortDate(inv.dueAt)}</dd>
            {inv.paidAt && <><dt className="text-muted">Paid</dt><dd className="m-0">{shortDate(inv.paidAt)}{inv.paymentRef ? ` · ref ${inv.paymentRef}` : ""}</dd></>}
          </dl>
        </div>
        <table className="w-full border-collapse text-sm">
          <thead><tr className="border-b border-ink text-left"><th className="py-2">Item</th><th className="py-2 text-right">Amount</th></tr></thead>
          <tbody>
            <tr className="border-b border-line"><td className="py-2">Followy plan, base fee</td><td className="py-2 text-right">{taka(inv.baseFee)}</td></tr>
            <tr className="border-b border-line"><td className="py-2">Active agents: {inv.agentCount} × {taka(inv.perAgentFee)}</td><td className="py-2 text-right">{taka(inv.perAgentFee * inv.agentCount)}</td></tr>
            <tr className="font-bold"><td className="py-2">Total</td><td className="py-2 text-right">{taka(inv.total)}</td></tr>
          </tbody>
        </table>
        {(inv.status === "DUE" || inv.status === "OVERDUE") && (
          <div className="rounded-lg bg-sand p-3 text-sm">
            Pay by bank transfer to <strong>{settings?.bankAccountName}</strong>, account <strong>{settings?.bankAccountNumber}</strong>, {settings?.bankName}, {settings?.bankBranch} (routing {settings?.bankRouting}).
            <span className="print:hidden"> Then upload the screenshot on the <Link href="/billing" className="font-semibold text-teal">Billing</Link> page.</span>
          </div>
        )}
      </Card>

      {inv.payments.length > 0 && (
        <Card className="flex flex-col gap-3 print:hidden">
          <CardTitle>Payments you sent for this invoice</CardTitle>
          {inv.payments.map((p) => (
            <div key={p.id} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[200px_1fr]">
              <a href={`/billing-files/${p.id}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-line bg-sand">
                {p.screenshotType === "application/pdf" ? (
                  <span className="flex h-[140px] items-center justify-center font-semibold text-teal">Open PDF</span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/billing-files/${p.id}`} alt="Your payment screenshot" className="block h-[140px] w-full object-cover" />
                )}
              </a>
              <div className="flex flex-col gap-1.5 text-sm">
                <div className="flex flex-wrap items-center gap-2"><strong>{taka(p.amount)}</strong><Chip style={REVIEW_STYLE[p.status]}>{REVIEW_LABEL[p.status]}</Chip></div>
                <div className="text-body">Reference <strong className="text-ink">{p.reference}</strong> · paid on {shortDate(p.paidOn)} · sent {dateTime(p.createdAt)}</div>
                {p.note && <div className="text-body">Your note: {p.note}</div>}
                {p.reviewNote && <div className="text-coral-text">From Followy: {p.reviewNote}</div>}
              </div>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
