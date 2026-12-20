import { notFound } from "next/navigation";
import { vendorContext } from "@/lib/session";

/** For pages only brand admins may open (Agents, Reports, Billing, Settings). */
export async function adminContext() {
  const ctx = await vendorContext();
  if (ctx.user.role !== "VENDOR_ADMIN") notFound();
  return ctx;
}
