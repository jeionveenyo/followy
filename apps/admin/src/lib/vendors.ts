/** Vendor list with counts only. Never customer data. */
import { adminDb } from "@followy/db";
import { requireOwner } from "@/lib/session";

type Usage = { vendorId: string; customerCount: number; agentCount: number };

export async function listVendorsWithUsage() {
  await requireOwner();
  const db = adminDb();
  const [vendors, usage, settings] = await Promise.all([
    db.vendor.findMany({ orderBy: { createdAt: "desc" }, include: { invoices: { orderBy: { periodStart: "desc" }, take: 1 } } }),
    db.$queryRaw<Usage[]>`SELECT * FROM vendor_usage`,
    db.platformSettings.findUnique({ where: { id: 1 } }),
  ]);
  const byId = new Map(usage.map((u) => [u.vendorId, u]));
  const base = settings?.baseFee ?? 1000;
  const per = settings?.perAgentFee ?? 200;

  return vendors.map((v) => {
    const u = byId.get(v.id) ?? { customerCount: 0, agentCount: 0 };
    return {
      id: v.id,
      name: v.name,
      contactEmail: v.contactEmail,
      contactPhone: v.contactPhone,
      status: v.status,
      trialEndsAt: v.trialEndsAt,
      createdAt: v.createdAt,
      customerCount: u.customerCount,
      agentCount: u.agentCount,
      monthlyFee: base + per * u.agentCount,
      lastInvoice: v.invoices[0] ?? null,
    };
  });
}

export type VendorRow = Awaited<ReturnType<typeof listVendorsWithUsage>>[number];
