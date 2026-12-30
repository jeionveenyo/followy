import { notFound } from "next/navigation";
import { can, customerEmailReady } from "@followy/auth";
import { customerLabel, PERMISSIONS } from "@followy/core";
import { getCustomerProfile } from "@/lib/data/customers";
import { vendorContext } from "@/lib/session";
import { CustomerProfileView } from "@/components/customer-profile";

export const metadata = { title: "Customer profile" };

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ merged?: string }> }) {
  const [{ id }, { merged }] = await Promise.all([params, searchParams]);
  const { db, user } = await vendorContext();
  const [c, levels, couriers, agents, emailReady] = await Promise.all([
    getCustomerProfile(id),
    db.priorityLevel.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.courier.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.user.findMany({ where: { role: "AGENT", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    customerEmailReady(),
  ]);
  if (!c) notFound();
  return (
    <CustomerProfileView
      c={{ ...c, label: customerLabel(c.number) }}
      levels={levels}
      couriers={couriers}
      agents={agents}
      canAssign={can(user, PERMISSIONS.assign)}
      canDelete={can(user, PERMISSIONS.delete)}
      emailReady={emailReady}
      merged={merged === "1"}
    />
  );
}
