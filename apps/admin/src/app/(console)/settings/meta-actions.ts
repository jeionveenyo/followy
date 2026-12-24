"use server";
import { revalidatePath } from "next/cache";
import { sendMetaEvents, testMetaConnection } from "@followy/core";
import { adminDb, decryptPlatformSecret, encryptPlatformSecret } from "@followy/db";
import { requireOwner } from "@/lib/session";
import type { FormState } from "./actions";

/** Owner pastes the Conversions API token from Events Manager. Saved only if Meta accepts it. */
export async function saveMetaConnection(_prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const datasetId = String(form.get("datasetId") ?? "").trim();
  const pasted = String(form.get("accessToken") ?? "").trim();
  if (!/^\d{10,20}$/.test(datasetId)) return { error: "The dataset ID is a long number. Copy it from Events Manager." };
  const db = adminDb();
  const current = await db.metaSettings.findUnique({ where: { id: 1 } });
  if (!pasted && !current) return { error: "Paste the access token too." };
  const token = pasted || decryptPlatformSecret(current!.accessTokenEnc);
  const error = await testMetaConnection(datasetId, token);
  if (error) return { error: `Meta did not accept this: ${error}` };
  const data = { datasetId, accessTokenEnc: encryptPlatformSecret(token) };
  await db.metaSettings.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
  const { sent } = await sendMetaEvents(db);
  revalidatePath("/settings");
  return { ok: `Connected. Meta accepted a test event${sent ? ` and ${sent} waiting lead event${sent === 1 ? "" : "s"}` : ""}.` };
}

export async function disconnectMeta(): Promise<void> {
  await requireOwner();
  await adminDb().metaSettings.deleteMany({ where: { id: 1 } });
  revalidatePath("/settings");
}
