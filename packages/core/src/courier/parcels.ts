/**
 * Saving parcels from a courier file or API as orders of their customers.
 *
 * One phone = one customer, as everywhere in Followy. One parcel = one order,
 * however often it comes in: the courier's own ID decides (`importKey`). A
 * parcel without an ID is recognised by its customer, day and amount. An order
 * an agent already typed in by hand is completed, not added a second time.
 *
 * Totals are always recounted from the orders, never added up along the way.
 */
import { normalizeEmail, type CourierKind, type Order, type OrderStatus, type VendorDb, type VendorKey } from "@followy/db";
import type { ImportRow } from "../csv.ts";
import { importCustomers } from "../import.ts";
import { recalcCustomers } from "../orders.ts";
import { DAY, followUpForDecision } from "../rules.ts";
import { refreshNextFollowUp, scheduleTask } from "../tasks.ts";
import { COURIER_NAME, courierKindOf } from "./status.ts";
import type { Parcel, Skips } from "./sheet.ts";

export type BrandContext = { db: VendorDb; key: VendorKey; vendorId: string };

export type ParcelCounts = {
  customersNew: number; customersSeen: number; parcelsNew: number; parcelsUpdated: number;
  delivered: number; returned: number; paidReturns: number; cancelled: number; pending: number; deliveredAmount: number;
};

export type SaveResult = { counts: ParcelCounts; /** Customers whose orders changed. */ customerIds: string[] };

export const NO_COUNTS: ParcelCounts = { customersNew: 0, customersSeen: 0, parcelsNew: 0, parcelsUpdated: 0, delivered: 0, returned: 0, paidReturns: 0, cancelled: 0, pending: 0, deliveredAmount: 0 };

type SavedOrder = Pick<Order, "customerId" | "number" | "reference" | "amount" | "status" | "orderedAt" | "decidedAt" | "deliveryDate" | "sentAt"
  | "courierId" | "consignmentId" | "trackingCode" | "importKey" | "courierStatus" | "collectedAmount" | "paidReturn" | "productsEnc" | "createdById"> & { id?: string };

const ORDER_FIELDS = {
  id: true, customerId: true, number: true, reference: true, amount: true, status: true, orderedAt: true, decidedAt: true, deliveryDate: true, sentAt: true,
  courierId: true, consignmentId: true, trackingCode: true, importKey: true, courierStatus: true, collectedAmount: true, paidReturn: true, productsEnc: true, createdById: true,
} as const;

const CHUNK = 500;
const NO_ID = "ROW:";
type ParcelOrder = NonNullable<Parcel["order"]>;

export async function saveParcels(
  ctx: BrandContext,
  parcels: Parcel[],
  options: { source: "file" | "sync"; notes?: Skips; progress?: () => Promise<void> },
): Promise<SaveResult> {
  const { db, key, vendorId } = ctx;
  const counts = { ...NO_COUNTS };
  if (!parcels.length) return { counts, customerIds: [] };

  // Oldest first, so customer IDs and order numbers follow the real history.
  const time = (p: Parcel) => (p.order?.bookedAt ?? p.order?.decidedAt)?.getTime() ?? Infinity;
  const sorted = [...parcels].sort((a, b) => (time(a) === time(b) ? a.line - b.line : time(a) - time(b)));

  const customerOf = await saveCustomers(ctx, sorted, counts);
  await options.progress?.();

  const withOrder = sorted.filter((p) => p.order) as Array<Parcel & { order: ParcelOrder }>;
  const courierId = await courierIds(ctx, withOrder.map((p) => p.order));
  const keys = importKeys(key, withOrder);
  const changed = new Set<string>();
  const decidedNow: Decided[] = [];
  /** Orders already matched to a parcel, so two equal parcels can't both land on one order. */
  const taken = new Set<string>();

  for (let i = 0; i < withOrder.length; i += CHUNK) {
    const chunk = withOrder.slice(i, i + CHUNK);
    for (let attempt = 0; ; attempt++) {
      try {
        const run = await saveChunk(chunk);
        run.changed.forEach((id) => changed.add(id));
        run.taken.forEach((id) => taken.add(id));
        decidedNow.push(...run.decided);
        for (const k of Object.keys(run.counts) as Array<keyof ParcelCounts>) counts[k] += run.counts[k];
        break;
      } catch (error) {
        // An agent added an order at the same moment: read again and retry.
        if (attempt >= 4 || (error as { code?: string }).code !== "P2002") throw error;
      }
    }
    await options.progress?.();
  }

  const customerIds = [...changed];
  await recalcCustomers(vendorId, customerIds);
  if (options.source === "sync") await followUpDecided(ctx, decidedNow);
  return { counts, customerIds };

  async function saveChunk(chunk: typeof withOrder) {
    const run = { changed: new Set<string>(), taken: new Set<string>(), decided: [] as Decided[], counts: { ...NO_COUNTS } };
    const customerIds = [...new Set(chunk.map((p) => customerOf.get(p.phone)!))];
    const list = (f: (p: (typeof chunk)[number]) => string | null) => [...new Set(chunk.map(f).filter((v): v is string => !!v))];
    const known: SavedOrder[] = await db.order.findMany({
      where: { OR: [
        { customerId: { in: customerIds } },
        { importKey: { in: list((p) => keys.get(p)!) } },
        { consignmentId: { in: list((p) => p.order.consignmentId) } },
        { trackingCode: { in: list((p) => p.order.trackingCode) } },
      ] },
      select: ORDER_FIELDS,
    });
    const find = finder(known);
    const created: SavedOrder[] = [];
    const updates = new Map<string, Partial<SavedOrder>>();
    const isTaken = (o: SavedOrder) => [o.id, o.importKey].some((k) => !!k && (taken.has(k) || run.taken.has(k)));

    for (const p of chunk) {
      const o = p.order;
      const customerId = customerOf.get(p.phone)!;
      const importKey = keys.get(p)!;
      const cid = courierId(o);
      const match = find.match(o, importKey, customerId, cid, isTaken);
      const paidReturn = o.status === "RETURNED" && (o.paidReturn || (!!o.collected && o.collected < o.amount));
      // "0 collected" on a delivered parcel means not paid out yet, not free.
      const collected = o.status === "DELIVERED" && o.collected && o.collected !== o.amount ? o.collected : null;
      let isChange = false;
      // A file can list one parcel twice; it still counts once.
      const again = !!match && isTaken(match);

      if (match) {
        const next: Partial<SavedOrder> = {};
        const set = <K extends keyof SavedOrder>(k: K, v: SavedOrder[K]) => {
          const old = match[k];
          if (v instanceof Date && old instanceof Date ? v.getTime() !== old.getTime() : v !== old) { next[k] = v; match[k] = v; }
        };
        if ((!match.importKey || match.importKey.startsWith(NO_ID)) && !(match.importKey && importKey.startsWith(NO_ID)) && !find.has(importKey)) {
          set("importKey", importKey);
        }
        // An agent's own amount stays: it can include an advance the courier doesn't know.
        if (o.amount && (!match.createdById || !match.amount)) set("amount", o.amount);
        if (!match.courierId && cid) set("courierId", cid);
        if (!match.consignmentId && o.consignmentId) set("consignmentId", o.consignmentId);
        if (!match.trackingCode && o.trackingCode) set("trackingCode", o.trackingCode);
        if (!match.reference && o.reference) set("reference", o.reference);
        if (!match.productsEnc && o.products) set("productsEnc", key.encrypt(o.products));
        if (!match.sentAt && o.bookedAt) set("sentAt", o.bookedAt);
        // A decided parcel never goes back to pending because of an older file.
        if (o.status !== "PENDING" || match.status === "PENDING") {
          const before = match.status;
          set("status", o.status);
          if (o.courierStatus) set("courierStatus", o.courierStatus);
          if (o.status !== "PENDING") {
            set("paidReturn", paidReturn);
            if (collected !== null) set("collectedAmount", collected);
            const at = o.decidedAt ?? (match.decidedAt && before === o.status ? match.decidedAt : null) ?? (options.source === "sync" ? new Date() : o.bookedAt ?? match.orderedAt);
            set("decidedAt", at);
            set("deliveryDate", o.status === "DELIVERED" ? at : null);
          }
          if (before === "PENDING" && o.status !== "PENDING" && match.id) run.decided.push({ customerId: match.customerId, status: o.status, at: match.decidedAt });
        }
        find.index(match);
        isChange = Object.keys(next).length > 0;
        if (isChange) {
          run.changed.add(match.customerId);
          if (match.id) {
            if (!updates.has(match.id)) run.counts.parcelsUpdated++;
            updates.set(match.id, { ...updates.get(match.id), ...next });
          }
        }
        run.taken.add(match.id ?? match.importKey!);
      } else {
        const orderedAt = o.bookedAt ?? o.decidedAt ?? new Date();
        if (!o.bookedAt && !o.decidedAt) options.notes?.add("Saved with today's date, because the file has no date for it", p.line);
        const order: SavedOrder = {
          customerId, number: 0, reference: o.reference, amount: o.amount, status: o.status, orderedAt,
          decidedAt: o.status === "PENDING" ? null : o.decidedAt ?? orderedAt,
          deliveryDate: o.status === "DELIVERED" ? o.decidedAt : null,
          sentAt: o.bookedAt, courierId: cid, consignmentId: o.consignmentId, trackingCode: o.trackingCode, importKey,
          courierStatus: o.courierStatus, collectedAmount: collected, paidReturn, productsEnc: key.encrypt(o.products), createdById: null,
        };
        created.push(order);
        find.add(order);
        run.taken.add(importKey);
        run.changed.add(customerId);
        run.counts.parcelsNew++;
        isChange = true;
      }
      if (!again && (isChange || options.source === "file")) tally(run.counts, o.status, paidReturn, collected ?? o.amount);
    }

    if (created.length) {
      const last = await db.order.findFirst({ orderBy: { number: "desc" }, select: { number: true } });
      let number = (last?.number ?? 5000) + 1;
      await db.order.createMany({ data: created.map((o) => ({ ...o, vendorId, number: number++, courierCheckedAt: new Date() })) });
    }
    for (const [id, data] of updates) await db.order.update({ where: { id }, data: { ...data, courierCheckedAt: new Date() } });
    return run;
  }
}

function tally(c: ParcelCounts, status: OrderStatus, paidReturn: boolean, amount: number) {
  if (status === "DELIVERED") { c.delivered++; c.deliveredAmount += amount; }
  else if (status === "RETURNED") { c.returned++; if (paidReturn) c.paidReturns++; }
  else if (status === "CANCELLED") c.cancelled++;
  else c.pending++;
}

/** Create or complete the customers. Returns phone → customer ID. */
async function saveCustomers({ db, key, vendorId }: BrandContext, parcels: Parcel[], counts: ParcelCounts): Promise<Map<string, string>> {
  const rows = new Map<string, ImportRow>();
  const emailUse = new Map<string, Set<string>>();
  for (const p of parcels) {
    const email = normalizeEmail(p.email) ?? "";
    if (email) emailUse.set(email, (emailUse.get(email) ?? new Set()).add(p.phone));
    const r = rows.get(p.phone) ?? { line: p.line, name: "", phone: p.phone, email: "", division: "", district: "", address: "", priority: "" };
    // The latest parcel has the customer's current address and spelling.
    if (p.name) r.name = p.name;
    if (p.address) r.address = p.address;
    if (p.district || p.division) { r.district = p.district ?? ""; r.division = p.division ?? ""; }
    if (email) r.email = email;
    rows.set(p.phone, r);
  }
  for (const r of rows.values()) {
    r.name ||= "No name";
    // The shop's own email typed on many parcels belongs to none of them.
    if (r.email && emailUse.get(r.email)!.size > 1) r.email = "";
  }
  const byHash = new Map([...rows.values()].map((r) => [key.hash("phone", r.phone)!, r]));
  counts.customersSeen = rows.size;
  const ids = new Map<string, string>();
  const lookUp = async () => {
    const missing = [...byHash].filter(([, r]) => !ids.has(r.phone)).map(([h]) => h);
    for (let i = 0; i < missing.length; i += 5000) {
      for (const c of await db.customer.findMany({ where: { phoneHash: { in: missing.slice(i, i + 5000) } }, select: { id: true, phoneHash: true } })) ids.set(byHash.get(c.phoneHash!)!.phone, c.id);
    }
  };
  for (let attempt = 0; ; attempt++) {
    try {
      counts.customersNew += (await importCustomers(db, key, vendorId, [...rows.values()])).created;
      break;
    } catch (error) {
      if (attempt >= 4 || (error as { code?: string }).code !== "P2002") throw error;
    }
  }
  await lookUp();
  // The email belonged to a customer with another phone: this phone gets its own customer.
  const left = [...rows.values()].filter((r) => !ids.has(r.phone));
  if (left.length) {
    counts.customersNew += (await importCustomers(db, key, vendorId, left.map((r) => ({ ...r, email: "" })))).created;
    await lookUp();
  }
  return ids;
}

/** Courier rows for the names in use; missing ones are added. */
async function courierIds({ db, vendorId }: BrandContext, orders: ParcelOrder[]) {
  const nameOf = (o: ParcelOrder) => (o.kind ? COURIER_NAME[o.kind] : o.otherCourier);
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase() || (courierKindOf(a) !== null && courierKindOf(a) === courierKindOf(b));
  let couriers = await db.courier.findMany({ select: { id: true, name: true } });
  const missing = [...new Set(orders.map(nameOf).filter((n): n is string => !!n && !couriers.some((c) => same(c.name, n))))];
  if (missing.length) {
    await db.courier.createMany({ data: missing.slice(0, 20).map((name) => ({ vendorId, name })), skipDuplicates: true });
    couriers = await db.courier.findMany({ select: { id: true, name: true } });
  }
  const cache = new Map<string, string | null>();
  return (o: ParcelOrder): string | null => {
    const n = nameOf(o);
    if (!n) return null;
    if (!cache.has(n)) cache.set(n, couriers.find((c) => same(c.name, n))?.id ?? null);
    return cache.get(n)!;
  };
}

export const importKeyOf = (kind: CourierKind | null, id: string, other?: string | null) => `${kind ?? (other || "OTHER").toUpperCase()}:${id.toUpperCase()}`;

/** The same row in a second export gets the same key, also when the customer has two equal parcels on one day. */
function importKeys(key: VendorKey, parcels: Array<Parcel & { order: ParcelOrder }>) {
  const seen = new Map<string, number>();
  return new Map(parcels.map((p) => {
    const o = p.order;
    const id = o.consignmentId ?? o.trackingCode;
    if (id) return [p, importKeyOf(o.kind, id, o.otherCourier)];
    const base = [p.phone, (o.bookedAt ?? o.decidedAt)?.toISOString().slice(0, 10) ?? "", o.amount, o.reference ?? ""].join("|");
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return [p, NO_ID + key.hash("parcel", `${base}|${n}`)];
  }));
}

/** Finds the order a parcel already has in Followy. */
function finder(known: SavedOrder[]) {
  const byKey = new Map<string, SavedOrder>();
  const byId = new Map<string, SavedOrder[]>();
  const byCustomer = new Map<string, SavedOrder[]>();
  const push = (m: Map<string, SavedOrder[]>, k: string, o: SavedOrder) => { const l = m.get(k); if (!l) m.set(k, [o]); else if (!l.includes(o)) l.push(o); };
  const index = (o: SavedOrder) => {
    if (o.importKey) byKey.set(o.importKey, o);
    for (const id of [o.consignmentId, o.trackingCode]) if (id) push(byId, id.toUpperCase(), o);
  };
  const add = (o: SavedOrder) => { index(o); push(byCustomer, o.customerId, o); };
  known.forEach(add);
  const hasId = (o: { consignmentId: string | null; trackingCode: string | null }) => !!(o.consignmentId || o.trackingCode);

  function match(p: ParcelOrder, importKey: string, customerId: string, courierId: string | null, isTaken: (o: SavedOrder) => boolean): SavedOrder | null {
    const exact = byKey.get(importKey);
    if (exact) return exact;
    const courierOk = (o: SavedOrder) => !o.courierId || !courierId || o.courierId === courierId;
    for (const id of [p.consignmentId, p.trackingCode]) {
      const hit = id && byId.get(id.toUpperCase())?.find((o) => courierOk(o) && (o.customerId === customerId || (o.courierId && o.courierId === courierId)));
      if (hit) return hit;
    }
    // From here on the IDs don't match, so two different IDs mean two different parcels.
    const mine = (byCustomer.get(customerId) ?? []).filter((o) => courierOk(o) && !isTaken(o) && !(hasId(o) && hasId(p)));
    if (p.reference) {
      const ref = p.reference.toLowerCase();
      const byRef = mine.find((o) => o.reference?.toLowerCase() === ref);
      if (byRef) return byRef;
      const number = ref.match(/^#?(\d{4,})$/)?.[1];
      const byNumber = number && mine.find((o) => !o.importKey && o.number === Number(number));
      if (byNumber) return byNumber;
    }
    const at = p.bookedAt ?? p.decidedAt;
    if (!at) return null;
    const gap = (o: SavedOrder) => Math.abs(o.orderedAt.getTime() - at.getTime());
    return mine
      .filter((o) => o.amount === p.amount && !(o.reference && p.reference && o.importKey) && gap(o) <= (o.importKey ? 1.5 : 7) * DAY)
      .sort((a, b) => gap(a) - gap(b))[0] ?? null;
  }
  return { match, index, add, has: (k: string) => byKey.has(k) };
}

// ── Status answers for parcels Followy already has ────────────

export type StatusAnswer = { orderId: string; status: OrderStatus; paidReturn: boolean; courierStatus: string; decidedAt?: Date | null; collected?: number | null; consignmentId?: string };

/** Write down what the courier's API said about known parcels. */
export async function saveStatuses(ctx: BrandContext, answers: StatusAnswer[]): Promise<SaveResult> {
  const counts = { ...NO_COUNTS };
  const changed = new Set<string>();
  const decided: Decided[] = [];
  const orders = new Map((await ctx.db.order.findMany({ where: { id: { in: answers.map((a) => a.orderId) } }, select: ORDER_FIELDS })).map((o) => [o.id, o]));
  for (const a of answers) {
    const o = orders.get(a.orderId);
    if (!o) continue;
    const now = new Date();
    const moves = a.status !== "PENDING" && (a.status !== o.status || a.paidReturn !== o.paidReturn);
    if (moves) {
      const at = a.decidedAt ?? now;
      const collected = a.status === "DELIVERED" && a.collected && a.collected !== o.amount ? a.collected : null;
      await ctx.db.order.update({
        where: { id: o.id },
        data: { status: a.status, paidReturn: a.paidReturn, courierStatus: a.courierStatus, decidedAt: at, deliveryDate: a.status === "DELIVERED" ? at : null, courierCheckedAt: now, ...(collected ? { collectedAmount: collected } : {}) },
      });
      changed.add(o.customerId);
      counts.parcelsUpdated++;
      tally(counts, a.status, a.paidReturn, collected ?? o.collectedAmount ?? o.amount);
      if (o.status === "PENDING") decided.push({ customerId: o.customerId, status: a.status, at });
    } else {
      await ctx.db.order.update({ where: { id: o.id }, data: { courierCheckedAt: now, ...(o.status === "PENDING" ? { courierStatus: a.courierStatus } : {}) } });
    }
  }
  counts.customersSeen = changed.size;
  await recalcCustomers(ctx.vendorId, [...changed]);
  await followUpDecided(ctx, decided);
  return { counts, customerIds: [...changed] };
}

type Decided = { customerId: string; status: OrderStatus; at: Date | null };

/**
 * A parcel an agent was waiting for has arrived or come back: set the same
 * follow-up as when an agent marks it by hand, and drop the delivery check.
 * Old parcels (first sync, late files) get none.
 */
async function followUpDecided({ db, vendorId }: BrandContext, decided: Decided[]) {
  for (const d of decided) {
    const rule = followUpForDecision(d.status);
    if (!rule || !d.at || d.at.getTime() < Date.now() - 3 * DAY) continue;
    const [pending, open] = await Promise.all([
      db.order.count({ where: { customerId: d.customerId, status: "PENDING" } }),
      db.task.findFirst({ where: { customerId: d.customerId, status: "OPEN", reason: rule.reason }, select: { id: true } }),
    ]);
    if (!pending) await db.task.updateMany({ where: { customerId: d.customerId, status: "OPEN", reason: "DELIVERY_CHECK" }, data: { status: "DONE", completedAt: new Date() } });
    // Also refreshes the customer's next follow-up.
    if (!open) await scheduleTask(db, vendorId, d.customerId, rule);
    else await refreshNextFollowUp(db, d.customerId);
  }
}
