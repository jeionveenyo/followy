import { can } from "@followy/auth";
import { PERMISSIONS, customerLabel } from "@followy/core";
import { customerScope, vendorContext } from "@/lib/session";

const dhakaDay = (d: Date) => new Date(d.getTime() + 6 * 3600_000).toISOString().slice(0, 10);

function cell(v: unknown) {
  const s = v == null ? "" : v instanceof Date ? dhakaDay(v) : String(v);
  // Quote everything; neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Customer list as CSV (Excel opens it). Brand admins, or agents with Export access. */
export async function GET() {
  const { db, user, key } = await vendorContext();
  if (user.role !== "VENDOR_ADMIN" && !can(user, PERMISSIONS.export)) return new Response("Not allowed", { status: 403 });
  const rows = await db.customer.findMany({ where: customerScope(user), orderBy: { number: "asc" }, include: { priorityLevel: true } });
  const head = ["ID", "Name", "Phone", "Email", "Address", "Division", "District", "Priority Level", "Total orders", "Delivered", "Returned", "Cancelled", "Ordered amount", "Delivered amount", "First purchase", "Onboarded to Followy", "Last purchase", "Next follow-up"];
  const lines = [head.map(cell).join(",")];
  for (const c of rows) {
    lines.push([
      customerLabel(c.number), key.decrypt(c.nameEnc), key.decrypt(c.phoneEnc), key.decrypt(c.emailEnc), key.decrypt(c.addressEnc),
      c.division, c.district, c.priorityLevel?.name, c.totalOrders, c.deliveredOrders, c.returnedOrders, c.cancelledOrders,
      c.orderedAmount, c.deliveredAmount, c.firstPurchaseAt, c.createdAt, c.lastPurchaseAt, c.nextFollowUpAt,
    ].map(cell).join(","));
  }
  await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: "customers_exported", detail: `${rows.length} customers` } });
  const date = dhakaDay(new Date());
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="followy-customers-${date}.csv"`, "Cache-Control": "no-store" },
  });
}
