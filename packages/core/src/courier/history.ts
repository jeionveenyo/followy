/**
 * The first history: one timeline entry per customer about everything the
 * courier records show. Followy calculates it and saves it at once; Claude then
 * replaces the wording when it is available (see `improveHistories`).
 *
 * Claude gets the figures only: no name, phone, address or product.
 */
import type { OrderStatus } from "@followy/db";
import { AiUnavailable, writeHistories, type Claude, type HistoryFacts } from "./claude.ts";
import type { BrandContext } from "./parcels.ts";

export type HistoryOrder = { status: OrderStatus; amount: number; collectedAmount: number | null; paidReturn: boolean; orderedAt: Date; courier: string | null };

export type Totals = {
  parcels: number; delivered: number; returned: number; paidReturns: number; cancelled: number; pending: number;
  /** Percent of delivered + returned parcels, or null before the first decision. */
  rate: number | null;
  deliveredAmount: number; returnedAmount: number; average: number;
  first: Date; last: Date;
  /** Newest first. */
  recent: string[];
  couriers: Record<string, string>;
};

const taka = (n: number) => `৳${n.toLocaleString("en-IN")}`;
const day = (d: Date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }).format(d);
const parcels = (n: number) => `${n} ${n === 1 ? "parcel" : "parcels"}`;

/** `orders` must be newest first and not empty. */
export function totalsOf(orders: HistoryOrder[]): Totals {
  const of = (s: OrderStatus) => orders.filter((o) => o.status === s);
  const [delivered, returned] = [of("DELIVERED"), of("RETURNED")];
  const money = delivered.reduce((n, o) => n + (o.collectedAmount ?? o.amount), 0);
  const decided = delivered.length + returned.length;
  const couriers: Record<string, string> = {};
  for (const name of new Set(orders.map((o) => o.courier).filter((n): n is string => !!n))) {
    const mine = [...delivered, ...returned].filter((o) => o.courier === name);
    if (mine.length) couriers[name] = `${mine.filter((o) => o.status === "DELIVERED").length} of ${mine.length} delivered`;
  }
  return {
    parcels: orders.length, delivered: delivered.length, returned: returned.length, paidReturns: returned.filter((o) => o.paidReturn).length,
    cancelled: of("CANCELLED").length, pending: of("PENDING").length,
    rate: decided ? Math.round((delivered.length / decided) * 100) : null,
    deliveredAmount: money, returnedAmount: returned.reduce((n, o) => n + o.amount, 0), average: delivered.length ? Math.round(money / delivered.length) : 0,
    first: orders.at(-1)!.orderedAt, last: orders[0]!.orderedAt,
    recent: orders.filter((o) => o.status !== "PENDING").slice(0, 5).map((o) => (o.paidReturn && o.status === "RETURNED" ? "paid return" : o.status.toLowerCase())),
    couriers,
  };
}

/** The entry as Followy writes it without Claude. */
export function historyText(t: Totals): { history: string; nextCall: string } {
  const parts = [
    t.delivered && `${t.delivered} delivered`,
    t.returned && `${t.returned} returned${t.paidReturns ? ` (${t.paidReturns} with the delivery charge paid)` : ""}`,
    t.cancelled && `${t.cancelled} cancelled`,
    t.pending && `${t.pending} still on the way`,
  ].filter(Boolean);
  const span = t.parcels === 1 ? `on ${day(t.first)}` : `from ${day(t.first)} to ${day(t.last)}`;
  const lines = [`${parcels(t.parcels)} ${span}: ${parts.join(", ")}.`];
  if (t.rate !== null && t.delivered + t.returned > 1) lines.push(`Delivery rate ${t.rate}%.`);
  if (t.deliveredAmount) lines.push(t.delivered > 1 ? `Delivered amount ${taka(t.deliveredAmount)}, ${taka(t.average)} per parcel on average.` : `Delivered amount ${taka(t.deliveredAmount)}.`);
  if (t.returnedAmount) lines.push(`Returned parcels were worth ${taka(t.returnedAmount)}.`);
  const couriers = Object.entries(t.couriers);
  if (couriers.length > 1) lines.push(`${couriers.map(([n, v]) => `${n}: ${v}`).join("; ")}.`);

  const nextCall =
    t.pending ? "Check whether the parcel on the way has arrived."
    : t.returned && t.returned >= t.delivered ? "Confirm the address and the order by phone, and ask for the delivery charge in advance before sending another parcel."
    : t.recent[0] === "returned" || t.recent[0] === "paid return" ? "Ask why the last parcel came back before offering something new."
    : t.recent[0] === "cancelled" ? "Ask why the last order was cancelled."
    : "Ask how the last order was and share this week's new arrivals.";
  return { history: lines.join(" "), nextCall };
}

/** What Claude is told about one customer. */
export function factsOf(t: Totals): HistoryFacts {
  return {
    parcels: t.parcels, delivered: t.delivered, returned: t.returned, returnedWithDeliveryChargePaid: t.paidReturns, cancelled: t.cancelled, stillOnTheWay: t.pending,
    ...(t.rate !== null ? { deliveryRate: `${t.rate}%` } : {}),
    deliveredAmount: taka(t.deliveredAmount), averageDeliveredParcel: taka(t.average), returnedAmount: taka(t.returnedAmount),
    firstParcel: day(t.first), lastParcel: day(t.last),
    ...(t.recent.length ? { latestResultsNewestFirst: t.recent.join(", ") } : {}),
    ...(Object.keys(t.couriers).length ? { couriers: t.couriers } : {}),
  };
}

async function loadTotals({ db }: BrandContext, customerIds: string[]): Promise<Map<string, Totals>> {
  const orders = await db.order.findMany({
    where: { customerId: { in: customerIds } },
    select: { customerId: true, status: true, amount: true, collectedAmount: true, paidReturn: true, orderedAt: true, courier: { select: { name: true } } },
    orderBy: { orderedAt: "desc" },
  });
  const by = new Map<string, HistoryOrder[]>();
  for (const { customerId, courier, ...o } of orders) by.set(customerId, [...(by.get(customerId) ?? []), { ...o, courier: courier?.name ?? null }]);
  return new Map([...by].map(([id, list]) => [id, totalsOf(list)]));
}

/**
 * Save the calculated entry for these customers and queue them for Claude.
 * `refresh`: also rewrite the entry of customers who have one (a new file).
 * Without it (hourly sync) only customers without one, once a parcel is decided.
 */
export async function saveHistories(ctx: BrandContext, customerIds: string[], options: { refresh: boolean; progress?: () => Promise<void> }) {
  const { db, key, vendorId } = ctx;
  for (let i = 0; i < customerIds.length; i += 500) {
    const customers = await db.customer.findMany({ where: { id: { in: customerIds.slice(i, i + 500) }, ...(options.refresh ? {} : { historyState: null }) }, select: { id: true, historyState: true } });
    if (!customers.length) continue;
    const totals = await loadTotals(ctx, customers.map((c) => c.id));
    const ready = customers.filter((c) => { const t = totals.get(c.id); return t && (options.refresh || t.parcels > t.pending); }).map((c) => c.id);
    if (!ready.length) continue;
    const existing = new Map((await db.followUp.findMany({ where: { customerId: { in: ready }, outcome: "HISTORY" }, select: { id: true, customerId: true } })).map((f) => [f.customerId, f.id]));
    const text = (id: string) => { const t = historyText(totals.get(id)!); return { summaryEnc: key.encrypt(t.history), suggestionEnc: key.encrypt(t.nextCall) }; };
    const fresh = ready.filter((id) => !existing.has(id));
    if (fresh.length) await db.followUp.createMany({ data: fresh.map((customerId) => ({ vendorId, customerId, channel: "CALL" as const, outcome: "HISTORY" as const, ...text(customerId) })) });
    for (const id of ready) if (existing.has(id)) await db.followUp.update({ where: { id: existing.get(id)! }, data: text(id) });
    await db.customer.updateMany({ where: { id: { in: ready } }, data: { historyState: "WAITING" } });
    await options.progress?.();
  }
}

const PER_REQUEST = 20;

/**
 * Let Claude reword the next waiting entries. Returns how many customers were
 * handled (0 = nothing waiting). Throws AiUnavailable; the entries then wait.
 */
export async function improveHistories(ctx: BrandContext, claude: Claude): Promise<number> {
  const { db, key } = ctx;
  const waiting = await db.customer.findMany({ where: { historyState: "WAITING" }, select: { id: true }, orderBy: { number: "asc" }, take: PER_REQUEST });
  if (!waiting.length) return 0;
  const ids = waiting.map((c) => c.id);
  const totals = await loadTotals(ctx, ids);
  const known = ids.filter((id) => totals.has(id));
  let texts: Awaited<ReturnType<typeof writeHistories>> = new Map();
  let written = 0;
  let failure: AiUnavailable | null = null;
  if (known.length) {
    try {
      texts = await writeHistories(claude, known.map((id) => factsOf(totals.get(id)!)));
    } catch (error) {
      if (!(error instanceof AiUnavailable)) throw error;
      failure = error;
    }
  }
  if (!failure || failure.unusable) {
    for (const [i, id] of known.entries()) {
      const t = texts.get(i);
      if (!t) continue; // The calculated entry stays.
      await db.followUp.updateMany({ where: { customerId: id, outcome: "HISTORY" }, data: { summaryEnc: key.encrypt(t.history), suggestionEnc: key.encrypt(t.nextCall || historyText(totals.get(id)!).nextCall) } });
      written++;
    }
    await db.customer.updateMany({ where: { id: { in: ids } }, data: { historyState: "DONE" } });
  }
  await claude.record(db, { histories: written, error: failure });
  if (failure && !failure.unusable) throw failure;
  return ids.length;
}

