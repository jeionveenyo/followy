/**
 * Lead quality feedback for Meta ads (Conversions API for CRM).
 *
 * Followy is the CRM: every website signup is a lead, and the owner's actions
 * move it along. Meta uses these stages for the ad performance goal "Maximise
 * number of qualified leads":
 *
 *   signup on the website      → CompleteRegistration (website) + Lead (CRM)
 *   owner approves the brand   → QualifiedLead (CRM)
 *   first invoice is paid      → ConvertedLead (CRM)
 *   signup declined or deleted → DisqualifiedLead (CRM)
 *
 * Meta has no built-in "bad lead" event: stage names are free text, and it
 * learns from which leads do reach QualifiedLead. DisqualifiedLead must stay
 * out of the positive stages of the sales funnel in Events Manager.
 *
 * Events go through the MetaEvent table first, so nothing is lost when Meta can't be reached: the
 * hourly billing job retries. Nothing here ever fails the action behind it.
 */
import { createHash } from "node:crypto";
import { createVendorDb, decryptPlatformSecret, type AdLead, type MetaStage, type PrismaClient, type Vendor } from "@followy/db";
import { DAY } from "./rules.ts";

const GRAPH_URL = "https://graph.facebook.com/v27.0";
/** Meta refuses events older than 7 days. */
const MAX_AGE = 7 * DAY;
const BATCH = 200;

const EVENT_NAME: Record<MetaStage, string> = {
  SIGNUP: "CompleteRegistration",
  LEAD: "Lead",
  QUALIFIED: "QualifiedLead",
  CUSTOMER: "ConvertedLead",
  DISQUALIFIED: "DisqualifiedLead",
};

/** What this module needs from the database: the owner console's client or one vendor's. */
type MetaDb = Pick<PrismaClient, "metaSettings" | "metaEvent" | "adLead">;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Meta's cookies look like fb.1.1700000000000.AbC; anything else is dropped. */
function metaCookie(value: string | null | undefined): string | null {
  return value && value.length <= 500 && /^fb\.\d\.\d+\.[\w.-]+$/.test(value) ? value : null;
}

/** One event in the shape the Conversions API expects. */
export function metaPayload(
  event: { id: string; stage: MetaStage; eventTime: Date },
  lead: Pick<AdLead, "eventId" | "fbc" | "fbp" | "clientIp" | "userAgent">,
  contact: Pick<Vendor, "contactEmail" | "contactPhone">,
) {
  const website = event.stage === "SIGNUP";
  return {
    event_name: EVENT_NAME[event.stage],
    event_time: Math.floor(event.eventTime.getTime() / 1000),
    event_id: website ? lead.eventId : event.id,
    user_data: {
      em: [sha256(contact.contactEmail.trim().toLowerCase())],
      // Stored as 01XXXXXXXXX; Meta wants the country code, digits only.
      ...(contact.contactPhone && { ph: [sha256(`88${contact.contactPhone}`)] }),
      ...(lead.fbc && { fbc: lead.fbc }),
      ...(lead.fbp && { fbp: lead.fbp }),
      ...(website && lead.clientIp && { client_ip_address: lead.clientIp }),
      ...(website && lead.userAgent && { client_user_agent: lead.userAgent }),
    },
    ...(website
      ? { action_source: "website", event_source_url: `${process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3000"}/signup/thanks` }
      : { action_source: "system_generated", custom_data: { event_source: "crm", lead_event_source: "Followy" } }),
  };
}

async function post(datasetId: string, token: string, data: object[]): Promise<string | null> {
  try {
    const res = await fetch(`${process.env.META_GRAPH_URL || GRAPH_URL}/${datasetId}/events`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ data }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return null;
    const body = (await res.json().catch(() => null)) as { error?: { message?: string; error_user_msg?: string } } | null;
    return (body?.error?.error_user_msg || body?.error?.message || `Meta answered ${res.status}`).slice(0, 300);
  } catch (err) {
    return `Could not reach Meta: ${err instanceof Error ? err.message : String(err)}`.slice(0, 300);
  }
}

/** Save a website signup as a lead and queue its first events. Call sendMetaEvents afterwards. */
export async function recordAdLead(
  vendorId: string,
  lead: { eventId: string; fbc?: string | null; fbp?: string | null; clientIp?: string | null; userAgent?: string | null },
): Promise<void> {
  try {
    const db = createVendorDb(vendorId);
    await db.adLead.create({
      data: {
        vendorId,
        eventId: lead.eventId,
        fbc: metaCookie(lead.fbc),
        fbp: metaCookie(lead.fbp),
        clientIp: lead.clientIp?.slice(0, 45) || null,
        userAgent: lead.userAgent?.slice(0, 500) || null,
      },
    });
    await db.metaEvent.createMany({ data: [{ vendorId, stage: "SIGNUP" }, { vendorId, stage: "LEAD" }] });
  } catch (err) {
    console.error("[meta] Could not save the lead:", err);
  }
}

/** A lead reached a new stage. Does nothing for brands that didn't sign up on the website. */
export async function reportStage(db: PrismaClient, vendorId: string, stage: MetaStage, now = new Date()): Promise<void> {
  try {
    if (!(await db.adLead.findUnique({ where: { vendorId } }))) return;
    // Each stage is reported once, however many invoices are paid.
    await db.metaEvent.createMany({ data: [{ vendorId, stage, eventTime: now }], skipDuplicates: true });
    await sendMetaEvents(db, vendorId);
  } catch (err) {
    console.error(`[meta] Could not report ${stage}:`, err);
  }
}

/**
 * Send everything still queued for a brand that is about to be deleted, since
 * its events are deleted with it. Returns Meta's error if something could not
 * be sent, or null when nothing is left to send.
 */
export async function flushMetaEvents(db: PrismaClient, vendorId: string): Promise<string | null> {
  if (!(await db.metaSettings.findUnique({ where: { id: 1 } }))) return null;
  await sendMetaEvents(db, vendorId);
  const left = await db.metaEvent.findFirst({ where: { vendorId, sentAt: null, eventTime: { gte: new Date(Date.now() - MAX_AGE) } } });
  return left ? (left.lastError ?? "The report could not be sent.") : null;
}

/** Send queued events, for one brand or for all of them. Never throws. */
export async function sendMetaEvents(client: MetaDb | ReturnType<typeof createVendorDb>, vendorId?: string): Promise<{ sent: number; failed: number }> {
  const db = client as MetaDb;
  const result = { sent: 0, failed: 0 };
  try {
    const cutoff = new Date(Date.now() - MAX_AGE);
    // The visitor's IP and browser are only kept while the signup event can still be sent.
    await db.adLead.updateMany({
      where: { createdAt: { lt: cutoff }, OR: [{ clientIp: { not: null } }, { userAgent: { not: null } }] },
      data: { clientIp: null, userAgent: null },
    });
    const settings = await db.metaSettings.findUnique({ where: { id: 1 } });
    if (!settings) return result;
    const token = decryptPlatformSecret(settings.accessTokenEnc);
    const events = await db.metaEvent.findMany({
      where: { sentAt: null, eventTime: { gte: cutoff }, ...(vendorId && { vendorId }) },
      include: { vendor: { include: { adLead: true } } },
      orderBy: { eventTime: "asc" },
      take: BATCH,
    });
    // One request each: Meta rejects a whole batch when one event in it is bad.
    for (const e of events) {
      if (!e.vendor.adLead) continue;
      const error = await post(settings.datasetId, token, [metaPayload(e, e.vendor.adLead, e.vendor)]);
      await db.metaEvent.updateMany({
        where: { id: e.id },
        data: { attempts: { increment: 1 }, lastError: error, ...(!error && { sentAt: new Date() }) },
      });
      if (error) {
        result.failed++;
        console.error(`[meta] ${EVENT_NAME[e.stage]} not accepted: ${error}`);
        continue;
      }
      result.sent++;
      if (e.stage === "SIGNUP") await db.adLead.updateMany({ where: { vendorId: e.vendorId }, data: { clientIp: null, userAgent: null } });
    }
  } catch (err) {
    console.error("[meta] Sending events failed:", err);
  }
  return result;
}

/**
 * Check a dataset ID and token by sending one event under its own name, so it
 * never counts as a lead. Returns an error message, or null when Meta accepts it.
 */
export async function testMetaConnection(datasetId: string, token: string): Promise<string | null> {
  return post(datasetId, token, [{
    event_name: "FollowyConnectionTest",
    event_time: Math.floor(Date.now() / 1000),
    action_source: "system_generated",
    user_data: { em: [sha256("connection-test@followy.veenyo.com")] },
    custom_data: { event_source: "crm", lead_event_source: "Followy" },
  }]);
}

/** Connection and lead counts for the owner console. */
export async function metaStatus(db: PrismaClient) {
  const settings = await db.metaSettings.findUnique({ where: { id: 1 } });
  const sent = await db.metaEvent.groupBy({ by: ["stage"], where: { sentAt: { not: null } }, _count: true });
  const waiting = { sentAt: null, eventTime: { gte: new Date(Date.now() - MAX_AGE) } };
  const lastFailure = await db.metaEvent.findFirst({ where: { ...waiting, lastError: { not: null } }, orderBy: { eventTime: "desc" } });
  const count = (stage: MetaStage) => sent.find((s) => s.stage === stage)?._count ?? 0;
  return {
    datasetId: settings?.datasetId ?? null,
    connected: !!settings,
    leads: count("LEAD"),
    qualified: count("QUALIFIED"),
    customers: count("CUSTOMER"),
    disqualified: count("DISQUALIFIED"),
    waiting: await db.metaEvent.count({ where: waiting }),
    lastError: lastFailure?.lastError ?? null,
  };
}
