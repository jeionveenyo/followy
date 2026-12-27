/**
 * Couriers use their own words for a parcel's status. This turns them into
 * Followy's four (pending, delivered, returned, cancelled) plus "paid return".
 *
 *   Delivered in full or in part    → DELIVERED
 *   Went out and came (or comes) back → RETURNED
 *   Stopped before it was sent out  → CANCELLED
 *   Anything still moving           → PENDING
 *
 * Steadfast says "cancelled" for a parcel the customer didn't take and that is
 * on its way back, so for Steadfast that word means RETURNED.
 */
import type { CourierKind, OrderStatus } from "@followy/db";

export type ParcelStatus = { status: OrderStatus; paidReturn: boolean };

export const COURIER_NAME: Record<CourierKind, string> = { STEADFAST: "Steadfast", PATHAO: "Pathao", REDX: "RedX" };
export const COURIER_KINDS = Object.keys(COURIER_NAME) as CourierKind[];

/** "Steadfast Courier Ltd", "redx" → the courier, or null for any other name. */
export function courierKindOf(name: string | null | undefined): CourierKind | null {
  const n = (name ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (n.includes("steadfast") || n.includes("packzy")) return "STEADFAST";
  if (n.includes("pathao")) return "PATHAO";
  if (n.includes("redx")) return "REDX";
  return null;
}

const is = (status: OrderStatus, paidReturn = false): ParcelStatus => ({ status, paidReturn });

/** Null when the word isn't known, so the caller can ask Claude or skip the row. */
export function readStatus(raw: string | null | undefined, kind: CourierKind | null): ParcelStatus | null {
  const s = (raw ?? "").toLowerCase().replace(/^order\./, "").replace(/[^a-z\u0980-\u09ff]+/g, " ").trim();
  if (!s) return null;
  if (/paid return/.test(s)) return is("RETURNED", true);
  // The rider's word, not confirmed by the courier yet.
  if (/approval pending|awaiting approval/.test(s)) return is("PENDING");
  if (/^(not|un) ?delivered|undelivered|fail|attempt/.test(s)) return is("PENDING");
  if (/partial/.test(s)) return is("DELIVERED");
  if (/pick ?up (cancel|fail)/.test(s)) return is(/cancel/.test(s) ? "CANCELLED" : "PENDING");
  if (/return|ফেরত|রিটার্ন/.test(s)) return is("RETURNED");
  if (/cancel|বাতিল|ক্যান্সেল/.test(s)) return is(kind === "STEADFAST" ? "RETURNED" : "CANCELLED");
  if (/\b(ready|assigned|out|waiting|going|on the way|in progress|processing|in transit|transit|pending|hold|review|hub|picked|pickup|created|received|requested|dispatched|shipped|booked|placed|new|rescheduled)\b/.test(s)) return is("PENDING");
  if (/^(delivered|delivery (completed?|success(ful)?|done)|successfully delivered|completed?|success(ful)?|exchanged?|paid|ডেলিভারড|ডেলিভারি সম্পন্ন)\b|\bdelivered$/.test(s)) return is("DELIVERED");
  return null;
}
