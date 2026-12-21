"use server";
import { redirect } from "next/navigation";
import { setPasswordWithLink } from "@followy/auth";
import { setSessionCookie } from "@/lib/session";

export async function resetPassword(_prev: string | null, form: FormData): Promise<string | null> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return "The two passwords don't match.";
  const r = await setPasswordWithLink(String(form.get("token") ?? ""), password);
  if (r.error || !r.session) return r.error ?? "Something went wrong.";
  await setSessionCookie(r.session);
  redirect("/");
}
