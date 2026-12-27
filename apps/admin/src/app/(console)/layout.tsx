import { AppShell, type NavItem } from "@followy/ui";
import { requireOwner } from "@/lib/session";
import { signOut } from "./actions";

const nav: NavItem[] = [
  { href: "/", label: "Overview", icon: "dashboard" },
  { href: "/vendors", label: "Vendors", icon: "vendors" },
  { href: "/couriers", label: "Courier data", icon: "couriers" },
  { href: "/invoices", label: "Invoices", icon: "invoices" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const owner = await requireOwner();
  return (
    <AppShell subtitle="Owner console" nav={nav} userLabel={`${owner.name} · Owner`} signOutAction={signOut}>
      {children}
    </AppShell>
  );
}
