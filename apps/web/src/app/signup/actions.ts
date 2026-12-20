"use server";
import { redirect } from "next/navigation";
import { hashPassword } from "@followy/auth";
import { createVendorWorkspace } from "@followy/core";
import { baseClient, normalizeEmail, normalizePhone } from "@followy/db";

export async function signUp(_prev: string | null, form: FormData): Promise<string | null> {
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const brandName = text("brandName");
  const adminName = text("adminName");
  const email = normalizeEmail(text("email"));
  const phone = text("phone") ? normalizePhone(text("phone")) : null;
  const password = text("password");

  if (!brandName || !adminName) return "Enter your brand name and your name.";
  if (!email) return "Enter a valid email.";
  if (text("phone") && !phone) return "Enter a valid Bangladeshi mobile number.";
  if (password.length < 8) return "Use a password of at least 8 characters.";
  if (form.get("terms") !== "on") return "Please accept the terms to continue.";

  const db = baseClient("vendor");
  const [taken] = await db.$queryRaw<{ id: string }[]>`SELECT id FROM auth_find_user(${email})`;
  if (taken) return "This email already has a Followy account. Log in instead.";

  const settings = await db.platformSettings.findUnique({ where: { id: 1 } });
  await createVendorWorkspace({
    brandName,
    adminName,
    email,
    phone,
    passwordHash: await hashPassword(password),
    trialDays: settings?.trialDays ?? 7,
  });

  redirect(`${process.env.NEXT_PUBLIC_VENDOR_URL}/login?welcome=1`);
}
