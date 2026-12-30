/**
 * Logging a call / SMS / email with a customer, and the "Update" popup that
 * does everything in one save: Priority Level, order decisions, new orders,
 * the outcome with a note or voice summary, and the next follow-up.
 */
import type { Channel, Mood, OrderStatus, Outcome, VendorDb, VendorKey } from "@followy/db";
import { summarizeConversation, type CustomerSnapshot } from "./ai.ts";
import { addOrder, decideOrder } from "./orders.ts";
import { DAY, nextFollowUpAfterUpdate } from "./rules.ts";
import { addTask, completeDueTasks, endOfTodayDhaka, refreshNextFollowUp } from "./tasks.ts";

/** Outcomes that mean we actually spoke to the customer. */
const TALKED: Outcome[] = ["TALKED", "ORDERED", "CALL_BACK_LATER", "NOT_INTERESTED", "COMPLAINT"];

export async function customerSnapshot(db: VendorDb, customerId: string): Promise<CustomerSnapshot> {
  const c = await db.customer.findUniqueOrThrow({
    where: { id: customerId },
    include: { specialDates: true },
  });
  const now = new Date();
  const soon = c.specialDates.find((d) => {
    const next = new Date(Date.UTC(now.getUTCFullYear(), d.month - 1, d.day));
    if (next < now) next.setUTCFullYear(next.getUTCFullYear() + 1);
    return next.getTime() - now.getTime() <= 14 * DAY;
  });
  return {
    pendingOrders: c.pendingOrders,
    totalOrders: c.totalOrders,
    daysSinceLastPurchase: c.lastPurchaseAt ? Math.floor((now.getTime() - c.lastPurchaseAt.getTime()) / DAY) : null,
    returned: c.returnedOrders,
    delivered: c.deliveredOrders,
    upcomingSpecialDate: soon ? soon.label : null,
  };
}

export type FollowUpInput = {
  customerId: string;
  agentId: string;
  channel: Channel;
  outcome: Outcome;
  mood?: Mood | null;
  note?: string | null;
  /** Words from the voice recording (browser speech recognition). */
  transcript?: string | null;
  /**
   * We wrote to the customer. The note is then our own words, so it says
   * nothing about their mood or what to say on the next call.
   */
  outgoing?: boolean;
};

/** Save one timeline entry with an automatic summary, mood and next-call tip. */
export async function logFollowUp(db: VendorDb, key: VendorKey, vendorId: string, input: FollowUpInput) {
  const snapshot = await customerSnapshot(db, input.customerId);
  const spoken = input.transcript?.trim() || null;
  const ai = summarizeConversation([spoken, input.note].filter(Boolean).join(". "), snapshot);
  const mood = input.outgoing ? null : input.mood ?? (TALKED.includes(input.outcome) || spoken || input.note ? ai.mood : null);

  const followUp = await db.followUp.create({
    data: {
      vendorId,
      customerId: input.customerId,
      agentId: input.agentId,
      channel: input.channel,
      outcome: input.outcome,
      mood,
      noteEnc: key.encrypt(input.note),
      transcriptEnc: key.encrypt(spoken),
      summaryEnc: key.encrypt(spoken ? `${ai.summary}${ai.language ? ` (spoken in ${ai.language})` : ""}` : null),
      suggestionEnc: key.encrypt(input.outgoing ? null : ai.suggestion),
    },
  });

  await db.customer.update({
    where: { id: input.customerId },
    data: { lastFollowUpAt: followUp.createdAt, ...(mood ? { lastMood: mood } : {}) },
  });
  return followUp;
}

export type UpdateInput = {
  customerId: string;
  agentId: string;
  priorityLevelId?: string | null;
  decisions: Array<{ orderId: string; status: OrderStatus; courierId?: string | null }>;
  newOrders: Array<{ amount: number; courierId?: string | null; products?: string | null }>;
  channel: Channel;
  outcome: Outcome;
  note?: string | null;
  transcript?: string | null;
  /** Picked by the agent. Empty = Followy picks from the rules. */
  nextFollowUpAt?: Date | null;
};

export async function saveCustomerUpdate(db: VendorDb, key: VendorKey, vendorId: string, input: UpdateInput) {
  const customer = await db.customer.findUniqueOrThrow({ where: { id: input.customerId } });

  if (input.priorityLevelId !== undefined && input.priorityLevelId !== customer.priorityLevelId) {
    await db.customer.update({ where: { id: customer.id }, data: { priorityLevelId: input.priorityLevelId } });
  }

  // Decide pending orders (only orders of this customer, only from PENDING).
  const decided: Array<Exclude<OrderStatus, "PENDING">> = [];
  if (input.decisions.length) {
    const pending = await db.order.findMany({ where: { customerId: customer.id, status: "PENDING" } });
    for (const d of input.decisions) {
      const order = pending.find((o) => o.id === d.orderId);
      if (!order) continue;
      if (d.status === "PENDING") {
        if (d.courierId !== undefined && d.courierId !== order.courierId) {
          await db.order.update({ where: { id: order.id }, data: { courierId: d.courierId } });
        }
        continue;
      }
      await decideOrder(db, vendorId, order.id, d.status, d.courierId !== undefined ? { courierId: d.courierId } : {}, { schedule: false });
      decided.push(d.status);
    }
  }

  for (const o of input.newOrders) {
    await addOrder(db, key, vendorId, { customerId: customer.id, amount: o.amount, courierId: o.courierId ?? null, products: o.products, createdById: input.agentId }, { schedule: false });
  }

  const followUp = await logFollowUp(db, key, vendorId, {
    customerId: customer.id,
    agentId: input.agentId,
    channel: input.channel,
    outcome: input.outcome,
    note: input.note,
    transcript: input.transcript,
  });

  // Whatever was due today is handled now; then set exactly one next step.
  await completeDueTasks(db, customer.id, endOfTodayDhaka());
  let next: { dueAt: Date; label: string } | null = null;
  if (input.nextFollowUpAt) {
    next = { dueAt: input.nextFollowUpAt, label: "Set by agent" };
    await addTask(db, vendorId, customer.id, { reason: "MANUAL", dueAt: input.nextFollowUpAt, note: input.note ? input.note.slice(0, 120) : null, key });
  } else {
    const rule = nextFollowUpAfterUpdate({ decided, addedOrders: input.newOrders.length, outcome: input.outcome });
    if (rule) {
      next = { dueAt: new Date(Date.now() + rule.after), label: rule.label };
      await addTask(db, vendorId, customer.id, { reason: rule.reason, dueAt: next.dueAt, note: rule.label, key });
    }
  }
  await refreshNextFollowUp(db, customer.id);
  // Done for today: the customer leaves the call list until the next follow-up.
  await db.customer.update({ where: { id: customer.id }, data: { assignedChannel: null } });
  return { followUp, next };
}
