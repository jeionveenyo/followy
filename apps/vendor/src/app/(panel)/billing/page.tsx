import { Badge, Card, EmptyState, PageHeader, StatTile, TableBox, shortDate, taka } from "@followy/ui";
import { adminContext } from "@/lib/require-admin";

export const metadata = { title: "Billing" };

export default async function BillingPage() {
  const { db, vendor } = await adminContext();
  const [settings, agentCount, invoices] = await Promise.all([
    db.platformSettings.findUnique({ where: { id: 1 } }),
    db.user.count({ where: { role: "AGENT", active: true } }),
    db.invoice.findMany({ orderBy: { periodStart: "desc" } }),
  ]);
  const base = settings?.baseFee ?? 1000;
  const per = settings?.perAgentFee ?? 200;

  return (
    <>
      <PageHeader title="Billing" subtitle="One plan: base fee plus a fee for each active agent." />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <StatTile label="Plan status" value={vendor.status === "TRIAL" ? "Free trial" : vendor.status.toLowerCase()} hint={vendor.trialEndsAt ? `Trial ends ${shortDate(vendor.trialEndsAt)}` : undefined} />
        <StatTile label="Active agents" value={agentCount} />
        <StatTile label="Next bill" value={taka(base + per * agentCount)} hint={`${taka(base)} + ${agentCount} × ${taka(per)}`} />
      </div>
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Invoices</h2>
        {invoices.length === 0 ? (
          <EmptyState>No invoices yet.</EmptyState>
        ) : (
          <TableBox minWidth={700}>
            <thead><tr><th>Invoice</th><th>Period</th><th>Agents</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id}>
                  <th scope="row">{i.number}</th>
                  <td>{shortDate(i.periodStart)} – {shortDate(i.periodEnd)}</td>
                  <td>{i.agentCount}</td>
                  <td>{taka(i.total)}</td>
                  <td><Badge color={i.status === "PAID" ? "#0E7C6B" : "#E0483A"}>{i.status.toLowerCase()}</Badge></td>
                </tr>
              ))}
            </tbody>
          </TableBox>
        )}
      </Card>
    </>
  );
}
