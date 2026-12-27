/** Couriers call this address when a parcel changes (Courier data → Webhook address). No sign-in: the secret in the address is the key. */
import { receiveCourierWebhook } from "@followy/core/courier";

const MAX_BODY = 50_000;

export async function POST(request: Request, { params }: { params: Promise<{ vendorId: string; secret: string }> }) {
  const { vendorId, secret } = await params;
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return new Response(null, { status: 413 });
  const raw = await request.text();
  let body: unknown = null;
  try {
    body = raw.length <= MAX_BODY ? JSON.parse(raw) : null;
  } catch {
    body = null;
  }
  const reply = await receiveCourierWebhook(vendorId, secret, body);
  return Response.json({ status: reply.status < 400 ? "success" : "error" }, reply);
}
