import { can } from "@followy/auth";
import { PERMISSIONS } from "@followy/core";
import { Card, CardTitle, Chip, PageHeader, TableBox, buttonClass, dateTime } from "@followy/ui";
import { BrandForm, PasswordForm } from "@/components/settings-forms";
import { vendorContext } from "@/lib/session";

export const metadata = { title: "Settings" };

const ACTION_LABEL: Record<string, string> = {
  signed_in: "Signed in", customers_exported: "Exported customers", customer_created: "Added a customer", customer_merged: "Merged a customer",
  customer_updated: "Updated a customer", customers_assigned: "Assigned customers", agent_added: "Added an agent", agent_access_changed: "Changed agent access",
  agent_activated: "Turned an agent on", agent_paused: "Paused an agent", agent_password_reset: "Reset an agent's password", password_changed: "Changed password",
  brand_updated: "Edited business profile", customer_deleted: "Deleted a customer",
};

export default async function SettingsPage() {
  const { db, user, vendor } = await vendorContext({ allowSuspended: true });
  const isAdmin = user.role === "VENDOR_ADMIN";
  const canExport = isAdmin || can(user, PERMISSIONS.export);

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="My account" subtitle="Change your password." />
        <PasswordForm email={user.email} />
        {canExport && <Card className="flex flex-wrap items-center justify-between gap-3"><CardTitle>Export my customers</CardTitle><a href="/export/customers" className={buttonClass("secondary")}>Download CSV (Excel)</a></Card>}
      </>
    );
  }

  const [profile, levels, couriers, log, users] = await Promise.all([
    db.vendorProfile.findUnique({ where: { vendorId: vendor.id } }),
    db.priorityLevel.findMany({ orderBy: { sortOrder: "asc" } }),
    db.courier.findMany({ orderBy: { name: "asc" } }),
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    db.user.findMany({ select: { id: true, name: true } }),
  ]);
  const who = new Map(users.map((u) => [u.id, u.name]));

  return (
    <>
      <PageHeader title="Settings" subtitle="Business profile, your account, data export and the access log." />
      <BrandForm brand={{ name: vendor.name, contactEmail: vendor.contactEmail, contactPhone: vendor.contactPhone, address: profile?.address ?? null, website: profile?.website ?? null }} />
      <PasswordForm email={user.email} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <CardTitle>Priority Levels</CardTitle>
          <div className="flex flex-wrap gap-2">{levels.map((l) => <Chip key={l.id} style={{ bg: `${l.color}22`, fg: l.color }}>{l.name}</Chip>)}</div>
          <CardTitle className="mt-2">Couriers</CardTitle>
          <div className="flex flex-wrap gap-2">{couriers.map((c) => <Chip key={c.id}>{c.name}</Chip>)}</div>
        </Card>
        <Card className="flex flex-col gap-3">
          <CardTitle>Export your data</CardTitle>
          <p className="m-0 text-body">Download every customer with orders, totals and follow-up dates. Opens in Excel. Exports are recorded in the access log.</p>
          <div><a href="/export/customers" className={buttonClass("secondary")}>Download customers (CSV)</a></div>
        </Card>
      </div>
      <Card className="flex flex-col gap-3">
        <CardTitle>Access log</CardTitle>
        <TableBox minWidth={560} className="max-h-[420px]">
          <thead><tr><th>When</th><th>Who</th><th>What</th><th>Detail</th></tr></thead>
          <tbody>
            {log.map((l) => (
              <tr key={l.id}><td>{dateTime(l.createdAt)}</td><td>{l.userId ? who.get(l.userId) ?? "Removed user" : "–"}</td><td>{ACTION_LABEL[l.action] ?? l.action.replace(/_/g, " ")}</td><td>{l.detail ?? ""}</td></tr>
            ))}
          </tbody>
        </TableBox>
      </Card>
    </>
  );
}
