/**
 * Owner console session. The owner console can only reach vendor and billing
 * tables: its database role has no rights on customer data at all.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getOwner, SESSION_DAYS } from "@followy/auth";

export const SESSION_COOKIE = "followy_owner";

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function readSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export const requireOwner = cache(async () => {
  const owner = await getOwner(await readSessionToken());
  if (!owner) redirect("/login");
  return owner;
});
