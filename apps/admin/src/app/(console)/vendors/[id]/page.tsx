import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardTitle, Chip, EmptyState, PageHeader, StatGrid, StatTile, TableBox, num, relative, shortDate, taka } from "@followy/ui";
import { VendorActions } from "@/components/vendor-actions";
import { BILLING_TONE_STYLE, INVOICE_STYLE, VENDOR_STATUS_STYLE, loadConsole } from "@/lib/vendors";

export const metadata = { title: "Vendor" };

export default async function VendorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { rows, invoices, submissions } = await loadConsole();
  const v = rows.find((r) => r.id === id);
  if (!v) notFound();
  const inv = invoices.filter((i) => i.vendorId === id).sort((a, b) => b.periodStart.getTime() - a.periodStart.getTime());
  const subs = submissions.filter((s) => s.vendorId === id);

  return (
    <>
      <PageHeader title={v.name} subtitle={<>{v.contactEmail}{v.contactPhone ? ` · ${v.contactPhone}` : ""} · <Link href="/vendors" className="text-teal">All vendors</Link></>} actions={<Chip style={VENDOR_STATUS_STYLE[v.status]}>{v.status.toLowerCase()}</Chip>} />
      <StatGrid>
        <StatTile label="Customers" value={num(v.customerCount)} hint="Count only" />
        <StatTile label="Agents" value={v.agentCount} />
        <StatTile label="Monthly fee" value={taka(v.monthlyFee)} />
        <StatTile label="Billing" value={<Chip style={BILLING_TONE_STYLE[v.billing.tone]}>{v.billing.label}</Chip>} hint={v.trialEndsAt ? `Trial ${v.trialEndsAt > new Date() ? "ends" : "ended"} ${shortDate(v.trialEndsAt)}` : undefined} />
        <StatTile label="Paid so far" value={taka(v.paidTotal)} hint={`Since ${shortDate(v.activatedAt)} · active ${v.lastActiveAt ? relative(v.lastActiveAt) : "never"}`} />
      </StatGrid>
      <VendorActions id={v.id} name={v.name} status={v.status} canExtend={inv.length === 0} />
      <Card className="flex flex-col gap-3">
        <CardTitle>Invoices</CardTitle>
        {inv.length === 0 ? <EmptyState>No invoices yet (free trial).</EmptyState> : (
          <TableBox minWidth={640}>
            <thead><tr><th>Invoice</th><th>Period</th><th>Agents</th><th>Total</th><th>Due</th><th>Status</th></tr></thead>
            <tbody>
              {inv.map((i) => (
                <tr key={i.id}><th scope="row">{i.number}</th><td>{shortDate(i.periodStart)} to {shortDate(i.periodEnd)}</td><td>{i.agentCount}</td><td>{taka(i.total)}</td><td>{shortDate(i.dueAt)}</td><td><Chip style={INVOICE_STYLE[i.status]}>{i.status.toLowerCase()}</Chip></td></tr>
              ))}
            </tbody>
          </TableBox>
        )}
        {subs.length > 0 && <p className="m-0 text-sm text-body">{subs.length} payment screenshot{subs.length === 1 ? "" : "s"} sent. <Link href="/invoices" className="font-semibold text-teal">Open invoices</Link></p>}
      </Card>
    </>
  );
}
