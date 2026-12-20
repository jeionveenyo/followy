import Link from "next/link";
import { Card, EmptyState, PageHeader, StatTile, relative, taka } from "@followy/ui";
import { customerLabel } from "@followy/core";
import { getDashboard } from "@/lib/data/dashboard";
import { TASK_REASON } from "@/components/labels";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const d = await getDashboard();
  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Who to contact today, and how your repeat customers are doing."
        actions={<Link href="/customers?today=1" className="inline-flex min-h-11 items-center rounded-lg bg-coral px-4 font-semibold text-white">Today&apos;s call list</Link>}
      />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <StatTile label="Follow-ups due now" value={d.dueTasks} tone={d.dueTasks ? "alert" : "default"} />
        <StatTile label="Customers" value={d.customers.toLocaleString("en-IN")} hint={`${d.newThisMonth} new this month`} />
        <StatTile label="Orders waiting for a result" value={d.pendingOrders} />
        <StatTile label="Delivered this month" value={taka(d.deliveredThisMonth)} />
      </div>
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Due follow-ups</h2>
        {d.due.length === 0 ? (
          <EmptyState>Nothing is due. Nice work.</EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {d.due.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <Link href={`/customers/${t.customerId}`} className="flex flex-col">
                  <strong>{t.customer.name}</strong>
                  <span className="text-xs text-muted">{customerLabel(t.customer.number)} · {t.customer.phone ?? t.customer.email}</span>
                </Link>
                <span>{TASK_REASON[t.reason]}</span>
                <span className="font-semibold text-coral">Due {relative(t.dueAt)}</span>
                <span className="text-muted">{t.assignedTo?.name ?? "Unassigned"}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
