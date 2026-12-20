"use server";
import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hashPassword } from "@followy/auth";
import { DAY, DEFAULT_COURIERS, DEFAULT_PRIORITY_LEVELS, getSettings, resumeVendor, approveVendor as approveVendorCore } from "@followy/core";
import { adminDb, createWrappedDataKey, type VendorStatus } from "@followy/db";
import { requireOwner } from "@/lib/session";

export type AddVendorState = { error?: string; done?: { vendorId: string; name: string; email: string; password: string } };

function tempPassword() {
  return randomBytes(9).toString("base64url");
}

/** Owner gives a brand access. The vendor admin gets a temporary password shown once. */
export async function addVendor(_prev: AddVendorState, form: FormData): Promise<AddVendorState> {
  await requireOwner();
  const db = adminDb();
  const name = String(form.get("name") ?? "").trim();
  const adminName = String(form.get("adminName") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const phone = String(form.get("phone") ?? "").trim() || null;
  const trialDaysRaw = Number(form.get("trialDays"));
  if (!name || !adminName) return { error: "Enter the brand name and the admin's name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email." };
  const [{ taken }] = await db.$queryRaw<{ taken: boolean }[]>`SELECT admin_email_taken(${email}) AS taken`;
  if (taken) return { error: "This email already has a Followy login." };
  const settings = await getSettings(db);
  const trialDays = Number.isFinite(trialDaysRaw) && trialDaysRaw >= 0 && trialDaysRaw <= 90 ? Math.round(trialDaysRaw) : settings.trialDays;

  const vendorId = randomUUID().replace(/-/g, "").slice(0, 25);
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "brand"}-${vendorId.slice(-5)}`;
  const password = tempPassword();
  const trialEnds = new Date(Date.now() + trialDays * DAY);
  await db.$executeRaw`SELECT admin_create_vendor(
    ${vendorId}, ${name}, ${slug}, ${email}, ${phone}, ${createWrappedDataKey()},
    ${trialEnds}::timestamp, ${adminName}, ${email}, ${await hashPassword(password)},
    ${JSON.stringify(DEFAULT_PRIORITY_LEVELS)}::jsonb, ${JSON.stringify(DEFAULT_COURIERS)}::jsonb)`;
  revalidatePath("/vendors");
  revalidatePath("/");
  return { done: { vendorId, name, email, password } };
}

export async function setVendorStatus(vendorId: string, status: VendorStatus) {
  await requireOwner();
  if (status === "ACTIVE") await resumeVendor(adminDb(), vendorId);
  else await adminDb().vendor.update({ where: { id: vendorId }, data: { status } });
  revalidatePath(`/vendors/${vendorId}`);
  revalidatePath("/vendors");
}

export async function extendTrial(vendorId: string, days: number) {
  await requireOwner();
  const db = adminDb();
  const v = await db.vendor.findUniqueOrThrow({ where: { id: vendorId } });
  const invoices = await db.invoice.count({ where: { vendorId } });
  if (invoices > 0) return "This vendor already has invoices, so the trial can't be extended.";
  const base = v.trialEndsAt && v.trialEndsAt > new Date() ? v.trialEndsAt : new Date();
  await db.vendor.update({ where: { id: vendorId }, data: { trialEndsAt: new Date(base.getTime() + days * DAY), status: "TRIAL" } });
  revalidatePath(`/vendors/${vendorId}`);
  return null;
}

export async function resetVendorPassword(vendorId: string): Promise<{ email: string; password: string } | null> {
  await requireOwner();
  const password = tempPassword();
  const [{ email }] = await adminDb().$queryRaw<{ email: string | null }[]>`SELECT admin_reset_vendor_admin_password(${vendorId}, ${await hashPassword(password)}) AS email`;
  return email ? { email, password } : null;
}

/** Removes the vendor and all its data for good. The brand name must be typed to confirm. */
export async function deleteVendor(vendorId: string, confirmName: string) {
  await requireOwner();
  const db = adminDb();
  const v = await db.vendor.findUniqueOrThrow({ where: { id: vendorId } });
  if (confirmName.trim() !== v.name) return "The name you typed doesn't match.";
  await db.vendor.delete({ where: { id: vendorId } });
  revalidatePath("/vendors");
  redirect("/vendors");
}

/** Approve a website signup. The vendor's free trial starts now. */
export async function approveVendor(vendorId: string) {
  await requireOwner();
  await approveVendorCore(adminDb(), vendorId);
  revalidatePath(`/vendors/${vendorId}`);
  revalidatePath("/vendors");
  revalidatePath("/");
}

/** Decline a website signup: the sign-up and its login are removed. */
export async function declineVendor(vendorId: string) {
  await requireOwner();
  const db = adminDb();
  const v = await db.vendor.findUniqueOrThrow({ where: { id: vendorId } });
  if (v.status !== "PENDING") return "Only sign-ups waiting for approval can be declined.";
  await db.vendor.delete({ where: { id: vendorId } });
  revalidatePath("/vendors");
  revalidatePath("/");
  redirect("/vendors");
}
