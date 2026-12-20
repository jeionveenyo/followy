import { vendorContext } from "@/lib/session";

/** A payment screenshot the brand sent, for its own admins only (RLS keeps other brands out). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { db, user } = await vendorContext({ allowSuspended: true });
  if (user.role !== "VENDOR_ADMIN") return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const sub = await db.paymentSubmission.findUnique({ where: { id }, select: { screenshot: true, screenshotType: true } });
  if (!sub) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(sub.screenshot), {
    headers: {
      "Content-Type": sub.screenshotType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
    },
  });
}
