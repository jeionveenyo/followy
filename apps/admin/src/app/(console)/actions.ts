"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signOutOwner } from "@followy/auth";
import { readSessionToken, SESSION_COOKIE } from "@/lib/session";

export async function signOut() {
  await signOutOwner(await readSessionToken());
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
