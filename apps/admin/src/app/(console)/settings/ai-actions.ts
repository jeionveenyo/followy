"use server";
import { revalidatePath } from "next/cache";
import { AI_MODELS, Claude } from "@followy/core/courier";
import { adminDb, encryptPlatformSecret } from "@followy/db";
import { requireOwner } from "@/lib/session";
import type { FormState } from "./actions";

/** Owner pastes the Claude API key. Saved only if Claude accepts it. */
export async function saveAiKey(_prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const pasted = String(form.get("apiKey") ?? "").trim();
  const model = AI_MODELS.find((m) => m.id === form.get("model"))?.id ?? AI_MODELS[0].id;
  if (pasted && !/^sk-ant-[\w-]{20,300}$/.test(pasted)) return { error: "A Claude API key starts with sk-ant-. Copy the whole key from the Claude Console." };
  const db = adminDb();
  const current = await db.aiSettings.findUnique({ where: { id: 1 } });
  if (!pasted && !current) return { error: "Paste the API key." };
  const apiKeyEnc = pasted ? encryptPlatformSecret(pasted) : current!.apiKeyEnc;
  const error = await new Claude({ apiKeyEnc, model }).test();
  if (error) return { error };
  const data = { apiKeyEnc, model, lastError: null, pausedUntil: null };
  await db.aiSettings.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
  revalidatePath("/settings");
  return { ok: "Connected. Waiting customer histories are being written now." };
}

export async function disconnectAi(): Promise<void> {
  await requireOwner();
  await adminDb().aiSettings.deleteMany({ where: { id: 1 } });
  revalidatePath("/settings");
}
