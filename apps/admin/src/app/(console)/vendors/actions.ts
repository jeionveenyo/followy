"use server";
import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hashPassword } from "@followy/auth";
import { DAY, DEFAULT_COURIERS, DEFAULT_PRIORITY_LEVELS, getSettings, approveVendor as approveVendorCore, declineVendor as declineVendorCore, holdVendor as holdVendorCore, removeVendor, resumeVendor as resumeVendorCore } from "@followy/core";
import { adminDb, createWrappedDataKey, normalizePhone } from "@followy/db";
import { logVendorEvent } from "@/lib/activity";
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
  const phoneRaw = String(form.get("phone") ?? "").trim();
  const phone = normalizePhone(phoneRaw);
  const trialDaysRaw = Number(form.get("trialDays"));
  if (!name || !adminName) return { error: "Enter the brand name and the admin's name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email." };
  if (!phoneRaw) return { error: "Enter the mobile number." };
  if (!phone) return { error: "Enter a valid Bangladeshi mobile number." };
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

/** Pause a brand: its team sees an "on hold" page until the owner turns access back on. */
export async function holdVendor(vendorId: string) {
  await requireOwner();
  await holdVendorCore(adminDb(), vendorId);
  await logVendorEvent(vendorId, "owner_held");
  revalidatePath(`/vendors/${vendorId}`);
  revalidatePath("/vendors");
}

/** Turn a held or suspended brand back on. */
export async function resumeVendor(vendorId: string) {
  await requireOwner();
  await resumeVendorCore(adminDb(), vendorId);
  await logVendorEvent(vendorId, "owner_resumed");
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
  await logVendorEvent(vendorId, "owner_trial_extended", `${days} days`);
  revalidatePath(`/vendors/${vendorId}`);
  return null;
}

export async function resetVendorPassword(vendorId: string): Promise<{ email: string; password: string } | null> {
  await requireOwner();
  const password = tempPassword();
  const [{ email }] = await adminDb().$queryRaw<{ email: string | null }[]>`SELECT admin_reset_vendor_admin_password(${vendorId}, ${await hashPassword(password)}) AS email`;
  if (email) await logVendorEvent(vendorId, "owner_password_reset", email);
  revalidatePath(`/vendors/${vendorId}`);
  return email ? { email, password } : null;
}

export type DeleteVendorResult = { error: string; metaFailed?: boolean };

/**
 * Removes the vendor and all its data for good. The brand name must be typed to
 * confirm, except for sign-ups that were never approved. `skipMeta` deletes even
 * though Meta could not be told about the lead.
 */
export async function deleteVendor(vendorId: string, confirmName: string, skipMeta = false): Promise<DeleteVendorResult> {
  await requireOwner();
  const db = adminDb();
  const v = await db.vendor.findUniqueOrThrow({ where: { id: vendorId } });
  const signup = v.status === "PENDING" || v.status === "REJECTED";
  if (!signup && confirmName.trim() !== v.name) return { error: "The name you typed doesn't match." };
  const metaError = await removeVendor(db, vendorId, skipMeta);
  if (metaError) return { error: `Nothing was deleted, because Meta could not be told about this lead: ${metaError}`, metaFailed: true };
  revalidatePath("/vendors");
  revalidatePath("/");
  redirect("/vendors");
}

/** Approve a website signup. The vendor's free trial starts now. */
export async function approveVendor(vendorId: string) {
  await requireOwner();
  await approveVendorCore(adminDb(), vendorId);
  await logVendorEvent(vendorId, "owner_approved");
  revalidatePath(`/vendors/${vendorId}`);
  revalidatePath("/vendors");
  revalidatePath("/");
}

/** Decline a website signup. It stays in the list as rejected. */
export async function declineVendor(vendorId: string) {
  await requireOwner();
  const db = adminDb();
  const v = await db.vendor.findUniqueOrThrow({ where: { id: vendorId } });
  if (v.status !== "PENDING") return "Only sign-ups waiting for approval can be declined.";
  await declineVendorCore(db, vendorId);
  await logVendorEvent(vendorId, "owner_declined");
  revalidatePath(`/vendors/${vendorId}`);
  revalidatePath("/vendors");
  revalidatePath("/");
  return null;
}

export type EditVendorState = { error?: string; saved?: boolean };

/** Owner edits the brand's account details (name, contact email and phone). */
export async function updateVendorDetails(vendorId: string, _prev: EditVendorState, form: FormData): Promise<EditVendorState> {
  await requireOwner();
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("contactEmail") ?? "").trim().toLowerCase();
  const phoneRaw = String(form.get("contactPhone") ?? "").trim();
  const phone = normalizePhone(phoneRaw);
  if (!name) return { error: "Enter the brand name." };
  if (name.length > 80) return { error: "Keep the brand name under 80 characters." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid contact email." };
  if (!phoneRaw) return { error: "Enter the mobile number." };
  if (!phone) return { error: "Enter a valid Bangladeshi mobile number." };
  const db = adminDb();
  const before = await db.vendor.findUniqueOrThrow({ where: { id: vendorId } });
  await db.vendor.update({ where: { id: vendorId }, data: { name, contactEmail: email, contactPhone: phone, ...(email !== before.contactEmail && { contactVerifiedAt: null }) } });
  const changed = [before.name !== name && "name", before.contactEmail !== email && "email", (before.contactPhone ?? null) !== phone && "phone"].filter(Boolean);
  if (changed.length) await logVendorEvent(vendorId, "owner_details_edited", changed.join(", "));
  revalidatePath(`/vendors/${vendorId}`);
  revalidatePath("/vendors");
  return { saved: true };
}
