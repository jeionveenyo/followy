"use server";
import { redirect } from "next/navigation";
import { signInVendorUser } from "@followy/auth";
import { setSessionCookie } from "@/lib/session";

export async function signIn(_prev: string | null, form: FormData): Promise<string | null> {
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  const token = await signInVendorUser(email, password);
  if (!token) return "Wrong email or password.";
  await setSessionCookie(token);
  redirect("/");
}
