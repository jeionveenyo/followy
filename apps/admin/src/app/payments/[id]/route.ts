import { getOwner } from "@followy/auth";
import { adminDb } from "@followy/db";
import { readSessionToken } from "@/lib/session";

/** Payment screenshot, for the owner only. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const owner = await getOwner(await readSessionToken());
  if (!owner) return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const sub = await adminDb().paymentSubmission.findUnique({ where: { id }, select: { screenshot: true, screenshotType: true } });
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
