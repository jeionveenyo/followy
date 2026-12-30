/**
 * Read queries for the Customers pages. Writes live in each page's actions.ts
 * and the business rules in @followy/core.
 */
import { customerLabel, deliveryRating, DAY, endOfTodayDhaka, levelChangeText, ORDER_DECISION_AFTER_DAYS, orderLabel, readCustomer, suggestChannel } from "@followy/core";
import type { Channel, Prisma } from "@followy/db";
import { customerScope, vendorContext } from "@/lib/session";

export type CustomerFilters = {
  q?: string;
  /** "Today's call list". */
  today?: boolean;
  /** Priority Level id. */
  priority?: string;
  /** awesome | average | alert | new */
  rate?: string;
  /** pending | m1 | m2 | m3 | once | risk | nofu */
  seg?: string;
  /** Exact number of total orders. */
  orders?: number;
  division?: string;
  page?: number;
};

export const PAGE_SIZE = 100;

type Candidate = Prisma.CustomerGetPayload<{
  include: { priorityLevel: true; orders: { select: { orderedAt: true } } };
}>;

/** Why a customer is on Today's call list (or null if they aren't). */
export function todayReason(c: Candidate, now: Date, endToday: Date): "due" | "decision" | "ai" | "assigned" | null {
  if (c.priorityLevel?.name === "Fake") return null;
  if (c.nextFollowUpAt && c.nextFollowUpAt <= endToday) return "due";
  const oldestPending = c.orders.length ? Math.min(...c.orders.map((o) => o.orderedAt.getTime())) : null;
  if (oldestPending && now.getTime() - oldestPending >= ORDER_DECISION_AFTER_DAYS * DAY) return "decision";
  if (c.assignedChannel) return "assigned";
  if (c.nextFollowUpAt) return null; // a follow-up is already planned for later
  const lastBuy = c.lastPurchaseAt?.getTime() ?? c.createdAt.getTime();
  const lastTouch = c.lastFollowUpAt?.getTime() ?? 0;
  if (now.getTime() - lastBuy >= 30 * DAY && now.getTime() - lastTouch >= 14 * DAY) return "ai";
  return null;
}

function channelFor(c: Candidate, now: Date, reason: string | null): Channel {
  if (c.assignedChannel) return c.assignedChannel;
  return suggestChannel({
    hasPhone: !!c.phoneHash,
    hasEmail: !!c.emailHash,
    dueTask: reason === "due",
    pendingOrders: c.pendingOrders,
    totalOrders: c.totalOrders,
    daysSinceLastPurchase: c.lastPurchaseAt ? Math.floor((now.getTime() - c.lastPurchaseAt.getTime()) / DAY) : null,
    priorityName: c.priorityLevel?.name,
  });
}

function matchesSegment(c: Candidate, seg: string, now: Date) {
  const lastD = c.lastPurchaseAt ? (now.getTime() - c.lastPurchaseAt.getTime()) / DAY : 9999;
  const closed = c.deliveredOrders + c.returnedOrders + c.cancelledOrders;
  switch (seg) {
    case "pending": return c.pendingOrders > 0;
    case "m1": return lastD <= 30;
    case "m2": return lastD > 30 && lastD <= 60;
    case "m3": return lastD > 60;
    case "once": return c.totalOrders === 1;
    case "risk": return c.returnedOrders >= 2 || (closed > 0 && c.returnedOrders / closed > 0.3);
    case "nofu": return !c.lastFollowUpAt || now.getTime() - c.lastFollowUpAt.getTime() >= 30 * DAY;
    case "slipping": return lastD >= 60 && lastD < 120;
    case "lost": return lastD >= 120 && lastD < 9999;
    case "regular": return c.totalOrders >= 2 && lastD < 60;
    default: return true;
  }
}

/** Every candidate for Today's list, scoped to what this user may see. */
async function loadCandidates(where: Prisma.CustomerWhereInput) {
  const { db } = await vendorContext();
  return db.customer.findMany({
    where,
    include: { priorityLevel: true, orders: { where: { status: "PENDING" }, select: { orderedAt: true } } },
  });
}

export async function listCustomers(filters: CustomerFilters) {
  const { db, key, user } = await vendorContext();
  const now = new Date();
  const endToday = endOfTodayDhaka(now);
  const scope = customerScope(user);
  const where: Prisma.CustomerWhereInput = { ...scope };
  if (filters.priority) where.priorityLevelId = filters.priority;
  if (filters.division) where.division = filters.division;
  const q = filters.q?.trim();
  if (q) where.id = { in: await searchCustomerIds(q) };

  const [candidates, totalAll, orderCounts] = await Promise.all([
    loadCandidates(where),
    db.customer.count({ where: scope }),
    db.customer.findMany({ where: scope, distinct: ["totalOrders"], orderBy: { totalOrders: "asc" }, select: { totalOrders: true } }),
  ]);

  // Today's list: for agents, only their customers, even with "All customers" access.
  const mineToday = (c: Candidate) => user.role === "VENDOR_ADMIN" || c.assignedToId === user.id;
  const withReason = candidates.map((c) => ({ c, reason: todayReason(c, now, endToday) }));
  let list = withReason.filter(({ c, reason }) => {
    if (filters.today && (!reason || !mineToday(c))) return false;
    if (filters.rate && deliveryRating(c.deliveredOrders, c.returnedOrders).toLowerCase() !== filters.rate) return false;
    if (filters.orders !== undefined && c.totalOrders !== filters.orders) return false;
    if (filters.seg && !matchesSegment(c, filters.seg, now)) return false;
    return true;
  });

  const ORDER = { due: 0, decision: 1, assigned: 2, ai: 3 } as const;
  list = filters.today
    ? list.sort((a, b) => ORDER[a.reason!] - ORDER[b.reason!] || (a.c.nextFollowUpAt?.getTime() ?? Infinity) - (b.c.nextFollowUpAt?.getTime() ?? Infinity))
    : list.sort((a, b) => b.c.number - a.c.number);

  const total = list.length;
  const page = Math.max(1, filters.page ?? 1);
  const pageRows = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const ids = pageRows.map((r) => r.c.id);
  const [orders, tasks, assignees] = await Promise.all([
    db.order.findMany({ where: { customerId: { in: ids }, status: { in: ["DELIVERED", "RETURNED"] } }, select: { customerId: true, status: true, courier: { select: { name: true } } } }),
    db.task.findMany({ where: { customerId: { in: ids }, status: "OPEN" }, orderBy: { dueAt: "asc" }, select: { customerId: true, noteEnc: true, reason: true, dueAt: true } }),
    db.user.findMany({ where: { role: "AGENT" }, select: { id: true, name: true } }),
  ]);
  const agentName = new Map(assignees.map((a) => [a.id, a.name]));

  // Today's list counts (for the button and the assign pool).
  const todayAll = withReason.filter(({ c, reason }) => reason && mineToday(c));
  const pool: Record<Channel, number> = { CALL: 0, SMS: 0, EMAIL: 0, WHATSAPP: 0 };
  for (const { c, reason } of todayAll) if (!c.assignedToId) pool[channelFor(c, now, reason)]++;

  return {
    total,
    totalAll,
    /** Every total-orders number this user's customers have, for the filter. */
    orderCounts: orderCounts.map((c) => c.totalOrders),
    page,
    todayCount: todayAll.length,
    pool,
    customers: pageRows.map(({ c, reason }) => {
      const view = readCustomer(key, c);
      const nextTask = tasks.find((t) => t.customerId === c.id);
      const oldestPending = c.orders.length ? Math.min(...c.orders.map((o) => o.orderedAt.getTime())) : null;
      return {
        id: c.id,
        label: customerLabel(c.number),
        name: view.name,
        contact: view.phone ?? view.email ?? "",
        division: c.division,
        district: c.district,
        level: c.priorityLevel ? { id: c.priorityLevel.id, name: c.priorityLevel.name, color: c.priorityLevel.color } : null,
        rating: deliveryRating(c.deliveredOrders, c.returnedOrders),
        delivered: c.deliveredOrders,
        returned: c.returnedOrders,
        cancelled: c.cancelledOrders,
        pending: c.pendingOrders,
        total: c.totalOrders,
        orderedAmount: c.orderedAmount,
        deliveredAmount: c.deliveredAmount,
        since: c.firstPurchaseAt ?? c.createdAt,
        /** When the customer was first saved in Followy, by hand, file or sync. */
        onboardedAt: c.createdAt,
        lastPurchaseAt: c.lastPurchaseAt,
        lastFollowUpAt: c.lastFollowUpAt,
        lastMood: c.lastMood,
        nextFollowUpAt: c.nextFollowUpAt,
        nextNote: nextTask ? key.decrypt(nextTask.noteEnc) : null,
        oldestPendingDays: oldestPending ? Math.floor((now.getTime() - oldestPending) / DAY) : null,
        todayReason: reason,
        channel: channelFor(c, now, reason),
        assignedTo: c.assignedToId ? (agentName.get(c.assignedToId) ?? null) : null,
        couriers: courierRecord(orders.filter((o) => o.customerId === c.id)),
      };
    }),
  };
}

export type CustomerRow = Awaited<ReturnType<typeof listCustomers>>["customers"][number];

/** Customers in today's unassigned pool for one channel, in list order. */
export async function todayPool(channel: Channel): Promise<string[]> {
  const { user } = await vendorContext();
  const now = new Date();
  const endToday = endOfTodayDhaka(now);
  const candidates = await loadCandidates({ ...customerScope(user), assignedToId: null });
  const ORDER = { due: 0, decision: 1, assigned: 2, ai: 3 } as const;
  return candidates
    .map((c) => ({ c, reason: todayReason(c, now, endToday) }))
    .filter(({ c, reason }) => reason && channelFor(c, now, reason) === channel)
    .sort((a, b) => ORDER[a.reason!] - ORDER[b.reason!] || (a.c.nextFollowUpAt?.getTime() ?? Infinity) - (b.c.nextFollowUpAt?.getTime() ?? Infinity))
    .map(({ c }) => c.id);
}

/** "Pathao 7/10": delivered out of sent (delivered + returned) per courier. */
export function courierRecord(orders: Array<{ status: string; courier: { name: string } | null }>) {
  const byCourier = new Map<string, { delivered: number; sent: number }>();
  for (const o of orders) {
    if (o.status !== "DELIVERED" && o.status !== "RETURNED") continue;
    const name = o.courier?.name ?? "Other";
    const r = byCourier.get(name) ?? { delivered: 0, sent: 0 };
    r.sent++;
    if (o.status === "DELIVERED") r.delivered++;
    byCourier.set(name, r);
  }
  return [...byCourier].map(([name, r]) => ({ name, delivered: r.delivered, sent: r.sent }));
}

/**
 * Search by customer number (C-1042), exact phone/email, or part of the name
 * or phone. Contact details are encrypted, so this decrypts this vendor's
 * names and phones in memory. Fine for tens of thousands of customers.
 */
export async function searchCustomerIds(q: string): Promise<string[]> {
  const { db, key, user } = await vendorContext();
  const scope = customerScope(user);

  if (/^(c-?)?\d{1,7}$/i.test(q)) {
    const number = Number(q.replace(/^c-?/i, ""));
    const c = await db.customer.findFirst({ where: { ...scope, number }, select: { id: true } });
    if (c) return [c.id];
  }

  const needle = q.toLowerCase().replace(/[\s-]/g, "");
  const all = await db.customer.findMany({ where: scope, select: { id: true, nameEnc: true, phoneEnc: true, emailEnc: true } });
  return all
    .filter((c) => {
      const name = key.decrypt(c.nameEnc).toLowerCase().replace(/[\s-]/g, "");
      const phone = key.decrypt(c.phoneEnc) ?? "";
      const email = key.decrypt(c.emailEnc)?.toLowerCase() ?? "";
      return name.includes(needle) || (needle.length >= 4 && phone.includes(needle.replace(/^\+?88/, ""))) || (needle.length >= 3 && email.includes(needle));
    })
    .map((c) => c.id);
}

export async function getCustomerProfile(id: string) {
  const { db, key, user } = await vendorContext();
  const c = await db.customer.findFirst({
    where: { id, ...customerScope(user) },
    include: {
      priorityLevel: true,
      assignedTo: { select: { id: true, name: true } },
      orders: { include: { courier: true, logisticsBy: { select: { name: true } }, createdBy: { select: { name: true } } }, orderBy: { orderedAt: "desc" } },
      followUps: { include: { agent: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 },
      tasks: { where: { status: "OPEN" }, include: { assignedTo: { select: { name: true } } }, orderBy: { dueAt: "asc" } },
      specialDates: true,
    },
  });
  if (!c) return null;
  const view = readCustomer(key, c);
  const purchaseDates = c.orders.map((o) => o.orderedAt.getTime()).sort((a, b) => a - b);
  const avgGap = purchaseDates.length > 1 ? Math.round((purchaseDates.at(-1)! - purchaseDates[0]!) / (purchaseDates.length - 1) / DAY) : null;
  return {
    ...view,
    priorityLevel: c.priorityLevel,
    assignedTo: c.assignedTo,
    avgGapDays: avgGap,
    rating: deliveryRating(c.deliveredOrders, c.returnedOrders),
    couriers: courierRecord(c.orders),
    orders: c.orders.map((o) => ({
      id: o.id,
      label: orderLabel(o.number),
      amount: o.amount,
      status: o.status,
      orderedAt: o.orderedAt,
      products: key.decrypt(o.productsEnc),
      courierId: o.courierId,
      courier: o.courier?.name ?? null,
      consignmentId: o.consignmentId,
      sentAt: o.sentAt,
      deliveryDate: o.deliveryDate,
      decidedAt: o.decidedAt,
      paidReturn: o.paidReturn,
      fromCourier: !!o.importKey,
      enteredBy: o.logisticsBy?.name ?? null,
    })),
    tasks: c.tasks.map((t) => ({ id: t.id, reason: t.reason, dueAt: t.dueAt, note: key.decrypt(t.noteEnc), assignedTo: t.assignedTo?.name ?? null })),
    specialDates: c.specialDates,
    // The first history is saved a moment after the level it led to, but comes first.
    followUps: c.followUps.sort((a, b) => timelineTime(b) - timelineTime(a)).map((f) => ({
      id: f.id,
      createdAt: f.createdAt,
      agent: f.outcome === "HISTORY" ? "Followy AI" : f.outcome === "LEVEL" ? "Followy system" : (f.agent?.name ?? "Removed user"),
      channel: f.channel,
      outcome: f.outcome,
      mood: f.mood,
      note: f.outcome === "LEVEL" ? levelChangeText({ from: f.levelFrom ?? "Regular", to: f.levelTo ?? "Regular", orders: f.levelOrders ?? 0 }) : key.decrypt(f.noteEnc),
      summary: key.decrypt(f.summaryEnc),
      suggestion: key.decrypt(f.suggestionEnc),
    })),
  };
}

export type CustomerProfile = NonNullable<Awaited<ReturnType<typeof getCustomerProfile>>>;

const timelineTime = (f: { createdAt: Date; outcome: string }) => f.createdAt.getTime() - (f.outcome === "HISTORY" ? 10 * 60_000 : 0);
