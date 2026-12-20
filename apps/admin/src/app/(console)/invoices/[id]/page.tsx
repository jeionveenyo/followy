import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardTitle, Chip, EmptyState, PageHeader, dateTime, shortDate, taka } from "@followy/ui";
import { InvoiceButtons, ReviewButtons } from "@/components/payment-review";
import { BILLING_TONE_STYLE, INVOICE_STYLE, loadConsole } from "@/lib/vendors";

export const metadata = { title: "Invoice" };

const PAYMENT_STYLE: Record<string, { bg: string; fg: string }> = {
  SUBMITTED: BILLING_TONE_STYLE.review, APPROVED: BILLING_TONE_STYLE.paid, REJECTED: BILLING_TONE_STYLE.overdue,
};
const PAYMENT_LABEL: Record<string, string> = { SUBMITTED: "Waiting for your review", APPROVED: "Approved", REJECTED: "Rejected" };
const METHOD: Record<string, string> = { BANK: "Bank transfer", BKASH: "bKash", NAGAD: "Nagad", CARD: "Card" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { invoices, submissions, rows } = await loadConsole();
  const inv = invoices.find((i) => i.id === id);
  if (!inv) notFound();
  const v = rows.find((r) => r.id === inv.vendorId);
  const subs = submissions.filter((s) => s.invoiceId === id);
  const reviewing = subs.some((s) => s.status === "SUBMITTED");
  const open = inv.status === "DUE" || inv.status === "OVERDUE";
  const agentsFee = inv.perAgentFee * inv.agentCount;
  // The big screenshot: the one waiting for review, else the latest.
  const focus = subs.find((s) => s.status === "SUBMITTED") ?? subs[0];

  return (
    <>
      <PageHeader
        title={`Invoice ${inv.number}`}
        subtitle={<><Link href="/invoices" className="text-teal">Invoices</Link> · <Link href={`/vendors/${inv.vendorId}`} className="text-teal">{v?.name ?? "Vendor"}</Link></>}
        actions={<Chip style={INVOICE_STYLE[inv.status]}>{reviewing ? "pending review" : inv.status.toLowerCase()}</Chip>}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card className="flex flex-col gap-3">
          <CardTitle>Bill</CardTitle>
          <dl className="m-0 grid grid-cols-[140px_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-muted">Brand</dt><dd className="m-0"><Link href={`/vendors/${inv.vendorId}`} className="font-semibold text-ink">{v?.name}</Link>{v && <div className="text-muted">{v.contactEmail}</div>}</dd>
            <dt className="text-muted">Period</dt><dd className="m-0">{shortDate(inv.periodStart)} to {shortDate(inv.periodEnd)}</dd>
            <dt className="text-muted">Issued</dt><dd className="m-0">{dateTime(inv.createdAt)}</dd>
            <dt className="text-muted">Due</dt><dd className="m-0">{shortDate(inv.dueAt)}</dd>
            {inv.paidAt && <><dt className="text-muted">Paid</dt><dd className="m-0">{dateTime(inv.paidAt)}{inv.method ? ` · ${METHOD[inv.method] ?? inv.method}` : ""}{inv.paymentRef ? ` · ref ${inv.paymentRef}` : ""}</dd></>}
          </dl>
          <table className="w-full border-collapse text-sm">
            <tbody>
              <tr className="border-t border-line"><td className="py-2">Base fee</td><td className="py-2 text-right">{taka(inv.baseFee)}</td></tr>
              <tr className="border-t border-line"><td className="py-2">Agents: {inv.agentCount} × {taka(inv.perAgentFee)}</td><td className="py-2 text-right">{taka(agentsFee)}</td></tr>
              <tr className="border-t-2 border-ink font-bold"><td className="py-2">Total</td><td className="py-2 text-right">{taka(inv.total)}</td></tr>
            </tbody>
          </table>
          {open && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-body">Got the money another way?</span>
              <InvoiceButtons invoiceId={inv.id} />
            </div>
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <CardTitle>Payments sent for this invoice ({subs.length})</CardTitle>
          {subs.length === 0 ? <EmptyState>The brand hasn&apos;t sent a payment screenshot yet.</EmptyState> : (
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {subs.map((s) => (
                <li key={s.id} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[96px_1fr]">
                  <a href={`/payments/${s.id}`} target="_blank" rel="noreferrer" title="Open full size" className="block overflow-hidden rounded-lg border border-line bg-sand">
                    {s.screenshotType === "application/pdf" ? <span className="flex h-[96px] items-center justify-center text-sm font-semibold text-teal">PDF</span> : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/payments/${s.id}`} alt="" className="block h-[96px] w-full object-cover" />
                    )}
                  </a>
                  <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{taka(s.amount)}</strong>
                    <Chip style={PAYMENT_STYLE[s.status]}>{PAYMENT_LABEL[s.status] ?? s.status}</Chip>
                  </div>
                  <div className="text-sm text-body">Reference <strong className="text-ink">{s.reference}</strong> · paid on {shortDate(s.paidOn)} · sent {dateTime(s.createdAt)}</div>
                  {s.amount !== inv.total && <div className="text-sm font-semibold text-[#B42318]">Amount differs from the invoice total ({taka(inv.total)}).</div>}
                  {s.note && <div className="text-sm text-body">Note from brand: {s.note}</div>}
                  {s.reviewNote && <div className="text-sm text-body">Your note: {s.reviewNote}</div>}
                  {s.status === "SUBMITTED" && <ReviewButtons submissionId={s.id} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {focus && [focus].map((s) => (
        <Card key={s.id} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{s.status === "SUBMITTED" ? "Screenshot to check" : "Latest screenshot"} · {taka(s.amount)} · ref {s.reference}</CardTitle>
            <a href={`/payments/${s.id}`} target="_blank" rel="noreferrer" className="font-semibold text-teal">Open full size</a>
          </div>
          {s.screenshotType === "application/pdf" ? (
            <a href={`/payments/${s.id}`} target="_blank" rel="noreferrer" className="flex h-40 items-center justify-center rounded-lg border border-line bg-sand font-semibold text-teal">Open the PDF receipt</a>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/payments/${s.id}`} alt={`Payment screenshot for ${inv.number}`} className="mx-auto block max-h-[720px] w-auto max-w-full rounded-lg border border-line bg-sand object-contain" />
          )}
        </Card>
      ))}
    </>
  );
}
