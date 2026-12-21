"use server";
import { revalidatePath } from "next/cache";
import { hashPassword, verifyPassword } from "@followy/auth";
import { normalizePhone } from "@followy/db";
import { adminContext } from "@/lib/require-admin";
import { vendorContext } from "@/lib/session";

export type FormState = { ok?: string; error?: string };

export async function changeMyPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const { db, user } = await vendorContext({ allowSuspended: true });
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (next.length < 8) return { error: "Use at least 8 characters." };
  if (next !== String(form.get("confirm") ?? "")) return { error: "The new passwords don't match." };
  const me = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(current, me.passwordHash))) return { error: "Your current password is wrong." };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: "password_changed" } });
  return { ok: "Password changed." };
}

export async function saveBrand(_prev: FormState, form: FormData): Promise<FormState> {
  const { db, vendor, user } = await adminContext();
  const name = String(form.get("name") ?? "").trim();
  const contactEmail = String(form.get("contactEmail") ?? "").trim().toLowerCase();
  const phoneRaw = String(form.get("contactPhone") ?? "").trim();
  if (!name) return { error: "Enter the brand name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) return { error: "Enter a valid email." };
  const contactPhone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !contactPhone) return { error: "Enter a valid Bangladeshi mobile number." };
  await db.vendor.update({ where: { id: vendor.id }, data: { name: name.slice(0, 80), contactEmail, contactPhone, ...(contactEmail !== vendor.contactEmail && { contactVerifiedAt: null }) } });
  await db.vendorProfile.upsert({
    where: { vendorId: vendor.id },
    update: { address: String(form.get("address") ?? "").trim() || null, website: String(form.get("website") ?? "").trim() || null },
    create: { vendorId: vendor.id, address: String(form.get("address") ?? "").trim() || null, website: String(form.get("website") ?? "").trim() || null },
  });
  await db.auditLog.create({ data: { vendorId: vendor.id, userId: user.id, action: "brand_updated" } });
  revalidatePath("/", "layout");
  return { ok: "Brand details saved." };
}
