import Link from "next/link";
import { Badge, EmptyState, PageHeader, TableBox, relative, shortDate, taka } from "@followy/ui";
import { customerLabel, deliveryRating } from "@followy/core";
import { listCustomers, PAGE_SIZE } from "@/lib/data/customers";
import { MOOD, RATING } from "@/components/labels";
import { cn } from "@followy/ui";

export const metadata = { title: "Customers" };

type Search = { q?: string; today?: string; priority?: string; inactive?: string; page?: string };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const today = sp.today === "1";
  const { customers, total, page, levels } = await listCustomers({
    q: sp.q,
    today,
    priority: sp.priority || undefined,
    inactiveDays: sp.inactive ? Number(sp.inactive) : undefined,
    page: sp.page ? Number(sp.page) : 1,
  });
  const now = new Date();
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const withParams = (patch: Partial<Search>) => `?${new URLSearchParams({ ...sp, ...patch } as Record<string, string>)}`;

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle={`${total.toLocaleString("en-IN")} ${today ? "to contact today" : total === 1 ? "customer" : "customers"}`}
        actions={
          <>
            <Link
              href={today ? withParams({ today: "", page: "1" }) : withParams({ today: "1", page: "1" })}
              className={cn("inline-flex min-h-11 items-center rounded-lg px-4 font-semibold", today ? "bg-ink text-white" : "bg-coral text-white")}
            >
              {today ? "Show all customers" : "Today's call list"}
            </Link>
            <Link href="/customers/new" className="inline-flex min-h-11 items-center rounded-lg bg-teal px-4 font-semibold text-white">Add customer</Link>
          </>
        }
      />

      <form className="flex flex-wrap items-end gap-3" role="search">
        {today && <input type="hidden" name="today" value="1" />}
        <input name="q" defaultValue={sp.q} placeholder="Search name, phone, email or ID" aria-label="Search" className="min-h-11 min-w-[260px] flex-1 rounded-lg border border-slate-300 bg-white px-3" />
        <select name="priority" defaultValue={sp.priority ?? ""} aria-label="Priority Level" className="min-h-11 rounded-lg border border-slate-300 bg-white px-3">
          <option value="">All Priority Levels</option>
          {levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <select name="inactive" defaultValue={sp.inactive ?? ""} aria-label="Last purchase" className="min-h-11 rounded-lg border border-slate-300 bg-white px-3">
          <option value="">Any last purchase</option>
          <option value="30">No purchase in 1 month</option>
          <option value="60">No purchase in 2 months</option>
          <option value="90">No purchase in 3 months</option>
          <option value="180">No purchase in 6 months</option>
        </select>
        <button className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 font-semibold">Filter</button>
      </form>

      {customers.length === 0 ? (
        <EmptyState>{today ? "No one to contact today." : "No customers match."}</EmptyState>
      ) : (
        <TableBox minWidth={1880}>
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Customer</th>
              <th scope="col">Division / District</th>
              <th scope="col">Priority Level</th>
              <th scope="col">Delivery rating</th>
              <th scope="col">Courier record</th>
              <th scope="col">Orders</th>
              <th scope="col">Pending</th>
              <th scope="col">Delivered / Returned / Cancelled</th>
              <th scope="col">Ordered</th>
              <th scope="col">Delivered</th>
              <th scope="col">Customer since</th>
              <th scope="col">Last purchase</th>
              <th scope="col">Last follow-up</th>
              <th scope="col">Next follow-up</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => {
              const rating = RATING[deliveryRating(c.deliveredOrders, c.returnedOrders)]!;
              const overdue = c.nextFollowUpAt && c.nextFollowUpAt <= now;
              return (
                <tr key={c.id} className="hover:bg-sand/60">
                  <th scope="row" className="font-semibold"><Link href={`/customers/${c.id}`} className="text-teal">{customerLabel(c.number)}</Link></th>
                  <td>
                    <Link href={`/customers/${c.id}`} className="flex flex-col">
                      <strong>{c.name}</strong>
                      <span className="text-xs text-muted">{c.phone ?? c.email}</span>
                    </Link>
                  </td>
                  <td>{[c.division, c.district].filter(Boolean).join(" / ") || "—"}</td>
                  <td>{c.priorityLevel ? <Badge color={c.priorityLevel.color}>{c.priorityLevel.name}</Badge> : "—"}</td>
                  <td><Badge color={rating.color}>{rating.label}</Badge></td>
                  <td className="text-xs">{c.courierRecord.join(", ") || "—"}</td>
                  <td>{c.totalOrders}</td>
                  <td>{c.pendingOrders || "—"}</td>
                  <td>{c.deliveredOrders} / {c.returnedOrders} / {c.cancelledOrders}</td>
                  <td>{taka(c.orderedAmount)}</td>
                  <td>{taka(c.deliveredAmount)}</td>
                  <td>{shortDate(c.firstPurchaseAt ?? c.createdAt)}</td>
                  <td>{relative(c.lastPurchaseAt, now)}</td>
                  <td>
                    {relative(c.lastFollowUpAt, now)}
                    {c.lastMood && <span className="block text-xs text-muted">{MOOD[c.lastMood]}</span>}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <span className={cn(overdue && "font-semibold text-coral")}>{relative(c.nextFollowUpAt, now)}</span>
                      <Link href={`/customers/${c.id}#update`} className="rounded-md bg-teal px-2.5 py-1 text-xs font-semibold text-white">Update</Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableBox>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center gap-3">
          {page > 1 && <Link href={withParams({ page: String(page - 1) })} className="font-semibold text-teal">← Previous</Link>}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages && <Link href={withParams({ page: String(page + 1) })} className="font-semibold text-teal">Next →</Link>}
        </nav>
      )}
    </>
  );
}
