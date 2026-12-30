import Link from "next/link";
import { customerCohorts } from "@followy/core";
import { BarList, Card, CardTitle, ColumnChart, PageHeader, StatGrid, StatTile, TableBox, buttonClass, monthYear, num, taka } from "@followy/ui";
import { CohortCard, FrequencyCard } from "@/components/cohort-card";
import { MOOD, OUTCOME } from "@/components/labels";
import { adminContext } from "@/lib/require-admin";

export const metadata = { title: "Reports" };

const RANGES = [
  { key: "7", label: "7 days" },
  { key: "30", label: "30 days" },
  { key: "90", label: "90 days" },
];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ d?: string; c?: string }> }) {
  const { d = "30", c } = await searchParams;
  const days = [7, 30, 90].includes(Number(d)) ? Number(d) : 30;
  const cohortMonths = c === "24" ? 24 : 12;
  const { db } = await adminContext();
  const since = new Date(Date.now() - days * 86_400_000);
  const sixMonths = new Date(Date.now() - 183 * 86_400_000);

  const [orders, followUps, agents, newCustomers, totalCustomers, monthly, levels, purchases] = await Promise.all([
    db.order.groupBy({ by: ["status"], where: { orderedAt: { gte: since } }, _count: true, _sum: { amount: true } }),
    db.followUp.findMany({ where: { createdAt: { gte: since }, outcome: { notIn: ["HISTORY", "LEVEL", "STARTED"] } }, select: { agentId: true, outcome: true, mood: true } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true, role: true } }),
    db.customer.count({ where: { createdAt: { gte: since } } }),
    db.customer.count(),
    db.order.findMany({ where: { orderedAt: { gte: sixMonths } }, select: { orderedAt: true, amount: true, status: true } }),
    db.customer.groupBy({ by: ["priorityLevelId"], _count: true }),
    db.order.findMany({ where: { status: "DELIVERED" }, select: { customerId: true, orderedAt: true } }),
  ]);
  const cohorts = customerCohorts(purchases, { cohorts: cohortMonths });
  const levelNames = new Map((await db.priorityLevel.findMany()).map((l) => [l.id, l.name]));
  const by = (s: string) => orders.find((o) => o.status === s);
  const totalOrders = orders.reduce((s, o) => s + o._count, 0);
  const delivered = by("DELIVERED")?._count ?? 0;
  const returned = by("RETURNED")?._count ?? 0;
  const decided = delivered + returned + (by("CANCELLED")?._count ?? 0);

  const perAgent = agents.map((a) => {
    const mine = followUps.filter((f) => f.agentId === a.id);
    return { name: a.name, calls: mine.length, noAnswer: mine.filter((f) => f.outcome === "NO_ANSWER").length, orders: mine.filter((f) => f.outcome === "ORDERED").length, happy: mine.filter((f) => f.mood === "HAPPY").length };
  }).sort((a, b) => b.calls - a.calls);

  const months: { label: string; value: number; display: string }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    const value = monthly.filter((o) => o.status === "DELIVERED" && o.orderedAt >= start && o.orderedAt < end).reduce((s, o) => s + o.amount, 0);
    months.push({ label: monthYear(start), value, display: taka(value) });
  }

  const outcomes = Object.entries(followUps.reduce<Record<string, number>>((m, f) => ({ ...m, [f.outcome]: (m[f.outcome] ?? 0) + 1 }), {}))
    .map(([k, v]) => ({ label: OUTCOME[k as keyof typeof OUTCOME] ?? k, value: v })).sort((a, b) => b.value - a.value);
  const moods = (["HAPPY", "NEUTRAL", "UPSET"] as const).map((m) => ({ label: MOOD[m].label, value: followUps.filter((f) => f.mood === m).length }));

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={`Last ${days} days`}
        actions={
          <div className="flex flex-wrap gap-2">
            {RANGES.map((r) => (
              <Link key={r.key} href={`/reports?d=${r.key}${cohortMonths === 24 ? "&c=24" : ""}`} className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold no-underline ${String(days) === r.key ? "border-ink bg-ink text-sand" : "border-line bg-white text-ink"}`}>{r.label}</Link>
            ))}
            <a href="/export/customers" className={buttonClass("secondary", "sm")}>Export customers</a>
          </div>
        }
      />
      <StatGrid>
        <StatTile label="Orders" value={num(totalOrders)} hint={taka(orders.reduce((s, o) => s + (o._sum.amount ?? 0), 0))} />
        <StatTile label="Delivered" value={num(delivered)} hint={taka(by("DELIVERED")?._sum.amount ?? 0)} color="#0E7C6B" />
        <StatTile label="Delivery rate" value={decided ? `${Math.round((delivered / decided) * 100)}%` : "–"} hint={`${returned} returned`} />
        <StatTile label="Follow-ups logged" value={num(followUps.length)} />
        <StatTile label="New customers" value={num(newCustomers)} hint={`${num(totalCustomers)} in total`} />
      </StatGrid>
      <FrequencyCard report={cohorts} totalCustomers={totalCustomers} />
      <CohortCard report={cohorts} show={cohortMonths} hrefFor={(n) => `/reports?d=${days}${n === 24 ? "&c=24" : ""}`} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3"><CardTitle>Delivered sales by month</CardTitle><ColumnChart rows={months} /></Card>
        <Card className="flex flex-col gap-3"><CardTitle>Call outcomes</CardTitle><BarList rows={outcomes} labelWidth={130} /></Card>
        <Card className="flex flex-col gap-3"><CardTitle>Customer mood</CardTitle><BarList rows={moods} /></Card>
        <Card className="flex flex-col gap-3"><CardTitle>Customers by Priority Level</CardTitle><BarList rows={levels.map((l) => ({ label: l.priorityLevelId ? levelNames.get(l.priorityLevelId) ?? "Other" : "Not set", value: l._count })).sort((a, b) => b.value - a.value)} /></Card>
      </div>
      <Card className="flex flex-col gap-3">
        <CardTitle>Team</CardTitle>
        <TableBox minWidth={560}>
          <thead><tr><th>Name</th><th>Follow-ups</th><th>No answer</th><th>Orders from calls</th><th>Happy customers</th></tr></thead>
          <tbody>{perAgent.map((a) => <tr key={a.name}><th scope="row">{a.name}</th><td>{a.calls}</td><td>{a.noAnswer}</td><td>{a.orders}</td><td>{a.happy}</td></tr>)}</tbody>
        </TableBox>
      </Card>
    </>
  );
}
