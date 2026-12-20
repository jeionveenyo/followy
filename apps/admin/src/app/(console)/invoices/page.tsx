import Link from "next/link";
import { Card, CardTitle, Chip, EmptyState, PageHeader, StatGrid, StatTile, TableBox, dateTime, shortDate, taka, RowLink } from "@followy/ui";
import { InvoiceButtons, ReviewButtons } from "@/components/payment-review";
import { INVOICE_STYLE, loadConsole } from "@/lib/vendors";

export const metadata = { title: "Invoices" };

const FILTERS = [
  { key: "", label: "All" },
  { key: "open", label: "Unpaid" },
  { key: "OVERDUE", label: "Overdue" },
  { key: "PAID", label: "Paid" },
];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f = "" } = await searchParams;
  const { invoices, submissions, vendorName } = await loadConsole();
  const pending = submissions.filter((s) => s.status === "SUBMITTED");
  const reviewed = submissions.filter((s) => s.status !== "SUBMITTED").slice(0, 20);
  const waiting = new Set(pending.map((s) => s.invoiceId));
  const number = new Map(invoices.map((i) => [i.id, i.number]));
  const shown = invoices.filter((i) => (!f ? true : f === "open" ? i.status === "DUE" || i.status === "OVERDUE" : i.status === f));
  const sum = (st: string[]) => invoices.filter((i) => st.includes(i.status)).reduce((s, i) => s + i.total, 0);

  return (
    <>
      <PageHeader title="Invoices" subtitle="Check bank transfer screenshots and approve payments." />
      <StatGrid>
        <StatTile label="Waiting for review" value={pending.length} color={pending.length ? "#0E7C6B" : undefined} />
        <StatTile label="Unpaid" value={taka(sum(["DUE", "OVERDUE"]))} />
        <StatTile label="Overdue" value={taka(sum(["OVERDUE"]))} color="#E0483A" />
        <StatTile label="Paid (all time)" value={taka(sum(["PAID"]))} />
      </StatGrid>

      <Card className="flex flex-col gap-3">
        <CardTitle>Payments to check</CardTitle>
        {pending.length === 0 ? <EmptyState>No payments waiting.</EmptyState> : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {pending.map((s) => (
              <li key={s.id} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[160px_1fr]">
                <a href={`/invoices/${s.invoiceId}`} className="block overflow-hidden rounded-lg border border-line bg-sand">
                  {s.screenshotType === "application/pdf" ? (
                    <span className="flex h-[120px] items-center justify-center font-semibold text-teal">Open PDF</span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/payments/${s.id}`} alt={`Payment screenshot from ${vendorName.get(s.vendorId)}`} className="block h-[120px] w-full object-cover" />
                  )}
                </a>
                <div className="flex flex-col gap-1.5">
                  <div><Link href={`/vendors/${s.vendorId}`} className="font-bold text-ink">{vendorName.get(s.vendorId)}</Link> · <Link href={`/invoices/${s.invoiceId}`} className="text-teal">{number.get(s.invoiceId)}</Link> · <strong>{taka(s.amount)}</strong></div>
                  <div className="text-body">Reference <strong className="text-ink">{s.reference}</strong> · paid on {shortDate(s.paidOn)} · sent {dateTime(s.createdAt)}</div>
                  {s.note && <div className="text-body">Note: {s.note}</div>}
                  <ReviewButtons submissionId={s.id} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((x) => (
          <Link key={x.key} href={x.key ? `/invoices?f=${x.key}` : "/invoices"} className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold no-underline ${f === x.key ? "border-ink bg-ink text-sand" : "border-line bg-white text-ink"}`}>{x.label}</Link>
        ))}
      </div>
      {shown.length === 0 ? <EmptyState>No invoices.</EmptyState> : (
        <TableBox minWidth={900}>
          <thead><tr><th>Invoice</th><th>Brand</th><th>Period</th><th>Agents</th><th>Total</th><th>Due</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {shown.map((i) => (
              <RowLink key={i.id} href={`/invoices/${i.id}`}>
                <th scope="row"><Link href={`/invoices/${i.id}`} className="font-semibold text-ink">{i.number}</Link></th>
                <td><Link href={`/vendors/${i.vendorId}`} className="text-ink">{vendorName.get(i.vendorId)}</Link></td>
                <td>{shortDate(i.periodStart)} to {shortDate(i.periodEnd)}</td>
                <td>{i.agentCount}</td>
                <td>{taka(i.total)}</td>
                <td>{shortDate(i.dueAt)}</td>
                <td><Chip style={INVOICE_STYLE[i.status]}>{waiting.has(i.id) ? "pending review" : i.status.toLowerCase()}</Chip>{i.paymentRef && i.status === "PAID" && <div className="text-xs text-muted">{i.paymentRef}</div>}</td>
                <td><div className="flex items-center justify-end gap-2">{(i.status === "DUE" || i.status === "OVERDUE") && <InvoiceButtons invoiceId={i.id} />}<Link href={`/invoices/${i.id}`} className="font-semibold text-teal">View</Link></div></td>
              </RowLink>
            ))}
          </tbody>
        </TableBox>
      )}

      {reviewed.length > 0 && (
        <Card className="flex flex-col gap-3">
          <CardTitle>Recently checked</CardTitle>
          <TableBox minWidth={640}>
            <thead><tr><th>Brand</th><th>Invoice</th><th>Reference</th><th>Amount</th><th>Result</th><th>Screenshot</th></tr></thead>
            <tbody>
              {reviewed.map((s) => (
                <RowLink key={s.id} href={`/invoices/${s.invoiceId}`}>
                  <td>{vendorName.get(s.vendorId)}</td><td>{number.get(s.invoiceId)}</td><td>{s.reference}</td><td>{taka(s.amount)}</td>
                  <td>{s.status.toLowerCase()}{s.reviewNote && <div className="text-xs text-muted">{s.reviewNote}</div>}</td>
                  <td><Link href={`/invoices/${s.invoiceId}`} className="text-teal">View</Link></td>
                </RowLink>
              ))}
            </tbody>
          </TableBox>
        </Card>
      )}
    </>
  );
}
