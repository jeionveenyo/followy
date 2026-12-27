/**
 * Orders and the customer's cached totals.
 * A new order starts PENDING; an agent later marks it delivered, returned or
 * cancelled. Pass `schedule: false` when the caller decides the next
 * follow-up itself (the Update popup does).
 */
import { Prisma, vendorExecute, type OrderStatus, type VendorDb, type VendorKey } from "@followy/db";
import { AUTO_FOLLOW_UP, followUpForDecision } from "./rules.ts";
import { scheduleTask } from "./tasks.ts";

export type NewOrderInput = {
  customerId: string;
  amount: number;
  products?: string | null;
  reference?: string | null;
  orderedAt?: Date;
  courierId?: string | null;
  consignmentId?: string | null;
  createdById?: string | null;
};

export class OrderInputError extends Error {}

async function nextOrderNumber(db: VendorDb): Promise<number> {
  const last = await db.order.findFirst({ orderBy: { number: "desc" }, select: { number: true } });
  return (last?.number ?? 5000) + 1;
}

export async function addOrder(
  db: VendorDb,
  key: VendorKey,
  vendorId: string,
  input: NewOrderInput,
  options: { schedule?: boolean } = {},
) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new OrderInputError("Order amount must be a whole number of Taka above 0.");
  const { products, ...rest } = input;
  let order;
  for (let attempt = 0; ; attempt++) {
    try {
      order = await db.order.create({
        data: { vendorId, status: "PENDING", number: await nextOrderNumber(db), productsEnc: key.encrypt(products), ...rest },
      });
      break;
    } catch (error) {
      // Two agents adding an order at the same moment: take the next number.
      if (attempt < 3 && (error as { code?: string }).code === "P2002") continue;
      throw error;
    }
  }
  if (options.schedule !== false) await scheduleTask(db, vendorId, input.customerId, AUTO_FOLLOW_UP.newOrder);
  await recalcCustomer(db, input.customerId);
  return order;
}

export async function decideOrder(
  db: VendorDb,
  vendorId: string,
  orderId: string,
  status: OrderStatus,
  delivery: { courierId?: string | null; consignmentId?: string | null; deliveryDate?: Date | null } = {},
  options: { schedule?: boolean } = {},
) {
  const order = await db.order.update({
    where: { id: orderId },
    data: {
      status,
      decidedAt: status === "PENDING" ? null : new Date(),
      ...(status === "DELIVERED" && !delivery.deliveryDate ? { deliveryDate: new Date() } : {}),
      ...delivery,
    },
  });
  const next = status === "PENDING" ? null : followUpForDecision(status);
  if (next && options.schedule !== false) await scheduleTask(db, vendorId, order.customerId, next);
  await recalcCustomer(db, order.customerId);
  return order;
}

/** Logistics record on an order: courier, consignment, sent and delivered dates. */
export async function saveLogistics(
  db: VendorDb,
  orderId: string,
  input: { courierId: string | null; consignmentId: string | null; sentAt: Date | null; deliveryDate: Date | null; userId: string },
) {
  const order = await db.order.update({
    where: { id: orderId },
    data: {
      courierId: input.courierId,
      consignmentId: input.consignmentId,
      sentAt: input.sentAt,
      deliveryDate: input.deliveryDate,
      logisticsById: input.userId,
    },
  });
  await recalcCustomer(db, order.customerId);
  return order;
}

/**
 * `recalcCustomer` for many customers at once (courier files and syncs). Keep the two the same.
 * MATERIALIZED and small batches: right after a big import Postgres has no fresh
 * statistics and would otherwise recount everything once per customer.
 */
export async function recalcCustomers(vendorId: string, customerIds: string[]) {
  for (let i = 0; i < customerIds.length; i += 1000) {
    const ids = customerIds.slice(i, i + 1000);
    await vendorExecute(vendorId, Prisma.sql`
      WITH t AS MATERIALIZED (
        SELECT "customerId", count(*)::int AS total,
          count(*) FILTER (WHERE status = 'PENDING')::int AS pending,
          count(*) FILTER (WHERE status = 'DELIVERED')::int AS delivered,
          count(*) FILTER (WHERE status = 'RETURNED')::int AS returned,
          count(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled,
          count(*) FILTER (WHERE status = 'RETURNED' AND "paidReturn")::int AS paid,
          coalesce(sum(amount), 0)::int AS ordered,
          coalesce(sum(coalesce("collectedAmount", amount)) FILTER (WHERE status = 'DELIVERED'), 0)::int AS received,
          min("orderedAt") AS first, max("orderedAt") AS last
        FROM "Order" WHERE "vendorId" = ${vendorId} AND "customerId" = ANY(${ids}) GROUP BY "customerId"
      )
      UPDATE "Customer" c SET
        "totalOrders" = t.total, "pendingOrders" = t.pending, "deliveredOrders" = t.delivered,
        "returnedOrders" = t.returned, "cancelledOrders" = t.cancelled, "paidReturnOrders" = t.paid,
        "orderedAmount" = t.ordered, "deliveredAmount" = t.received,
        "firstPurchaseAt" = t.first, "lastPurchaseAt" = t.last, "updatedAt" = (now() AT TIME ZONE 'utc')
      FROM t WHERE c.id = t."customerId"`);
  }
}

/** Recount a customer's orders and amounts from scratch. */
export async function recalcCustomer(db: VendorDb, customerId: string) {
  const orders = await db.order.findMany({
    where: { customerId },
    select: { status: true, amount: true, collectedAmount: true, paidReturn: true, orderedAt: true },
  });
  const count = (s: OrderStatus) => orders.filter((o) => o.status === s).length;
  const dates = orders.map((o) => o.orderedAt.getTime());

  await db.customer.update({
    where: { id: customerId },
    data: {
      totalOrders: orders.length,
      pendingOrders: count("PENDING"),
      deliveredOrders: count("DELIVERED"),
      returnedOrders: count("RETURNED"),
      cancelledOrders: count("CANCELLED"),
      orderedAmount: orders.reduce((sum, o) => sum + o.amount, 0),
      // What the courier collected counts, when it is known (part deliveries).
      deliveredAmount: orders.filter((o) => o.status === "DELIVERED").reduce((sum, o) => sum + (o.collectedAmount ?? o.amount), 0),
      paidReturnOrders: orders.filter((o) => o.status === "RETURNED" && o.paidReturn).length,
      firstPurchaseAt: dates.length ? new Date(Math.min(...dates)) : null,
      lastPurchaseAt: dates.length ? new Date(Math.max(...dates)) : null,
    },
  });
}
