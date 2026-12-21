"use server";
import { requestPasswordReset } from "@followy/auth";
import { normalizeEmail } from "@followy/db";

export type ForgotState = { sentTo?: string; error?: string };

export async function forgotPassword(_prev: ForgotState, form: FormData): Promise<ForgotState> {
  const email = normalizeEmail(String(form.get("email") ?? ""));
  if (!email) return { error: "Enter a valid email." };
  await requestPasswordReset(email);
  // Same answer whether or not the email has an account.
  return { sentTo: email };
}
