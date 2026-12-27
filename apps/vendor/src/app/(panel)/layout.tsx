import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell, Notice, shortDate, taka, type NavItem } from "@followy/ui";
import { closedPage, loadContext } from "@/lib/session";
import { signOut } from "./actions";

/** Everything inside (panel) needs a signed-in brand admin or agent. */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { user, vendor, db } = await loadContext();
  const closed = closedPage(vendor.status);
  if (closed) redirect(closed);
  const isAdmin = user.role === "VENDOR_ADMIN";
  const banner = isAdmin ? await billingBanner(db, vendor) : null;

  const nav: NavItem[] = isAdmin
    ? [
        { href: "/", label: "Dashboard", icon: "dashboard" },
        { href: "/customers", label: "Customers", icon: "customers" },
        { href: "/couriers", label: "Courier data", icon: "couriers" },
        { href: "/agents", label: "Agents", icon: "agents" },
        { href: "/reports", label: "Reports", icon: "reports" },
        { href: "/billing", label: "Billing", icon: "billing" },
        { href: "/settings", label: "Settings", icon: "settings" },
      ]
    : [
        { href: "/", label: "Dashboard", icon: "dashboard" },
        { href: "/customers", label: "Customers", icon: "customers" },
        { href: "/settings", label: "My account", icon: "settings" },
      ];

  return (
    <AppShell subtitle={vendor.name} nav={nav} userLabel={`${user.name} · ${isAdmin ? "Vendor admin" : "Agent"}`} signOutAction={signOut}>
      {banner}
      {children}
    </AppShell>
  );
}

type Ctx = Awaited<ReturnType<typeof loadContext>>;

/** Reminder at the top of every admin page: trial ending soon, or an invoice to pay. */
async function billingBanner(db: Ctx["db"], vendor: Ctx["vendor"]) {
  const now = Date.now();
  const open = await db.invoice.findMany({ where: { status: { in: ["DUE", "OVERDUE"] } }, orderBy: { dueAt: "asc" } });
  if (open.length) {
    const waiting = await db.paymentSubmission.count({ where: { invoiceId: { in: open.map((i) => i.id) }, status: "SUBMITTED" } });
    if (waiting >= open.length) return null;
    const total = open.reduce((s, i) => s + i.total, 0);
    const late = open.some((i) => i.status === "OVERDUE");
    return (
      <Notice tone={late ? "error" : "warning"} className="print:hidden">
        {late ? `Payment overdue: ${taka(total)}. Pay now to keep using Followy.` : `Invoice ${open[0]!.number} for ${taka(total)} is due by ${shortDate(open[0]!.dueAt)}.`}{" "}
        <Link href="/billing" className="font-semibold underline">Pay by bank transfer</Link>
      </Notice>
    );
  }
  if (vendor.status === "TRIAL" && vendor.trialEndsAt && vendor.trialEndsAt.getTime() - now < 3 * 86_400_000 && vendor.trialEndsAt.getTime() > now) {
    return <Notice tone="info" className="print:hidden">Your free trial ends on {shortDate(vendor.trialEndsAt)}. Your first invoice comes then. <Link href="/billing" className="font-semibold underline">See billing</Link></Notice>;
  }
  return null;
}
