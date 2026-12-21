"use server";
import { confirmEmailCode, sendVerifyCode } from "@followy/auth";
import { requireUser } from "@/lib/session";

/** The signed-in user confirms their own email; the email argument is ignored. */
export async function confirmMyEmail(_email: string, code: string): Promise<string | null> {
  const user = await requireUser();
  return confirmEmailCode(user.email, code);
}

export async function resendMyCode(): Promise<string | null> {
  const user = await requireUser();
  const r = await sendVerifyCode(user.email);
  return r.sent ? null : r.error;
}
