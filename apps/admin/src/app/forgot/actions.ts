"use server";
import { requestOwnerPasswordReset } from "@followy/auth";

export type ForgotState = { sent?: boolean; error?: string };

export async function forgotPassword(_prev: ForgotState, form: FormData): Promise<ForgotState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email." };
  await requestOwnerPasswordReset(email);
  return { sent: true };
}
