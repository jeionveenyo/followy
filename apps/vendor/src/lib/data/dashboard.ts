/** Numbers for the Dashboard (UI canvas). Agents see only their own customers. */
import { DAY } from "@followy/core";
import { customerScope, vendorContext } from "@/lib/session";
import { listCustomers } from "@/lib/data/customers";

/** First moment of the month (Dhaka time) `back` months ago, as UTC. */
function dhakaMonthStart(now: Date, back = 0) {
  const d = new Date(now.getTime() + 6 * 3_600_000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1) - 6 * 3_600_000);
}

export async function getDashboard() {
  const { db, user } = await vendorContext();
  const now = new Date();
  const scope = customerScope(user);
  const monthStart = dhakaMonthStart(now);
  const sixMonthsAgo = dhakaMonthStart(now, 5);

  const [customers, orders, overdue, levels, today] = await Promise.all([
    db.customer.findMany({
      where: scope,
      select: { id: true, createdAt: true, totalOrders: true, deliveredOrders: true, returnedOrders: true, cancelledOrders: true, pendingOrders: true, lastPurchaseAt: true, firstPurchaseAt: true, division: true, priorityLevelId: true },
    }),
    db.order.findMany({
      where: { customer: scope, orderedAt: { gte: sixMonthsAgo } },
      select: { customerId: true, orderedAt: true, amount: true, status: true },
    }),
    db.task.count({ where: { status: "OPEN", dueAt: { lte: now }, customer: scope, ...(user.role === "AGENT" ? { assignedToId: user.id } : {}) } }),
    db.priorityLevel.findMany({ orderBy: { sortOrder: "asc" } }),
    listCustomers({ today: true }),
  ]);
  const pendingOld = await db.order.count({ where: { status: "PENDING", customer: scope, orderedAt: { lte: new Date(now.getTime() - 2 * DAY) } } });

  const first = new Map(customers.map((c) => [c.id, c.firstPurchaseAt?.getTime() ?? Infinity]));
  const isRepeat = (o: { customerId: string; orderedAt: Date }) => o.orderedAt.getTime() > (first.get(o.customerId) ?? Infinity);
  const buyers = customers.filter((c) => c.totalOrders > 0);
  const sum = (f: (c: (typeof customers)[number]) => number) => customers.reduce((s, c) => s + f(c), 0);
  const delivered = sum((c) => c.deliveredOrders);
  const returned = sum((c) => c.returnedOrders);
  const cancelled = sum((c) => c.cancelledOrders);
  const closed = delivered + returned + cancelled;
  const pct = (n: number) => (closed ? Math.round((n / closed) * 100) : 0);
  const days = (c: (typeof customers)[number]) => (c.lastPurchaseAt ? (now.getTime() - c.lastPurchaseAt.getTime()) / DAY : null);

  const months = Array.from({ length: 6 }, (_, i) => {
    const start = dhakaMonthStart(now, 5 - i);
    const end = dhakaMonthStart(now, 4 - i);
    const label = new Date(start.getTime() + 6 * 3_600_000).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
    return { label, value: orders.filter((o) => o.orderedAt >= start && o.orderedAt < end && isRepeat(o) && o.status !== "CANCELLED").length };
  });

  const byDivision = new Map<string, number>();
  for (const c of customers) if (c.division) byDivision.set(c.division, (byDivision.get(c.division) ?? 0) + 1);

  return {
    customers: customers.length,
    newThisMonth: customers.filter((c) => c.createdAt >= monthStart).length,
    repeatRate: buyers.length ? Math.round((buyers.filter((c) => c.totalOrders >= 2).length / buyers.length) * 100) : 0,
    repeatRevenue: orders.filter((o) => o.orderedAt >= monthStart && isRepeat(o) && o.status !== "CANCELLED" && o.status !== "RETURNED").reduce((s, o) => s + o.amount, 0),
    overdue,
    deliverySuccess: pct(delivered),
    returnPct: pct(returned),
    cancelPct: pct(cancelled),
    pendingOrders: sum((c) => c.pendingOrders),
    pendingOld,
    todayCount: today.todayCount,
    months,
    segments: [
      { key: "once", label: "Bought once", value: customers.filter((c) => c.totalOrders === 1).length },
      { key: "regular", label: "Buys regularly", value: customers.filter((c) => c.totalOrders >= 2 && (days(c) ?? 999) < 60).length },
      { key: "slipping", label: "Slipping away (60+ days)", value: customers.filter((c) => { const d = days(c); return d !== null && d >= 60 && d < 120; }).length, color: "#8A5F0D" },
      { key: "lost", label: "Lost (120+ days)", value: customers.filter((c) => (days(c) ?? 0) >= 120).length, color: "#B4382A" },
    ],
    byDivision: [...byDivision].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value })),
    byLevel: levels.map((l) => ({ label: l.name, value: customers.filter((c) => c.priorityLevelId === l.id).length })),
  };
}
