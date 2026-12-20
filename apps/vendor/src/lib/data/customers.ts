/**
 * Read queries for the Customers pages. Writes live in each page's actions.ts
 * and the business rules in @followy/core.
 */
import { readCustomer, type CustomerView } from "@followy/core";
import type { Prisma } from "@followy/db";
import { vendorContext } from "@/lib/session";

export type CustomerFilters = {
  q?: string;
  /** "Today's call list": follow-up due by the end of today. */
  today?: boolean;
  priority?: string;
  /** Last purchase more than N days ago. */
  inactiveDays?: number;
  page?: number;
};

export const PAGE_SIZE = 50;

function endOfTodayDhaka(): Date {
  const now = new Date();
  const dhaka = new Date(now.getTime() + 6 * 3_600_000);
  dhaka.setUTCHours(23, 59, 59, 999);
  return new Date(dhaka.getTime() - 6 * 3_600_000);
}

export async function listCustomers(filters: CustomerFilters) {
  const { db, key, user } = await vendorContext();
  const where: Prisma.CustomerWhereInput = {};

  if (filters.today) {
    where.nextFollowUpAt = { lte: endOfTodayDhaka() };
    // Agents see the customers assigned to them; admins see everyone due.
    if (user.role === "AGENT") where.tasks = { some: { status: "OPEN", assignedToId: user.id } };
  }
  if (filters.priority) where.priorityLevelId = filters.priority;
  if (filters.inactiveDays) {
    where.lastPurchaseAt = { lt: new Date(Date.now() - filters.inactiveDays * 86_400_000) };
  }

  const q = filters.q?.trim();
  if (q) {
    const ids = await searchCustomerIds(q);
    where.id = { in: ids };
  }

  const page = Math.max(1, filters.page ?? 1);
  const [rows, total, levels] = await Promise.all([
    db.customer.findMany({
      where,
      include: { priorityLevel: true, orders: { select: { status: true, courier: { select: { name: true } } } } },
      orderBy: filters.today ? { nextFollowUpAt: "asc" } : { number: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.customer.count({ where }),
    db.priorityLevel.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  return {
    total,
    page,
    levels,
    customers: rows.map((c) => ({
      ...readCustomer(key, c),
      priorityLevel: c.priorityLevel,
      courierRecord: courierRecord(c.orders),
    })),
  };
}

/** "Pathao 7/10" per courier: delivered out of decided orders. */
function courierRecord(orders: Array<{ status: string; courier: { name: string } | null }>) {
  const byCourier = new Map<string, { delivered: number; decided: number }>();
  for (const o of orders) {
    if (!o.courier || o.status === "PENDING" || o.status === "CANCELLED") continue;
    const r = byCourier.get(o.courier.name) ?? { delivered: 0, decided: 0 };
    r.decided++;
    if (o.status === "DELIVERED") r.delivered++;
    byCourier.set(o.courier.name, r);
  }
  return [...byCourier].map(([name, r]) => `${name} ${r.delivered}/${r.decided}`);
}

/**
 * Search by customer number (C-1042), exact phone/email, or part of the name.
 * Names are encrypted, so name search decrypts this vendor's names in memory.
 * Fine for tens of thousands of customers; revisit with a search index later.
 */
async function searchCustomerIds(q: string): Promise<string[]> {
  const { db, key } = await vendorContext();

  const number = Number(q.replace(/^c-?/i, ""));
  if (Number.isInteger(number) && number > 0 && /^(c-?)?\d{1,7}$/i.test(q)) {
    const c = await db.customer.findFirst({ where: { number }, select: { id: true } });
    if (c) return [c.id];
  }

  const phoneHash = key.hash("phone", q.replace(/[\s-]/g, "").replace(/^\+?88/, ""));
  const emailHash = key.hash("email", q.toLowerCase());
  const exact = await db.customer.findFirst({
    where: { OR: [{ phoneHash: phoneHash ?? undefined }, { emailHash: emailHash ?? undefined }] },
    select: { id: true },
  });
  if (exact) return [exact.id];

  const needle = q.toLowerCase();
  const all = await db.customer.findMany({ select: { id: true, nameEnc: true } });
  return all.filter((c) => key.decrypt(c.nameEnc).toLowerCase().includes(needle)).map((c) => c.id);
}

export async function getCustomerProfile(id: string) {
  const { db, key } = await vendorContext();
  const c = await db.customer.findUnique({
    where: { id },
    include: {
      priorityLevel: true,
      orders: { include: { courier: true }, orderBy: { orderedAt: "desc" } },
      followUps: { include: { agent: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 50 },
      tasks: { where: { status: "OPEN" }, include: { assignedTo: { select: { name: true } } }, orderBy: { dueAt: "asc" } },
      specialDates: true,
    },
  });
  if (!c) return null;
  return {
    ...readCustomer(key, c),
    priorityLevel: c.priorityLevel,
    orders: c.orders,
    tasks: c.tasks,
    specialDates: c.specialDates,
    followUps: c.followUps.map((f) => ({
      ...f,
      note: key.decrypt(f.noteEnc),
      summary: key.decrypt(f.summaryEnc),
      suggestion: key.decrypt(f.suggestionEnc),
    })),
  };
}

export type { CustomerView };
