import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, EmptyState, PageHeader, StatTile, TableBox, dateTime, relative, shortDate, taka } from "@followy/ui";
import { customerLabel, deliveryRating } from "@followy/core";
import { getCustomerProfile } from "@/lib/data/customers";
import { MOOD, ORDER_STATUS, OUTCOME, RATING, TASK_REASON } from "@/components/labels";

export const metadata = { title: "Customer" };

export default async function CustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ merged?: string }>;
}) {
  const [{ id }, { merged }] = await Promise.all([params, searchParams]);
  const c = await getCustomerProfile(id);
  if (!c) notFound();
  const rating = RATING[deliveryRating(c.deliveredOrders, c.returnedOrders)]!;
  const now = new Date();

  return (
    <>
      {merged && (
        <p role="status" className="rounded-lg bg-teal-soft px-4 py-3 font-medium text-teal-dark">
          This phone or email already belongs to this customer, so no new ID was made.
        </p>
      )}
      <PageHeader
        title={c.name}
        subtitle={`${customerLabel(c.number)} · ${[c.phone, c.email].filter(Boolean).join(" · ")}`}
        actions={
          <>
            {c.priorityLevel && <Badge color={c.priorityLevel.color}>{c.priorityLevel.name}</Badge>}
            <Badge color={rating.color}>Delivery: {rating.label}</Badge>
          </>
        }
      />

      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        <StatTile label="Orders" value={c.totalOrders} hint={`${c.pendingOrders} pending`} />
        <StatTile label="Delivered / Returned / Cancelled" value={`${c.deliveredOrders} / ${c.returnedOrders} / ${c.cancelledOrders}`} />
        <StatTile label="Ordered" value={taka(c.orderedAmount)} hint={`${taka(c.deliveredAmount)} delivered`} />
        <StatTile label="Customer since" value={shortDate(c.firstPurchaseAt ?? c.createdAt)} hint={`Last purchase ${relative(c.lastPurchaseAt, now)}`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[2fr_1fr]">
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">Orders and courier record</h2>
          {c.orders.length === 0 ? (
            <EmptyState>No orders yet.</EmptyState>
          ) : (
            <TableBox minWidth={720}>
              <thead>
                <tr><th>Date</th><th>Amount</th><th>Status</th><th>Courier</th><th>Consignment</th><th>Delivery date</th></tr>
              </thead>
              <tbody>
                {c.orders.map((o) => (
                  <tr key={o.id}>
                    <td>{shortDate(o.orderedAt)}</td>
                    <td>{taka(o.amount)}</td>
                    <td><Badge color={ORDER_STATUS[o.status]!.color}>{ORDER_STATUS[o.status]!.label}</Badge></td>
                    <td>{o.courier?.name ?? "—"}</td>
                    <td>{o.consignmentId ?? "—"}</td>
                    <td>{shortDate(o.deliveryDate)}</td>
                  </tr>
                ))}
              </tbody>
            </TableBox>
          )}
        </Card>

        <Card id="update" className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">Next follow-ups</h2>
          {c.tasks.length === 0 ? (
            <EmptyState>Nothing scheduled.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">
              {c.tasks.map((t) => (
                <li key={t.id} className="flex items-center justify-between rounded-lg border border-line p-3">
                  <span>
                    <strong>{TASK_REASON[t.reason]}</strong>
                    <span className="block text-xs text-muted">{t.assignedTo?.name ?? "Unassigned"}</span>
                  </span>
                  <span className={t.dueAt <= now ? "font-semibold text-coral" : ""}>{relative(t.dueAt, now)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">The Update popup (log a call, record a voice note, decide pending orders) comes in the next step.</p>
        </Card>
      </div>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Timeline</h2>
        {c.followUps.length === 0 ? (
          <EmptyState>No calls or messages logged yet.</EmptyState>
        ) : (
          <ol className="flex flex-col gap-3">
            {c.followUps.map((f) => (
              <li key={f.id} className="rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{OUTCOME[f.outcome]} · {f.channel.toLowerCase()}</strong>
                  <span className="text-xs text-muted">{dateTime(f.createdAt)} · {f.agent?.name ?? "—"}</span>
                </div>
                {f.mood && <p className="mt-1 text-xs">{MOOD[f.mood]}</p>}
                {f.summary && <p className="mt-2">{f.summary}</p>}
                {f.note && <p className="mt-2 text-slate-700">{f.note}</p>}
                {f.suggestion && <p className="mt-2 rounded-md bg-amber-soft p-2 text-xs">Next time: {f.suggestion}</p>}
              </li>
            ))}
          </ol>
        )}
      </Card>
      <Link href="/customers" className="font-semibold text-teal">← All customers</Link>
    </>
  );
}
