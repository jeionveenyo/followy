/**
 * Orders and the customer's cached totals.
 * A new order starts PENDING; an agent later marks it delivered, returned or
 * cancelled. Pass `schedule: false` when the caller decides the next
 * follow-up itself (the Update popup does).
 */
import type { OrderStatus, VendorDb, VendorKey } from "@followy/db";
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

/** Recount a customer's orders and amounts from scratch. */
export async function recalcCustomer(db: VendorDb, customerId: string) {
  const orders = await db.order.findMany({
    where: { customerId },
    select: { status: true, amount: true, orderedAt: true },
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
      deliveredAmount: orders.filter((o) => o.status === "DELIVERED").reduce((sum, o) => sum + o.amount, 0),
      firstPurchaseAt: dates.length ? new Date(Math.min(...dates)) : null,
      lastPurchaseAt: dates.length ? new Date(Math.max(...dates)) : null,
    },
  });
}
