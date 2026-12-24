"use server";
import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { confirmEmailCode, hashPassword, sendVerifyCode } from "@followy/auth";
import { createVendorWorkspace, recordAdLead, sendMetaEvents } from "@followy/core";
import { baseClient, createVendorDb, normalizeBusinessLink, normalizeEmail, normalizePhone } from "@followy/db";

export async function signUp(_prev: string | null, form: FormData): Promise<string | null> {
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const brandName = text("brandName");
  const adminName = text("adminName");
  const email = normalizeEmail(text("email"));
  const phone = normalizePhone(text("phone"));
  const website = normalizeBusinessLink(text("website"));
  const password = text("password");

  if (!brandName || !adminName) return "Enter your brand name and your name.";
  if (!email) return "Enter a valid email.";
  if (!text("phone")) return "Enter your mobile number.";
  if (!phone) return "Enter a valid Bangladeshi mobile number.";
  if (!text("website")) return "Enter your Facebook page or website link.";
  if (!website) return "Enter the full link to your Facebook page or website, like facebook.com/yourbrand.";
  if (password.length < 8) return "Use a password of at least 8 characters.";
  if (form.get("terms") !== "on") return "Please accept the terms to continue.";

  const db = baseClient("vendor");
  const [taken] = await db.$queryRaw<{ id: string }[]>`SELECT id FROM auth_find_user(${email})`;
  if (taken) return "This email already has a Followy account. Log in instead.";

  const settings = await db.platformSettings.findUnique({ where: { id: 1 } });
  const { vendor } = await createVendorWorkspace({
    brandName,
    adminName,
    email,
    phone,
    website,
    passwordHash: await hashPassword(password),
    trialDays: settings?.trialDays ?? 7,
    pending: true,
  });

  // Tell Meta about the signup, so the ads can learn which leads turn out well.
  const jar = await cookies();
  const head = await headers();
  const signupId = randomUUID();
  await recordAdLead(vendor.id, {
    eventId: signupId,
    fbc: jar.get("_fbc")?.value,
    fbp: jar.get("_fbp")?.value,
    // Caddy sets X-Forwarded-For to the visitor's address.
    clientIp: head.get("x-forwarded-for")?.split(",")[0]?.trim(),
    userAgent: head.get("user-agent"),
  });
  after(async () => { await sendMetaEvents(createVendorDb(vendor.id)); });

  // Email a 6-digit code to confirm the address. If email isn't set up, the
  // thank-you page simply skips the code step.
  const sent = await sendVerifyCode(email);
  // Handed over in a cookie, not the URL: the Meta pixel reports page URLs.
  jar.set("followy_signup", JSON.stringify({ id: signupId, email: sent.sent ? email : null }), {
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
