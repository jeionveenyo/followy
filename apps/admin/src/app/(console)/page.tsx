import Link from "next/link";
import { Card, CardTitle, Chip, ColumnChart, EmptyState, Notice, PageHeader, StatGrid, StatTile, monthYear, num, shortDate, taka } from "@followy/ui";
import { BILLING_TONE_STYLE, loadConsole } from "@/lib/vendors";

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const { rows, invoices, submissions, vendorName } = await loadConsole();
  const live = rows.filter((r) => r.status !== "CANCELLED" && r.status !== "REJECTED");
  const pending = submissions.filter((s) => s.status === "SUBMITTED");
  const signups = rows.filter((r) => r.status === "PENDING");
  const overdue = rows.filter((r) => r.billing.tone === "overdue" || r.billing.tone === "suspended");
  const mrr = live.filter((r) => r.status === "ACTIVE").reduce((s, r) => s + r.monthlyFee, 0);

  // Paid revenue for the last 6 months.
  const months: { label: string; value: number; display: string }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    const value = invoices.filter((x) => x.status === "PAID" && x.paidAt && x.paidAt >= d && x.paidAt < next).reduce((s, x) => s + x.total, 0);
    months.push({ label: monthYear(d), value, display: taka(value) });
  }

  return (
    <>
      <PageHeader title="Overview" subtitle="Vendors, counts and billing. Customer data stays with each brand." />
      <StatGrid>
        <StatTile label="Vendors" value={num(live.length)} hint={`${live.filter((r) => r.status === "TRIAL").length} on free trial${signups.length ? ` · ${signups.length} waiting for approval` : ""}`} />
        <StatTile label="Customers (all brands)" value={num(live.reduce((s, r) => s + r.customerCount, 0))} hint="Count only" />
        <StatTile label="Agents" value={num(live.reduce((s, r) => s + r.agentCount, 0))} />
        <StatTile label="Monthly revenue" value={taka(mrr)} hint="Active vendors" color="#0E7C6B" />
        <StatTile label="Unpaid" value={taka(rows.reduce((s, r) => s + r.openTotal, 0))} color={overdue.length ? "#E0483A" : undefined} hint={`${overdue.length} overdue`} />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <CardTitle>Needs attention</CardTitle>
          {pending.length === 0 && overdue.length === 0 && signups.length === 0 ? (
            <EmptyState>Nothing waiting. All payments are checked.</EmptyState>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {signups.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-soft p-3">
                  <span><strong>{r.name}</strong> signed up {shortDate(r.createdAt)} ({r.contactEmail})</span>
                  <Link href={`/vendors/${r.id}`} className="font-semibold text-teal">Review sign-up</Link>
                </li>
              ))}
              {pending.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sand p-3">
                  <span><strong>{vendorName.get(s.vendorId)}</strong> sent {taka(s.amount)} ({s.reference})</span>
                  <Link href={`/invoices/${s.invoiceId}`} className="font-semibold text-teal">Review payment</Link>
                </li>
              ))}
              {overdue.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sand p-3">
                  <span><Link href={`/vendors/${r.id}`} className="font-bold text-ink">{r.name}</Link> owes {taka(r.openTotal)}</span>
                  <Chip style={BILLING_TONE_STYLE[r.billing.tone]}>{r.billing.label}</Chip>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="flex flex-col gap-3">
          <CardTitle>Payments received</CardTitle>
          <ColumnChart rows={months} />
        </Card>
      </div>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between"><CardTitle>Newest vendors</CardTitle><Link href="/vendors" className="font-semibold text-teal">All vendors</Link></div>
        {live.length === 0 ? <EmptyState>No vendors yet.</EmptyState> : (
          <ul className="m-0 flex list-none flex-col p-0">
            {live.slice(0, 5).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2.5 last:border-0">
                <Link href={`/vendors/${r.id}`} className="font-semibold text-ink">{r.name}</Link>
                <span className="text-body">{num(r.customerCount)} customers · {r.agentCount} agent{r.agentCount === 1 ? "" : "s"} · since {shortDate(r.activatedAt)}</span>
                <Chip style={BILLING_TONE_STYLE[r.billing.tone]}>{r.billing.label}</Chip>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Notice tone="info">Privacy: this console can only see brand names, counts and billing. Each brand's customer data is encrypted with its own key and the database blocks this console from reading it.</Notice>
    </>
  );
}
