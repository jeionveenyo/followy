import { can } from "@followy/auth";
import { PERMISSIONS } from "@followy/core";
import { listCustomers, PAGE_SIZE } from "@/lib/data/customers";
import { vendorContext } from "@/lib/session";
import { CustomersView } from "@/components/customers-view";

export const metadata = { title: "Customers" };

type Search = { q?: string; today?: string; priority?: string; rate?: string; seg?: string; orders?: string; division?: string; page?: string };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { db, user, vendor } = await vendorContext();
  const filters = {
    q: sp.q ?? "",
    today: sp.today === "1",
    priority: sp.priority ?? "",
    rate: sp.rate ?? "",
    seg: sp.seg ?? "",
    orders: /^\d{1,6}$/.test(sp.orders ?? "") ? String(Number(sp.orders)) : "",
    division: sp.division ?? "",
  };
  const [data, levels, couriers, agents] = await Promise.all([
    listCustomers({ ...filters, priority: filters.priority || undefined, rate: filters.rate || undefined, seg: filters.seg || undefined, orders: filters.orders ? Number(filters.orders) : undefined, division: filters.division || undefined, page: sp.page ? Number(sp.page) : 1 }),
    db.priorityLevel.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, isDefault: true } }),
    db.courier.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.user.findMany({ where: { role: "AGENT", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, _count: { select: { customersAssigned: true } } } }),
  ]);

  return (
    <CustomersView
      rows={data.customers}
      total={data.total}
      totalAll={data.totalAll}
      page={data.page}
      pages={Math.max(1, Math.ceil(data.total / PAGE_SIZE))}
      todayCount={data.todayCount}
      pool={data.pool}
      orderCounts={data.orderCounts}
      levels={levels}
      couriers={couriers}
      agents={agents.map((a) => ({ id: a.id, name: a.name, assigned: a._count.customersAssigned }))}
      canAssign={can(user, PERMISSIONS.assign)}
      canExport={can(user, PERMISSIONS.export)}
      isAdmin={user.role === "VENDOR_ADMIN"}
      vendorName={vendor.name}
      filters={filters}
    />
  );
}
