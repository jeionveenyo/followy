/**
 * What both panels do with courier data: queue a file, save or remove a
 * connection, ask for a sync. The owner console uses the same functions with
 * its own login, which may add these rows but not read keys or files back, so
 * nothing here selects more than an ID.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createVendorDb, VendorKey, type CourierKind, type OrderStatus, type PrismaClient, type VendorDb } from "@followy/db";
import { COURIER_FILE_MAX_BYTES, CourierFileError, isPdfOrImage, type SkipReason } from "./sheet.ts";
import { COURIER_KINDS, COURIER_NAME } from "./status.ts";
import { CourierApiError, CREDENTIALS, PATHAO_V1_ENDS, readCredentials, testCredentials, text, type Credentials } from "./api.ts";

type CourierDb = Pick<PrismaClient, "courierImport" | "courierConnection">;
type Brand = { db: VendorDb | PrismaClient; key: VendorKey; vendorId: string; byOwner: boolean };
const tables = (b: Brand) => b.db as unknown as CourierDb;

export const asCourierKind = (v: unknown): CourierKind | null => COURIER_KINDS.find((k) => k === v) ?? null;
export const asAssumedStatus = (v: unknown): OrderStatus | null => (["DELIVERED", "RETURNED", "CANCELLED"] as const).find((s) => s === v) ?? null;

export async function queueCourierFile(brand: Brand, input: { name: string; bytes: Uint8Array; courier: CourierKind | null; assumeStatus: OrderStatus | null }) {
  if (!input.bytes.length) throw new CourierFileError("Choose a file first.");
  if (input.bytes.length > COURIER_FILE_MAX_BYTES) throw new CourierFileError("The file is bigger than 8 MB. Export a shorter date range and upload the files one after another.");
  isPdfOrImage(input.name, input.bytes);
  await tables(brand).courierImport.create({
    data: {
      vendorId: brand.vendorId, fileName: input.name.replace(/[^\p{L}\p{M}\p{N} ._()&+-]/gu, "").slice(-120) || "file", courier: input.courier, assumeStatus: input.assumeStatus, byOwner: brand.byOwner,
      fileEnc: brand.key.encrypt(Buffer.from(input.bytes).toString("base64")),
    },
    select: { id: true },
  });
}

/** Check the keys with the courier, then save them and start the first sync. */
export async function connectCourier(brand: Brand, kind: CourierKind, form: (name: string) => string) {
  const { credentials, hint } = readCredentials(kind, form);
  const problem = await testCredentials(kind, credentials);
  if (problem) throw new CourierApiError(problem, "input");
  const now = new Date();
  const data = {
    credentialsEnc: brand.key.encrypt(JSON.stringify(credentials)), keyHint: hint, apiVersion: kind === "PATHAO" ? 2 : 1, tokenEnc: null, tokenExpiresAt: null,
    autoSync: true, syncRequestedAt: now, nextSyncAt: now, lastError: null, backfilledAt: null, addedByOwner: brand.byOwner,
  };
  const t = tables(brand).courierConnection;
  const existing = await t.findFirst({ where: { vendorId: brand.vendorId, kind }, select: { id: true } });
  if (existing) await t.update({ where: { id: existing.id }, data, select: { id: true } });
  else await t.create({ data: { vendorId: brand.vendorId, kind, webhookSecretEnc: brand.key.encrypt(randomBytes(24).toString("base64url")), ...data }, select: { id: true } });
}

export async function requestSync(brand: Brand, kind: CourierKind | null) {
  const { count } = await tables(brand).courierConnection.updateMany({ where: { vendorId: brand.vendorId, ...(kind ? { kind } : {}) }, data: { syncRequestedAt: new Date() } });
  return count > 0;
}

export async function setAutoSync(brand: Brand, kind: CourierKind, on: boolean) {
  await tables(brand).courierConnection.updateMany({ where: { vendorId: brand.vendorId, kind }, data: { autoSync: on, ...(on ? { nextSyncAt: new Date() } : {}) } });
}

export async function disconnectCourier(brand: Brand, kind: CourierKind) {
  await tables(brand).courierConnection.deleteMany({ where: { vendorId: brand.vendorId, kind } });
}

const IMPORT_FIELDS = {
  id: true, fileName: true, courier: true, byOwner: true, status: true, error: true, readByAi: true, rows: true, customersNew: true, customersSeen: true, parcelsNew: true, parcelsUpdated: true,
  delivered: true, returned: true, paidReturns: true, cancelled: true, pending: true, deliveredAmount: true, skipped: true, createdAt: true, finishedAt: true,
} as const;
const CONNECTION_FIELDS = { kind: true, keyHint: true, apiVersion: true, autoSync: true, syncRequestedAt: true, syncStartedAt: true, lastSyncAt: true, lastError: true, addedByOwner: true } as const;

/** Uploads and connections for the page. Only columns the owner console may read. */
export async function courierOverview(db: VendorDb | PrismaClient, vendorId: string) {
  const t = db as unknown as CourierDb;
  const [imports, connections] = await Promise.all([
    t.courierImport.findMany({ where: { vendorId }, orderBy: { createdAt: "desc" }, take: 20, select: IMPORT_FIELDS }),
    t.courierConnection.findMany({ where: { vendorId }, select: CONNECTION_FIELDS }),
  ]);
  return { imports, connections };
}

// ── Webhooks ──────────────────────────────────────────────────

export type WebhookReply = { status: number; headers?: Record<string, string> };

/**
 * A courier says something happened to a parcel. Anyone can write such a
 * message, so it is only a hint: the address must hold the brand's secret, and
 * the real status is always asked from the courier's API by the next sync.
 */
export async function receiveCourierWebhook(vendorId: string, secret: string, body: unknown): Promise<WebhookReply> {
  if (!/^[a-z0-9]{10,40}$/i.test(vendorId) || secret.length < 20 || secret.length > 100) return { status: 404 };
  const db = createVendorDb(vendorId);
  const vendor = await db.vendor.findUnique({ where: { id: vendorId }, select: { wrappedDataKey: true } });
  if (!vendor) return { status: 404 };
  const key = new VendorKey(vendor.wrappedDataKey);
  const given = Buffer.from(secret);
  const connection = (await db.courierConnection.findMany()).find((c) => {
    const real = Buffer.from(key.decrypt(c.webhookSecretEnc));
    return real.length === given.length && timingSafeEqual(real, given);
  });
  if (!connection) return { status: 404 };

  const { kind } = connection;
  let headers: Record<string, string> = {};
  if (kind === "PATHAO") {
    // Pathao checks this header on every answer.
    const integration = (JSON.parse(key.decrypt(connection.credentialsEnc)) as Credentials).webhookSecret;
    if (integration) headers = { "X-Pathao-Merchant-Webhook-Integration-Secret": integration };
  }
  const ok = { status: kind === "PATHAO" ? 202 : 200, headers };
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const id = (kind === "REDX" ? text(b.tracking_number) || text(b.tracking_id) : text(b.consignment_id)).slice(0, 60);
  if (!id || !connection.autoSync) return ok;

  const known = await db.order.updateMany({ where: { consignmentId: id }, data: { courierCheckedAt: null } });
  // Steadfast's own lists bring new parcels in with all details.
  if (!known.count && kind !== "STEADFAST") {
    const reference = (kind === "REDX" ? text(b.invoice_number) : text(b.merchant_order_id)).slice(0, 100) || null;
    await db.courierInbox.createMany({ data: [{ vendorId, kind, externalId: id, reference }], skipDuplicates: true });
  }
  // Several messages often come together: one sync, two minutes from now.
  const soon = new Date(Date.now() + 2 * 60_000);
  await db.courierConnection.updateMany({ where: { id: connection.id, nextSyncAt: { gt: soon } }, data: { nextSyncAt: soon } });
  return ok;
}

// ── For the page both panels share ────────────────────────────

type Overview = Awaited<ReturnType<typeof courierOverview>>;

const OLD_PATHAO = `This connection uses Pathao's old API, which stops working on ${PATHAO_V1_ENDS}. Create an API V2.0 key in the Pathao panel and save it here with Change keys.`;

/** The overview in the shape of the shared page (packages/ui courier-center). */
export function courierPageData(o: Overview, extra: { webhookUrls?: Partial<Record<CourierKind, string>>; waiting?: Partial<Record<CourierKind, number>> } = {}) {
  return {
    couriers: COURIER_KINDS.map((kind) => {
      const c = o.connections.find((x) => x.kind === kind);
      return {
        kind, name: COURIER_NAME[kind], fields: CREDENTIALS[kind],
        connection: c ? { keyHint: c.keyHint, autoSync: c.autoSync, syncing: !!(c.syncRequestedAt || c.syncStartedAt), lastSyncAt: c.lastSyncAt, lastError: c.lastError, addedByOwner: c.addedByOwner, outdated: kind === "PATHAO" && c.apiVersion < 2 ? OLD_PATHAO : null } : null,
        webhookUrl: extra.webhookUrls?.[kind] ?? null,
        waiting: extra.waiting?.[kind] ?? 0,
      };
    }),
    imports: o.imports.map((i) => ({ ...i, skipped: i.skipped as SkipReason[] })),
  };
}

export type CourierFormResult = { ok?: string; error?: string };

/** The upload form → a queued file. `done` runs once it is saved (activity log). */
export async function uploadFromForm(brand: Brand, form: FormData, done: (fileName: string) => Promise<unknown>): Promise<CourierFormResult> {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose a file first." };
  try {
    await queueCourierFile(brand, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), courier: asCourierKind(form.get("courier")), assumeStatus: asAssumedStatus(form.get("contains")) });
  } catch (error) {
    if (error instanceof CourierFileError) return { error: error.message };
    throw error;
  }
  await done(file.name.slice(-120));
  return { ok: "Uploaded. The result shows below in a moment; you can leave this page." };
}

/** The keys form → a tested, saved connection. */
export async function connectFromForm(brand: Brand, form: FormData, done: (courier: string) => Promise<unknown>): Promise<CourierFormResult> {
  const kind = asCourierKind(form.get("kind"));
  if (!kind) return { error: "Choose a courier." };
  try {
    await connectCourier(brand, kind, (name) => String(form.get(name) ?? ""));
  } catch (error) {
    if (error instanceof CourierApiError) return { error: error.message };
    throw error;
  }
  await done(COURIER_NAME[kind]);
  return { ok: `${COURIER_NAME[kind]} accepted the keys. The first sync is running.` };
}
