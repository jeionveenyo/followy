import { AppShell, type NavItem } from "@followy/ui";
import { requireUser } from "@/lib/session";
import { signOut } from "./actions";

/** Everything inside (panel) needs a signed-in brand admin or agent. */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const isAdmin = user.role === "VENDOR_ADMIN";

  const nav: NavItem[] = [
    { href: "/", label: "Dashboard", icon: "dashboard" },
    { href: "/customers", label: "Customers", icon: "customers" },
    ...(isAdmin
      ? ([
          { href: "/agents", label: "Agents", icon: "agents" },
          { href: "/reports", label: "Reports", icon: "reports" },
          { href: "/billing", label: "Billing", icon: "billing" },
          { href: "/settings", label: "Settings", icon: "settings" },
        ] satisfies NavItem[])
      : []),
  ];

  return (
    <AppShell
      brand="followy"
      nav={nav}
      userLabel={`${user.name} · ${isAdmin ? "Brand admin" : "Agent"} · ${user.vendorName}`}
      signOutAction={signOut}
    >
      {children}
    </AppShell>
  );
}
