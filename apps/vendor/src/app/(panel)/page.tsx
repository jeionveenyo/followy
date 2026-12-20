import Link from "next/link";
import { BarList, Card, CardTitle, ColumnChart, PageHeader, StatGrid, StatTile, greeting, longDate, num } from "@followy/ui";
import { getDashboard } from "@/lib/data/dashboard";
import { loadContext } from "@/lib/session";

export const metadata = { title: "Dashboard" };

/** ৳18.4L style for big Taka amounts (lakh). */
function lakh(n: number) {
  if (n >= 100_000) return `৳${(n / 100_000).toFixed(1)}L`;
  return `৳${num(n)}`;
}

export default async function DashboardPage() {
  const [d, { user, vendor }] = await Promise.all([getDashboard(), loadContext()]);
  const firstName = user.name.split(" ")[0];
  const agent = user.role === "AGENT";
  return (
    <>
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle={`${longDate(new Date())} · ${agent ? "Your customers" : vendor.name} at a glance`}
        actions={<Link href="/customers?today=1" className="rounded-[10px] bg-coral px-4 py-3 font-bold text-ink no-underline hover:text-ink">Open today&apos;s call list ({num(d.todayCount)})</Link>}
      />
      <StatGrid>
        <StatTile label={agent ? "My customers" : "Total customers"} value={num(d.customers)} hint={`${num(d.newThisMonth)} new this month`} />
        <StatTile label="Repeat rate" value={`${d.repeatRate}%`} hint="customers with 2+ orders" />
        <StatTile label="Revenue from repeat buyers" value={lakh(d.repeatRevenue)} hint="this month" />
        <StatTile label="Overdue follow-ups" value={num(d.overdue)} hint="timer has passed" color={d.overdue ? "#C4402F" : undefined} />
        <StatTile label="Delivery success" value={`${d.deliverySuccess}%`} hint={`Returns ${d.returnPct}% · Cancels ${d.cancelPct}%`} />
        <StatTile label="Orders awaiting decision" value={num(d.pendingOrders)} hint={`pending, ${d.pendingOld} for more than 2 days`} color={d.pendingOrders ? "#7A5410" : undefined} />
      </StatGrid>
      <div className="flex flex-wrap items-stretch gap-5">
        <Card className="flex-[2_1_480px]" aria-labelledby="h1">
          <h2 id="h1" className="m-0 mb-1 text-base font-bold">Repeat orders by month</h2>
          <p className="m-0 mb-2 text-[13px] text-muted">Orders from customers who had bought before</p>
          <ColumnChart rows={d.months} />
        </Card>
        <Card className="flex flex-[1_1_320px] flex-col gap-3">
          <CardTitle>Customer segments</CardTitle>
          {d.segments.map((s) => (
            <Link key={s.key} href={`/customers?seg=${s.key}`} className="flex justify-between rounded-[10px] border border-line p-3 text-ink no-underline hover:text-ink">
              <span>{s.label}</span><strong style={s.color ? { color: s.color } : undefined}>{num(s.value)}</strong>
            </Link>
          ))}
        </Card>
      </div>
      <div className="flex flex-wrap items-stretch gap-5">
        <Card className="flex-[1_1_420px]"><CardTitle className="mb-3.5">Customers by division</CardTitle><BarList rows={d.byDivision} /></Card>
        <Card className="flex-[1_1_420px]"><CardTitle className="mb-3.5">Customers by Priority Level</CardTitle><BarList rows={d.byLevel} /></Card>
      </div>
    </>
  );
}
