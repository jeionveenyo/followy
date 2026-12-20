/**
 * Orders and the customer's cached totals.
 * A new order starts PENDING; an agent later marks it delivered, returned or
 * cancelled. Each step schedules the next automatic follow-up.
 */
import type { OrderStatus, VendorDb } from "@followy/db";
import { AUTO_FOLLOW_UP, followUpForDecision } from "./rules.ts";
import { scheduleTask } from "./tasks.ts";

export type NewOrderInput = {
  customerId: string;
  amount: number;
  reference?: string | null;
  orderedAt?: Date;
  courierId?: string | null;
  consignmentId?: string | null;
  createdById?: string | null;
};

export async function addOrder(db: VendorDb, vendorId: string, input: NewOrderInput) {
  if (!Number.isInteger(input.amount) || input.amount < 0) throw new Error("Amount must be a whole number of Taka.");
  const order = await db.order.create({
    data: { vendorId, status: "PENDING", ...input },
  });
  await scheduleTask(db, vendorId, input.customerId, AUTO_FOLLOW_UP.newOrder);
  await recalcCustomer(db, input.customerId);
  return order;
}

export async function decideOrder(
  db: VendorDb,
  vendorId: string,
  orderId: string,
  status: Exclude<OrderStatus, "PENDING">,
  delivery?: { courierId?: string | null; consignmentId?: string | null; deliveryDate?: Date | null },
) {
  const order = await db.order.update({
    where: { id: orderId },
    data: { status, decidedAt: new Date(), ...delivery },
  });
  const next = followUpForDecision(status);
  if (next) await scheduleTask(db, vendorId, order.customerId, next);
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
