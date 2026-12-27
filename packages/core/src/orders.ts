/**
 * Orders and the customer's cached totals, with the Priority Level that follows from them.
 * A new order starts PENDING; an agent later marks it delivered, returned or
 * cancelled. Pass `schedule: false` when the caller decides the next
 * follow-up itself (the Update popup does).
 */
import { Prisma, vendorExecute, type OrderStatus, type VendorDb, type VendorKey } from "@followy/db";
import { AUTO_FOLLOW_UP, AUTO_LEVELS, followUpForDecision, LEVEL_FROM_ORDERS, levelAfterRecount } from "./rules.ts";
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
      ), lv AS MATERIALIZED (
        SELECT array[max(id) FILTER (WHERE name = 'Regular'), max(id) FILTER (WHERE name = 'Special'), max(id) FILTER (WHERE name = 'Priority')] AS ids
        FROM "PriorityLevel" WHERE "vendorId" = ${vendorId}
      ), c AS MATERIALIZED (
        SELECT id, "priorityLevelId", "deliveredOrders" FROM "Customer" WHERE id = ANY(${ids})
      ), n AS MATERIALIZED (
        -- levelAfterRecount in rules.ts: the level now (null = set by people), earned before, earned now.
        SELECT c.id, t.delivered, lv.ids, CASE WHEN c."priorityLevelId" IS NULL THEN 1 ELSE array_position(lv.ids, c."priorityLevelId") END AS rank,
          ${levelRank(Prisma.sql`c."deliveredOrders"`)} AS before, ${levelRank(Prisma.sql`t.delivered`)} AS goal
        FROM c JOIN t ON t."customerId" = c.id CROSS JOIN lv
      ), moved AS MATERIALIZED (
        SELECT * FROM n WHERE (goal > rank OR (goal < rank AND rank = before)) AND ids[goal] IS NOT NULL
      ), entries AS (
        INSERT INTO "FollowUp" (id, "vendorId", "customerId", outcome, "levelFrom", "levelTo", "levelOrders", "createdAt")
        SELECT gen_random_uuid()::text, ${vendorId}, id, 'LEVEL', (${AUTO_LEVELS}::text[])[rank], (${AUTO_LEVELS}::text[])[goal], delivered, (now() AT TIME ZONE 'utc') FROM moved
      )
      UPDATE "Customer" c SET
        "totalOrders" = t.total, "pendingOrders" = t.pending, "deliveredOrders" = t.delivered,
        "returnedOrders" = t.returned, "cancelledOrders" = t.cancelled, "paidReturnOrders" = t.paid,
        "orderedAmount" = t.ordered, "deliveredAmount" = t.received,
        "firstPurchaseAt" = t.first, "lastPurchaseAt" = t.last, "updatedAt" = (now() AT TIME ZONE 'utc'),
        "priorityLevelId" = coalesce(moved.ids[moved.goal], c."priorityLevelId")
      FROM t LEFT JOIN moved ON moved.id = t."customerId" WHERE c.id = t."customerId" AND c.id = ANY(${ids})`);
  }
}

/** 1 = Regular, 2 = Special, 3 = Priority. */
const levelRank = (delivered: Prisma.Sql) => Prisma.sql`CASE WHEN ${delivered} >= ${LEVEL_FROM_ORDERS.priority}::int THEN 3 WHEN ${delivered} >= ${LEVEL_FROM_ORDERS.special}::int THEN 2 ELSE 1 END`;

/** Recount a customer's orders and amounts from scratch. */
export async function recalcCustomer(db: VendorDb, customerId: string) {
  const orders = await db.order.findMany({
    where: { customerId },
    select: { status: true, amount: true, collectedAmount: true, paidReturn: true, orderedAt: true },
  });
  const count = (s: OrderStatus) => orders.filter((o) => o.status === s).length;
  const dates = orders.map((o) => o.orderedAt.getTime());
  const before = await db.customer.findUniqueOrThrow({ where: { id: customerId }, select: { vendorId: true, deliveredOrders: true, priorityLevel: { select: { name: true } } } });
  const goal = levelAfterRecount(before.priorityLevel?.name ?? null, before.deliveredOrders, count("DELIVERED"));
  const level = goal && (await db.priorityLevel.findFirst({ where: { name: goal }, select: { id: true } }));
  if (goal && level) {
    await db.followUp.create({ data: { vendorId: before.vendorId, customerId, outcome: "LEVEL", levelFrom: before.priorityLevel?.name ?? "Regular", levelTo: goal, levelOrders: count("DELIVERED") } });
  }

  await db.customer.update({
    where: { id: customerId },
    data: {
      ...(level ? { priorityLevelId: level.id } : {}),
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
