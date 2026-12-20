import { notFound } from "next/navigation";
import { vendorContext } from "@/lib/session";

/** For pages only brand admins may open (Agents, Reports, Billing, business settings). */
export async function adminContext(options: { allowSuspended?: boolean } = {}) {
  const ctx = await vendorContext(options);
  if (ctx.user.role !== "VENDOR_ADMIN") notFound();
  return ctx;
}
