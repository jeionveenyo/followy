/**
 * Business rules in one place, so they are easy to find and change.
 * Pure functions only: no database access here.
 */
import type { Channel, OrderStatus, Outcome, TaskReason } from "@followy/db";

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;

/** When to follow up automatically after something happens. */
export const AUTO_FOLLOW_UP = {
  /** New order: check it was delivered. */
  newOrder: { reason: "DELIVERY_CHECK", after: 3 * DAY },
  /** Order delivered: ask for feedback. */
  delivered: { reason: "FEEDBACK", after: 7 * DAY },
  /** Order returned or cancelled: ask why. */
  returnedOrCancelled: { reason: "ASK_WHY", after: 1 * DAY },
  /** Call not answered: try again. */
  noAnswer: { reason: "RETRY", after: 3 * HOUR },
} as const satisfies Record<string, { reason: TaskReason; after: number }>;

export function followUpForDecision(status: OrderStatus) {
  if (status === "DELIVERED") return AUTO_FOLLOW_UP.delivered;
  if (status === "RETURNED" || status === "CANCELLED") return AUTO_FOLLOW_UP.returnedOrCancelled;
  return null;
}

export function followUpForOutcome(outcome: Outcome) {
  return outcome === "NO_ANSWER" || outcome === "BUSY" ? AUTO_FOLLOW_UP.noAnswer : null;
}

export type NextFollowUp = { reason: TaskReason; after: number; label: string };

/**
 * After an Update (popup), which single follow-up comes next.
 * Order matters: a returned order beats a new order, and so on.
 */
export function nextFollowUpAfterUpdate(input: {
  decided: Array<Exclude<OrderStatus, "PENDING">>;
  addedOrders: number;
  outcome: Outcome;
}): NextFollowUp | null {
  const { decided, addedOrders, outcome } = input;
  if (decided.includes("RETURNED")) return { reason: "ASK_WHY", after: DAY, label: "Ask why the order was returned" };
  if (decided.includes("CANCELLED")) return { reason: "ASK_WHY", after: DAY, label: "Ask why the order was cancelled" };
  if (addedOrders > 0 || outcome === "ORDERED") return { reason: "DELIVERY_CHECK", after: 3 * DAY, label: "Delivery check for the new order" };
  if (decided.includes("DELIVERED")) return { reason: "FEEDBACK", after: 7 * DAY, label: "Feedback call and next offer" };
  if (outcome === "NO_ANSWER" || outcome === "BUSY") return { reason: "RETRY", after: 3 * HOUR, label: "Try again: no answer" };
  if (outcome === "CALL_BACK_LATER") return { reason: "MANUAL", after: DAY, label: "Customer asked to call later" };
  if (outcome === "COMPLAINT") return { reason: "MANUAL", after: DAY, label: "Follow up on the complaint" };
  return null;
}

/** Ordering for Today's call list. */
export const ORDER_DECISION_AFTER_DAYS = 2;

/**
 * How to contact a customer who is in Today's call list without a set time
 * (AI pick): call when something needs a decision, otherwise a cheaper SMS or
 * email for win-backs.
 */
export function suggestChannel(c: {
  hasPhone: boolean;
  hasEmail: boolean;
  dueTask: boolean;
  pendingOrders: number;
  totalOrders: number;
  daysSinceLastPurchase: number | null;
  priorityName?: string | null;
}): Channel {
  if (!c.hasPhone) return "EMAIL";
  if (c.dueTask || c.pendingOrders > 0) return "CALL";
  if (c.priorityName === "Priority" || c.priorityName === "Special") return "CALL";
  if (c.totalOrders <= 1) return c.hasEmail ? "EMAIL" : "SMS";
  if ((c.daysSinceLastPurchase ?? 0) >= 90) return "SMS";
  return "CALL";
}

/** Delivered orders a customer needs for each of these Priority Levels. Fewer is Regular. */
export const LEVEL_FROM_ORDERS = { special: 3, priority: 5 } as const;

/** The levels that follow the number of delivered orders, lowest first. Alert, Fake and a brand's own levels are only set by people. */
export const AUTO_LEVELS = ["Regular", "Special", "Priority"] as const;
export type AutoLevel = (typeof AUTO_LEVELS)[number];

export function earnedLevel(delivered: number): AutoLevel {
  return delivered >= LEVEL_FROM_ORDERS.priority ? "Priority" : delivered >= LEVEL_FROM_ORDERS.special ? "Special" : "Regular";
}

/**
 * The level after a recount, or null to leave it as it is. A customer moves up
 * once they have earned it. They only move down from a level they had earned
 * and no longer do (an order changed to returned), so a level that somebody
 * gave them by hand stays. `recalcCustomers` in orders.ts does the same in SQL.
 */
export function levelAfterRecount(current: string | null, deliveredBefore: number, deliveredNow: number): AutoLevel | null {
  const rank = AUTO_LEVELS.indexOf((current ?? "Regular") as AutoLevel);
  const earned = earnedLevel(deliveredNow);
  const goal = AUTO_LEVELS.indexOf(earned);
  if (rank < 0 || goal === rank) return null;
  return goal > rank || current === earnedLevel(deliveredBefore) ? earned : null;
}

/** The timeline entry for a level that changed by itself. */
export function levelChangeText(c: { from: string; to: string; orders: number }): string {
  const needed = c.to === "Priority" ? LEVEL_FROM_ORDERS.priority : c.to === "Special" ? LEVEL_FROM_ORDERS.special : null;
  return `Detected: ${c.orders} delivered ${c.orders === 1 ? "order" : "orders"}. Based on this purchase behaviour, the customer was automatically changed from ${c.from} customer to ${c.to} customer.${needed ? ` (${needed} or more purchases = ${c.to})` : ""}`;
}

/**
 * Suggest a better Priority Level from the order history (shown as a hint in
 * the Update popup; the agent decides).
 */
export function suggestPriority(s: { delivered: number; returned: number; cancelled: number }): string | null {
  const closed = s.delivered + s.returned + s.cancelled;
  if (s.delivered === 0 && s.returned + s.cancelled >= 3) return "Fake";
  if (s.returned >= 2 && closed > 0 && (s.returned + s.cancelled) / closed >= 0.3) return "Alert";
  const earned = earnedLevel(s.delivered);
  return earned === "Regular" ? null : earned;
}

export type DeliveryRating = "AWESOME" | "AVERAGE" | "ALERT" | "NEW";

/**
 * Automatic rating from delivered vs returned orders.
 * Awesome 80%+, Average 50–79%, Alert under 50%, New with fewer than 2 decided orders.
 */
export function deliveryRating(delivered: number, returned: number): DeliveryRating {
  const decided = delivered + returned;
  if (decided < 2) return "NEW";
  const rate = delivered / decided;
  if (rate >= 0.8) return "AWESOME";
  if (rate >= 0.5) return "AVERAGE";
  return "ALERT";
}

/** "C-42" style label. Numbers start at 1 for each brand and count up, so the latest ID shows how many customers were added. */
export function customerLabel(number: number): string {
  return `C-${number}`;
}

/** Default Priority Levels for a new vendor (editable in Settings). */
export const DEFAULT_PRIORITY_LEVELS = [
  { name: "Priority", color: "#F5B841", sortOrder: 1 },
  { name: "Special", color: "#0E7C6B", sortOrder: 2 },
  { name: "Regular", color: "#64748B", sortOrder: 3, isDefault: true },
  { name: "Alert", color: "#FF6B5B", sortOrder: 4 },
  { name: "Fake", color: "#13212E", sortOrder: 5 },
];

export const DEFAULT_COURIERS = ["Pathao", "RedX", "Steadfast"];

/** Order number shown in the UI. */
export function orderLabel(number: number): string {
  return `#${number}`;
}

/** Agent rights the brand admin can switch on (Agents page). */
export const PERMISSIONS = {
  /** See every customer, not only the ones assigned to them. */
  allCustomers: "customers.all",
  export: "customers.export",
  delete: "customers.delete",
  assign: "customers.assign",
} as const;

/** Labels for the activity log (vendor settings and owner console). */
export const ACTIVITY_LABEL: Record<string, string> = {
  signed_in: "Signed in", customers_exported: "Exported customers", customer_created: "Added a customer", customer_merged: "Merged a customer", customers_imported: "Imported customers from CSV",
  courier_file_uploaded: "Uploaded a courier file", courier_connected: "Connected a courier", courier_disconnected: "Disconnected a courier",
  customer_updated: "Updated a customer", customers_assigned: "Assigned customers", agent_added: "Added an agent", agent_access_changed: "Changed agent access",
  agent_activated: "Turned an agent on", agent_paused: "Paused an agent", agent_password_reset: "Reset an agent's password", password_changed: "Changed password",
  brand_updated: "Edited business profile", customer_deleted: "Deleted a customer",
  owner_approved: "Followy approved the account", owner_declined: "Followy declined the sign-up", owner_held: "Followy put the account on hold", owner_suspended: "Followy paused access", owner_resumed: "Followy turned access on",
  owner_trial_extended: "Followy extended the free trial", owner_password_reset: "Followy reset the admin password", owner_details_edited: "Followy updated brand details",
  owner_payment_approved: "Followy approved a payment", owner_payment_rejected: "Followy rejected a payment", owner_invoice_paid: "Followy marked an invoice paid",
  owner_invoice_voided: "Followy voided an invoice",
  owner_courier_file: "Followy uploaded a courier file", owner_courier_connected: "Followy connected a courier", owner_courier_disconnected: "Followy disconnected a courier",
};

export function activityLabel(action: string) {
  return ACTIVITY_LABEL[action] ?? action.replace(/_/g, " ");
}
