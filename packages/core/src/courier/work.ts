/**
 * The background job for courier data. It runs inside the vendor app (see its
 * instrumentation.ts), one brand at a time, with that brand's database rights:
 *   1. uploaded files  2. syncs that are due or asked for  3. waiting histories
 * Everything it needs to know is in the database, so a restart loses nothing.
 */
import { courierWorkQueue, createVendorDb, VendorKey, type CourierImport } from "@followy/db";
import { AiUnavailable, Claude, readDocument, readMapping } from "./claude.ts";
import { improveHistories, saveHistories } from "./history.ts";
import { saveParcels, type BrandContext } from "./parcels.ts";
import { CourierFileError, FIELDS, guessMapping, isPdfOrImage, readSheets, Skips, toParcels, type Field, type Mapping, type Parcel, type Sheet } from "./sheet.ts";
import { syncConnection } from "./sync.ts";

const STALE = 5 * 60_000;
const MAX_ATTEMPTS = 3;
/** Requests to Claude per brand before the next brand gets its turn. */
const HISTORY_ROUNDS = 5;

/** One pass over all brands with work. Returns whether there was any. */
export async function runCourierWork(log: (message: string, error: unknown) => void = console.error): Promise<boolean> {
  const queue = await courierWorkQueue();
  for (const vendorId of queue) {
    try {
      await workForBrand(vendorId, log);
    } catch (error) {
      log(`courier work for brand ${vendorId} failed`, error);
    }
  }
  return queue.length > 0;
}

async function workForBrand(vendorId: string, log: (message: string, error: unknown) => void) {
  const db = createVendorDb(vendorId);
  const vendor = await db.vendor.findUniqueOrThrow({ where: { id: vendorId }, select: { wrappedDataKey: true, status: true } });
  const ctx: BrandContext = { db, key: new VendorKey(vendor.wrappedDataKey), vendorId };

  const now = new Date();
  const files = await db.courierImport.findMany({
    where: { OR: [{ status: "QUEUED" }, { status: "RUNNING", heartbeatAt: { lt: new Date(now.getTime() - STALE) } }] },
    orderBy: { createdAt: "asc" }, select: { id: true, status: true, heartbeatAt: true },
  });
  for (const f of files) {
    const claimed = await db.courierImport.updateMany({ where: { id: f.id, status: f.status, heartbeatAt: f.heartbeatAt }, data: { status: "RUNNING", heartbeatAt: new Date(), attempts: { increment: 1 } } });
    if (claimed.count) await runImport(ctx, await db.courierImport.findUniqueOrThrow({ where: { id: f.id } }), log);
  }

  const billed = vendor.status === "TRIAL" || vendor.status === "ACTIVE";
  const due = await db.courierConnection.findMany({
    where: {
      AND: [
        { OR: [{ syncRequestedAt: { not: null } }, ...(billed ? [{ autoSync: true, nextSyncAt: { lte: now } }] : [])] },
        { OR: [{ syncStartedAt: null }, { syncStartedAt: { lt: new Date(now.getTime() - STALE) } }] },
      ],
    },
  });
  for (const c of due) {
    try {
      await syncConnection(ctx, c);
    } catch (error) {
      log(`courier sync ${c.kind} for brand ${vendorId} failed`, error);
    }
  }

  const claude = await loadClaude(ctx, log);
  for (let i = 0; claude && i < HISTORY_ROUNDS; i++) {
    try {
      if (!(await improveHistories(ctx, claude))) break;
    } catch (error) {
      // Saved for the owner to see; the texts wait until Claude is back.
      if (error instanceof AiUnavailable) break;
      throw error;
    }
  }
}

async function loadClaude({ db }: BrandContext, log: (message: string, error: unknown) => void): Promise<Claude | null> {
  try {
    return await Claude.load(db);
  } catch (error) {
    log("the saved Claude key can't be read", error);
    return null;
  }
}

async function runImport(ctx: BrandContext, file: CourierImport, log: (message: string, error: unknown) => void) {
  const { db, key } = ctx;
  const finish = (data: Parameters<typeof db.courierImport.update>[0]["data"]) => db.courierImport.update({ where: { id: file.id }, data: { fileEnc: null, finishedAt: new Date(), heartbeatAt: null, ...data } });
  const progress = async () => { await db.courierImport.update({ where: { id: file.id }, data: { heartbeatAt: new Date() } }); };
  try {
    if (!file.fileEnc) throw new CourierFileError("The file is no longer there. Upload it again.");
    const name = file.fileName ?? "file";
    const bytes = new Uint8Array(Buffer.from(key.decrypt(file.fileEnc), "base64"));
    const skips = new Skips();
    const { parcels, rows, readByAi } = await readCourierFile(ctx, name, bytes, { kind: file.courier, assumeStatus: file.assumeStatus }, skips, progress, log);
    if (!parcels.length) {
      const why = skips.list()[0];
      throw new CourierFileError(why ? `None of the ${rows} rows could be used. Most common reason: ${why.reason.toLowerCase()}.` : "The file has no parcels.");
    }
    await progress();
    const { counts, customerIds } = await saveParcels(ctx, parcels, { source: "file", notes: skips, progress });
    await saveHistories(ctx, customerIds, { refresh: true, progress });
    await clearInbox(ctx);
    await finish({ status: "DONE", error: null, rows, readByAi, ...counts, skipped: skips.list() });
  } catch (error) {
    if (error instanceof CourierFileError) {
      await finish({ status: "FAILED", error: error.message });
      return;
    }
    log(`courier file ${file.id} failed (attempt ${file.attempts})`, error);
    if (file.attempts >= MAX_ATTEMPTS) await finish({ status: "FAILED", error: "Something went wrong in Followy while saving this file. Parcels saved so far are kept; upload the file again to add the rest." });
    // Otherwise it stays RUNNING and is picked up again once the heartbeat is stale.
  }
}

/** Any file → parcels. Claude finds the columns; Followy's own rules do it when Claude isn't available. */
export async function readCourierFile(
  ctx: Pick<BrandContext, "db">, name: string, bytes: Uint8Array,
  options: Parameters<typeof toParcels>[2], skips: Skips, progress: () => Promise<void> = async () => {}, log: (message: string, error: unknown) => void = () => {},
): Promise<{ parcels: Parcel[]; rows: number; readByAi: boolean }> {
  const type = isPdfOrImage(name, bytes);
  const claude = await loadClaude(ctx as BrandContext, log);
  let readByAi = false;
  let sheets: Sheet[];
  if (type) {
    const notNow = "PDFs and photos are read by AI, which isn't available right now. Upload the courier's Excel or CSV export instead, or try again later.";
    if (!claude) throw new CourierFileError(notNow);
    try {
      sheets = [await readDocument(claude, bytes, type, progress)];
      await claude.record(ctx.db, { files: 1 });
      readByAi = true;
    } catch (error) {
      await claude.record(ctx.db, { error: error instanceof AiUnavailable ? error : null });
      if (error instanceof AiUnavailable) throw new CourierFileError(error.unusable ? "This file could not be read well enough. Upload the courier's Excel or CSV export instead." : notNow);
      throw error;
    }
  } else {
    sheets = readSheets(name, bytes);
  }

  const parcels: Parcel[] = [];
  let rows = 0;
  let problem: CourierFileError | null = null;
  for (const sheet of sheets) {
    const guess = guessMapping(sheet, name);
    let mapping = guess;
    // An export with several tabs often has a cover page: only tabs with phone numbers count.
    try {
      if (claude && !type) {
        try {
          mapping = complete(await readMapping(claude, sheet, guess), guess);
          await claude.record(ctx.db, { files: 1 });
          readByAi = true;
        } catch (error) {
          if (!(error instanceof AiUnavailable)) throw error;
          await claude.record(ctx.db, { error });
        }
      }
      const found = toParcels(sheet, mapping, options, skips);
      rows += Math.max(0, sheet.rows.length - mapping.headerRow - 1);
      for (const p of found) parcels.push(p);
    } catch (error) {
      if (!(error instanceof CourierFileError)) throw error;
      problem ??= error;
    }
    await progress();
  }
  if (!parcels.length && problem) throw problem;
  return { parcels, rows, readByAi };
}

/** Columns with an unmistakable name that Claude left out are used after all. */
function complete(answer: Mapping, guess: Mapping): Mapping {
  const used = new Set(Object.values(answer.columns));
  const sure: Field[] = ["name", "address", "consignmentId", "trackingCode", "invoice", "collected", "status", "bookedAt", "decidedAt"];
  for (const f of FIELDS) {
    const col = guess.columns[f];
    if (sure.includes(f) && col !== undefined && answer.columns[f] === undefined && !used.has(col)) { answer.columns[f] = col; used.add(col); }
  }
  return answer;
}

/** Parcels a webhook named that a file has now brought in. */
async function clearInbox({ db }: BrandContext) {
  const inbox = await db.courierInbox.findMany({ select: { id: true, externalId: true }, take: 5000 });
  if (!inbox.length) return;
  const known = new Set((await db.order.findMany({ where: { consignmentId: { in: inbox.map((i) => i.externalId) } }, select: { consignmentId: true } })).map((o) => o.consignmentId));
  await db.courierInbox.deleteMany({ where: { id: { in: inbox.filter((i) => known.has(i.externalId)).map((i) => i.id) } } });
}
