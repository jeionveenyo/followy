import { AppShell, type NavItem } from "@followy/ui";
import { loadContext } from "@/lib/session";
import { signOut } from "./actions";

/** Everything inside (panel) needs a signed-in brand admin or agent. */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { user, vendor } = await loadContext();
  const isAdmin = user.role === "VENDOR_ADMIN";

  const nav: NavItem[] = isAdmin
    ? [
        { href: "/", label: "Dashboard", icon: "dashboard" },
        { href: "/customers", label: "Customers", icon: "customers" },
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
      {children}
    </AppShell>
  );
}
