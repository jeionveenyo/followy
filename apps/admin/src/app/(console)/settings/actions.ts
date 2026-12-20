"use server";
import { revalidatePath } from "next/cache";
import { changeOwnerPassword } from "@followy/auth";
import { adminDb } from "@followy/db";
import { requireOwner } from "@/lib/session";

export type FormState = { ok?: string; error?: string };

function int(form: FormData, key: string, min: number, max: number) {
  const n = Number(form.get(key));
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(key);
  return Math.round(n);
}

export async function saveSettings(_prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  let data;
  try {
    data = {
      baseFee: int(form, "baseFee", 0, 1_000_000),
      perAgentFee: int(form, "perAgentFee", 0, 1_000_000),
      trialDays: int(form, "trialDays", 0, 90),
      payDays: int(form, "payDays", 1, 60),
      suspendAfterDays: int(form, "suspendAfterDays", 0, 90),
      autoSuspend: form.get("autoSuspend") === "on",
      bankAccountName: String(form.get("bankAccountName") ?? "").trim() || null,
      bankAccountNumber: String(form.get("bankAccountNumber") ?? "").trim() || null,
      bankName: String(form.get("bankName") ?? "").trim() || null,
      bankBranch: String(form.get("bankBranch") ?? "").trim() || null,
      bankRouting: String(form.get("bankRouting") ?? "").trim() || null,
    };
  } catch {
    return { error: "Check the numbers: fees and days must be whole numbers in range." };
  }
  await adminDb().platformSettings.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
  revalidatePath("/settings");
  return { ok: "Settings saved. New prices apply to the next invoices." };
}

export async function changePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const next = String(form.get("next") ?? "");
  if (next !== String(form.get("confirm") ?? "")) return { error: "The new passwords don't match." };
  const error = await changeOwnerPassword(owner.id, String(form.get("current") ?? ""), next);
  return error ? { error } : { ok: "Password changed." };
}
