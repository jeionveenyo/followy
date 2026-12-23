"use server";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { confirmEmailCode, hashPassword, sendVerifyCode } from "@followy/auth";
import { createVendorWorkspace } from "@followy/core";
import { baseClient, normalizeEmail, normalizePhone } from "@followy/db";

export async function signUp(_prev: string | null, form: FormData): Promise<string | null> {
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const brandName = text("brandName");
  const adminName = text("adminName");
  const email = normalizeEmail(text("email"));
  const phone = normalizePhone(text("phone"));
  const password = text("password");

  if (!brandName || !adminName) return "Enter your brand name and your name.";
  if (!email) return "Enter a valid email.";
  if (!text("phone")) return "Enter your mobile number.";
  if (!phone) return "Enter a valid Bangladeshi mobile number.";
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
    pending: true,
  });

  // Email a 6-digit code to confirm the address. If email isn't set up, the
  // thank-you page simply skips the code step.
  const sent = await sendVerifyCode(email);
  // Handed over in a cookie, not the URL: the Meta pixel reports page URLs.
  (await cookies()).set("followy_signup", JSON.stringify({ id: randomUUID(), email: sent.sent ? email : null }), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/signup", maxAge: 60 * 60,
  });
  redirect("/signup/thanks");
}

/** Thank-you page: check the code. Returns an error message, or null when confirmed. */
export async function confirmSignupEmail(email: string, code: string): Promise<string | null> {
  return confirmEmailCode(normalizeEmail(email) ?? "", code);
}

export async function resendSignupCode(email: string): Promise<string | null> {
  const r = await sendVerifyCode(normalizeEmail(email) ?? "");
  return r.sent ? null : r.error;
}
