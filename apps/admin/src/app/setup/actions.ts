"use server";
import { redirect } from "next/navigation";
import { setOwnerPasswordWithToken } from "@followy/auth";
import { setSessionCookie } from "@/lib/session";

export async function setupPassword(_prev: string | null, form: FormData): Promise<string | null> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return "The two passwords don't match.";
  const r = await setOwnerPasswordWithToken(String(form.get("token") ?? ""), password);
  if (r.error || !r.token) return r.error ?? "Something went wrong.";
  await setSessionCookie(r.token);
  redirect("/");
}
