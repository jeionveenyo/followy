"use server";
import { redirect } from "next/navigation";
import { signInOwner } from "@followy/auth";
import { setSessionCookie } from "@/lib/session";

export async function signIn(_prev: string | null, form: FormData): Promise<string | null> {
  const token = await signInOwner(String(form.get("email") ?? ""), String(form.get("password") ?? ""));
  if (!token) return "Wrong email or password.";
  await setSessionCookie(token);
  redirect("/");
}
