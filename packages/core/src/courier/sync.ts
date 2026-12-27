/**
 * One sync of one courier connection.
 *
 *   Steadfast  every parcel that is still moving, then the parcels that have
 *              left that list, then payouts: all of them the first time,
 *              later the newest ones once a day. A parcel that was delivered
 *              but not paid out when the brand connected is only found there.
 *   Pathao     the status of parcels Followy knows. New ones need a file,
 *              because Pathao never tells the customer's phone.
 *   RedX       the status of known parcels, and new ones its webhook named.
 *
 * A sync that has more to check than fits in one go continues a minute later.
 */
import type { CourierConnection, CourierKind } from "@followy/db";
import { DAY } from "../rules.ts";
import { CourierApiError, Pathao, PathaoV1, Redx, STEADFAST_ACTIVE, Steadfast, wait, type ApiParcel, type Credentials, type PathaoOrder } from "./api.ts";
import { saveHistories } from "./history.ts";
import { NO_COUNTS, saveParcels, saveStatuses, type BrandContext, type ParcelCounts, type SaveResult, type StatusAnswer } from "./parcels.ts";
import type { Parcel } from "./sheet.ts";
import { courierKindOf, readStatus } from "./status.ts";
import { readAmount, readDate, readPhone, readPlace } from "./values.ts";

const SYNC_EVERY = 60 * 60_000;
/** Status checks per sync, and the pause between them (each courier's own limit). Pathao's are in api.ts. */
const CHECKS: Record<Exclude<CourierKind, "PATHAO">, { most: number; pause: number }> = {
  STEADFAST: { most: 600, pause: 100 },
  REDX: { most: 300, pause: 250 },
};
/** Couriers forget parcels after about three months. */
const CHECK_FOR = 100 * DAY;
/** How often Steadfast's newest payouts are read again. "Sync now" always does. */
const PAYOUTS_EVERY = DAY;

type Run = { ctx: BrandContext; connection: CourierConnection; credentials: Credentials; results: SaveResult[]; alive: () => Promise<void> };

export async function syncConnection(ctx: BrandContext, connection: CourierConnection): Promise<void> {
  const { db, key, vendorId } = ctx;
  await db.courierConnection.update({
    where: { id: connection.id },
    data: { syncRequestedAt: null, syncStartedAt: new Date(), nextSyncAt: new Date(Date.now() + SYNC_EVERY) },
  });
  const run: Run = {
    ctx, connection, credentials: JSON.parse(key.decrypt(connection.credentialsEnc)) as Credentials, results: [],
    alive: async () => { await db.courierConnection.updateMany({ where: { id: connection.id }, data: { syncStartedAt: new Date() } }); },
  };
  let more = false;
  let error: CourierApiError | null = null;
  try {
    more = await (connection.kind === "STEADFAST" ? syncSteadfast(run) : connection.kind === "PATHAO" ? syncPathao(run) : syncRedx(run));
  } catch (e) {
    if (!(e instanceof CourierApiError)) {
      await db.courierConnection.updateMany({ where: { id: connection.id }, data: { syncStartedAt: null, lastError: "The sync stopped because of a problem in Followy. It is tried again within the hour." } });
      throw e;
    }
    error = e;
  }

  // What was saved before an error still counts.
  const counts = run.results.reduce<ParcelCounts>((sum, r) => {
    for (const k of Object.keys(sum) as Array<keyof ParcelCounts>) sum[k] += r.counts[k];
    return sum;
  }, { ...NO_COUNTS });
  const customerIds = [...new Set(run.results.flatMap((r) => r.customerIds))];
  await saveHistories(ctx, customerIds, { refresh: !connection.lastSyncAt });
  if (counts.parcelsNew + counts.parcelsUpdated > 0) {
    await db.courierImport.create({ data: { vendorId, courier: connection.kind, status: "DONE", finishedAt: new Date(), ...counts, customersSeen: customerIds.length } });
  }
  const now = Date.now();
  await db.courierConnection.updateMany({
    where: { id: connection.id },
    data: {
      syncStartedAt: null,
      lastError: error?.message ?? null,
      ...(error ? {} : { lastSyncAt: new Date(now) }),
      // Wrong keys: ask again only twice a day until they are replaced.
      nextSyncAt: new Date(now + (more ? 60_000 : error?.kind === "auth" ? 12 * SYNC_EVERY : SYNC_EVERY)),
      ...(more && !connection.autoSync ? { syncRequestedAt: new Date() } : {}),
    },
  });
}

/** An API parcel in the shape of a file row. Null without a usable phone. */
function toParcel(kind: CourierKind, p: ApiParcel): Parcel | null {
  const phone = readPhone(p.phone);
  if (!phone) return null;
  const st = readStatus(p.status, kind) ?? { status: "PENDING" as const, paidReturn: false };
  return {
    line: 0, phone, name: p.name.slice(0, 120), email: p.email || null, address: p.address.slice(0, 500), ...readPlace("", p.address),
    order: {
      kind, otherCourier: null, consignmentId: p.consignmentId || null, trackingCode: p.trackingCode || null, reference: p.reference.slice(0, 100) || null,
      products: p.products.slice(0, 300) || null, amount: readAmount(p.amount) ?? 0, collected: null, status: st.status, paidReturn: st.paidReturn,
      courierStatus: p.status.slice(0, 60) || null, bookedAt: readDate(p.bookedAt), decidedAt: st.status === "PENDING" ? null : readDate(p.updatedAt),
    },
  };
}

type KnownOrder = { id: string; consignmentId: string | null; trackingCode: string | null };

/** Parcels of this courier whose status may have changed, longest unchecked first. */
async function ordersToCheck({ ctx: { db }, connection }: Run): Promise<KnownOrder[]> {
  const couriers = (await db.courier.findMany({ select: { id: true, name: true } })).filter((c) => courierKindOf(c.name) === connection.kind).map((c) => c.id);
  if (!couriers.length) return [];
  return db.order.findMany({
    where: {
      courierId: { in: couriers },
      orderedAt: { gte: new Date(Date.now() - CHECK_FOR) },
      AND: [
        { OR: [{ consignmentId: { not: null } }, { trackingCode: { not: null } }] },
        // Decided parcels only when the courier's webhook says something happened (it clears courierCheckedAt).
        { OR: [{ status: "PENDING" }, { importKey: { not: null }, courierCheckedAt: null }] },
      ],
    },
    select: { id: true, consignmentId: true, trackingCode: true },
    orderBy: { courierCheckedAt: { sort: "asc", nulls: "first" } },
  });
}

/** Unknown to the courier: note it was asked and go on. */
const NOT_FOUND = { status: "PENDING" as const, paidReturn: false, courierStatus: "not found" };

/** Ask the courier about each order. Returns whether some are left for the next round. */
async function checkOrders(run: Run, kind: keyof typeof CHECKS, orders: KnownOrder[], ask: (o: KnownOrder) => Promise<Omit<StatusAnswer, "orderId">>): Promise<boolean> {
  const { most, pause } = CHECKS[kind];
  let answers: StatusAnswer[] = [];
  const save = async () => {
    if (answers.length) run.results.push(await saveStatuses(run.ctx, answers));
    answers = [];
    await run.alive();
  };
  try {
    for (const o of orders.slice(0, most)) {
      try {
        answers.push({ orderId: o.id, ...(await ask(o)) });
      } catch (error) {
        if (!(error instanceof CourierApiError) || error.kind !== "missing") throw error;
        answers.push({ orderId: o.id, ...NOT_FOUND });
      }
      if (answers.length >= 50) await save();
      await wait(pause);
    }
  } finally {
    await save();
  }
  return orders.length > most;
}

const answerOf = (word: string, kind: CourierKind, decidedAt: Date | null = null) => ({ ...(readStatus(word, kind) ?? { status: "PENDING" as const, paidReturn: false }), courierStatus: word.slice(0, 60), decidedAt });

async function saveApiParcels(run: Run, parcels: ApiParcel[]) {
  const usable = parcels.map((p) => toParcel(run.connection.kind, p)).filter((p) => p !== null);
  if (usable.length) run.results.push(await saveParcels(run.ctx, usable, { source: "sync", progress: run.alive }));
}

async function syncSteadfast(run: Run): Promise<boolean> {
  const api = new Steadfast(run.credentials);
  const active = new Map<string, ApiParcel>();
  for (const state of STEADFAST_ACTIVE) {
    for (let page = 1, more = true; more && page <= 100; page++) {
      const answer = await api.inState(state, page);
      for (const p of answer.parcels) if (p.consignmentId) active.set(p.consignmentId, p);
      more = answer.more;
      await run.alive();
    }
  }
  await saveApiParcels(run, [...active.values()]);

  const gone = (await ordersToCheck(run)).filter((o) => !o.consignmentId || !active.has(o.consignmentId));
  const more = await checkOrders(run, "STEADFAST", gone, async (o) => answerOf(await api.status(o.consignmentId, o.trackingCode), "STEADFAST"));

  const { backfilledAt, syncRequestedAt } = run.connection;
  if (!backfilledAt || syncRequestedAt || backfilledAt.getTime() < Date.now() - PAYOUTS_EVERY) {
    for (let page = 1; page <= (backfilledAt ? 1 : 100); page++) {
      const ids = await api.payments(page);
      if (!ids.length) break;
      const parcels: ApiParcel[] = [];
      for (const id of ids) {
        try {
          parcels.push(...(await api.paymentParcels(id)));
        } catch (error) {
          if (!(error instanceof CourierApiError) || error.kind !== "missing") throw error;
        }
        await wait(CHECKS.STEADFAST.pause);
      }
      await saveApiParcels(run, parcels);
      if (ids.length < 10) break;
      await run.alive();
    }
    await run.ctx.db.courierConnection.updateMany({ where: { id: run.connection.id }, data: { backfilledAt: new Date() } });
  }
  return more;
}

async function syncPathao(run: Run): Promise<boolean> {
  const { ctx: { db, key }, connection, credentials } = run;
  if (credentials.apiToken) {
    const api = new Pathao(credentials, async (renewed) => {
      // Not when the brand saved another key in the meantime.
      await db.courierConnection.updateMany({ where: { id: connection.id, credentialsEnc: connection.credentialsEnc }, data: { credentialsEnc: key.encrypt(JSON.stringify(renewed)) } });
    });
    return syncPathaoWith(run, api, Pathao.LIMITS);
  }
  const saved = connection.tokenEnc && connection.tokenExpiresAt ? { token: key.decrypt(connection.tokenEnc), expiresAt: connection.tokenExpiresAt } : null;
  const api = new PathaoV1(credentials, saved);
  try {
    return await syncPathaoWith(run, api, PathaoV1.LIMITS);
  } finally {
    if (api.token && api.token.token !== saved?.token) {
      await db.courierConnection.updateMany({ where: { id: connection.id, credentialsEnc: connection.credentialsEnc }, data: { tokenEnc: key.encrypt(api.token.token), tokenExpiresAt: api.token.expiresAt } });
    }
  }
}

async function syncPathaoWith(run: Run, api: Pick<Pathao, "orders">, { batch, most, pause }: typeof Pathao.LIMITS): Promise<boolean> {
  const { db } = run.ctx;
  // Parcels the webhook named: find the order the brand typed in with the same order number.
  const inbox = await db.courierInbox.findMany({ where: { kind: "PATHAO", checkedAt: null }, orderBy: { createdAt: "asc" }, take: 100 });
  const unnamed = inbox.filter((i) => !i.reference).map((i) => i.externalId);
  const named = unnamed.length ? await api.orders(unnamed) : new Map<string, PathaoOrder>();
  await run.alive();
  for (const item of inbox) {
    const reference = item.reference ?? (named.get(item.externalId)?.reference || null);
    const matches = reference ? await db.order.findMany({ where: { reference: { equals: reference, mode: "insensitive" }, consignmentId: null, status: "PENDING" }, select: { id: true, courierId: true, courier: { select: { name: true } } }, take: 2 }) : [];
    const order = matches.length === 1 && (!matches[0]!.courier || courierKindOf(matches[0]!.courier.name) === "PATHAO") ? matches[0]! : null;
    if (order) {
      const courier = order.courierId ?? (await db.courier.findMany({ select: { id: true, name: true } })).find((c) => courierKindOf(c.name) === "PATHAO")?.id ?? null;
      await db.order.update({ where: { id: order.id }, data: { consignmentId: item.externalId, courierId: courier } });
      await db.courierInbox.delete({ where: { id: item.id } });
    } else {
      // Kept, so the page can say how many parcels need a file.
      await db.courierInbox.update({ where: { id: item.id }, data: { checkedAt: new Date(), reference } });
    }
  }

  const orders = await ordersToCheck(run);
  for (let i = 0; i < Math.min(orders.length, most); i += batch) {
    if (i) await wait(pause);
    const asked = orders.slice(i, i + batch);
    const idOf = (o: KnownOrder) => (o.consignmentId ?? o.trackingCode)!;
    const found = await api.orders([...new Set(asked.map(idOf))]);
    const answers = asked.map((o): StatusAnswer => {
      const answer = found.get(idOf(o));
      return { orderId: o.id, ...(answer ? answerOf(answer.status, "PATHAO", readDate(answer.updatedAt)) : NOT_FOUND) };
    });
    for (let n = 0; n < answers.length; n += 100) {
      run.results.push(await saveStatuses(run.ctx, answers.slice(n, n + 100)));
      await run.alive();
    }
  }
  return orders.length > most;
}

async function syncRedx(run: Run): Promise<boolean> {
  const { db } = run.ctx;
  const api = new Redx(run.credentials);
  const inbox = await db.courierInbox.findMany({ where: { kind: "REDX", checkedAt: null }, orderBy: { createdAt: "asc" }, take: 200 });
  const parcels: ApiParcel[] = [];
  const done: string[] = [];
  try {
    for (const item of inbox) {
      try {
        parcels.push(await api.parcel(item.externalId));
      } catch (error) {
        if (!(error instanceof CourierApiError) || error.kind !== "missing") throw error;
      }
      done.push(item.id);
      await wait(CHECKS.REDX.pause);
    }
  } finally {
    await saveApiParcels(run, parcels);
    await db.courierInbox.deleteMany({ where: { id: { in: done } } });
  }
  const more = await checkOrders(run, "REDX", await ordersToCheck(run), async (o) => answerOf((await api.parcel((o.consignmentId ?? o.trackingCode)!)).status, "REDX"));
  if (!inbox.length && !more) {
    // Keys are checked even when there is nothing to ask about.
    await api.test();
  }
  return more || inbox.length === 200;
}
