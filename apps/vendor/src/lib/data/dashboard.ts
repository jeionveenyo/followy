import { vendorContext } from "@/lib/session";
import { readCustomer } from "@followy/core";

export async function getDashboard() {
  const { db, key, user } = await vendorContext();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const mine = user.role === "AGENT" ? { assignedToId: user.id } : {};

  const [customers, dueTasks, pendingOrders, deliveredThisMonth, newThisMonth, due] = await Promise.all([
    db.customer.count(),
    db.task.count({ where: { status: "OPEN", dueAt: { lte: now }, ...mine } }),
    db.order.count({ where: { status: "PENDING" } }),
    db.order.aggregate({ where: { status: "DELIVERED", decidedAt: { gte: monthStart } }, _sum: { amount: true } }),
    db.customer.count({ where: { createdAt: { gte: monthStart } } }),
    db.task.findMany({
      where: { status: "OPEN", dueAt: { lte: now }, ...mine },
      include: { customer: true, assignedTo: { select: { name: true } } },
      orderBy: { dueAt: "asc" },
      take: 10,
    }),
  ]);

  return {
    customers,
    dueTasks,
    pendingOrders,
    deliveredThisMonth: deliveredThisMonth._sum.amount ?? 0,
    newThisMonth,
    due: due.map((t) => ({ ...t, customer: readCustomer(key, t.customer) })),
  };
}
