/**
 * Business rules in one place, so they are easy to find and change.
 * Pure functions only: no database access here.
 */
import type { OrderStatus, Outcome, TaskReason } from "@followy/db";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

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

/** "C-1042" style label for a customer number. */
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
