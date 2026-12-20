"use client";
/**
 * Page frame for the vendor panel and owner console: side menu + content.
 * - Desktop: menu with icons and labels; the ☰ button collapses it to icons
 *   only, and the choice is remembered in this browser.
 * - Phone: the menu is hidden and opens as a drawer from the ☰ button.
 * Content always uses the full width that's left.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "./cn.ts";
import { icons, type IconName } from "./icons.ts";

export type NavItem = { href: string; label: string; icon: IconName };

type Props = {
  brand: string;
  nav: NavItem[];
  userLabel: string;
  signOutAction: () => Promise<void>;
  children: ReactNode;
};

const STORAGE_KEY = "followy.menuCollapsed";

export function AppShell({ brand, nav, userLabel, signOutAction, children }: Props) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => setCollapsed(localStorage.getItem(STORAGE_KEY) === "1"), []);
  useEffect(() => setDrawerOpen(false), [pathname]);

  function toggle() {
    if (window.matchMedia("(max-width: 767px)").matches) return setDrawerOpen((o) => !o);
    setCollapsed((c) => {
      localStorage.setItem(STORAGE_KEY, c ? "0" : "1");
      return !c;
    });
  }

  const MenuIcon = icons.menu;
  const LogoutIcon = icons.logout;
  const showText = !collapsed || drawerOpen;

  return (
    <div className="flex min-h-screen w-full">
      {drawerOpen && <div className="fixed inset-0 z-30 bg-ink/40 md:hidden" onClick={() => setDrawerOpen(false)} />}

      <nav
        aria-label="Main menu"
        className={cn(
          "z-40 flex flex-col gap-1 bg-ink p-3 text-[#E9E3D8] transition-[width] duration-150",
          "fixed inset-y-0 left-0 w-64 md:sticky md:top-0 md:h-screen",
          drawerOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          collapsed ? "md:w-[68px]" : "md:w-60",
        )}
      >
        <div className={cn("flex items-center gap-2.5 pb-3", !showText && "justify-center")}>
          <button
            onClick={toggle}
            aria-label="Collapse or expand menu"
            className="flex size-11 flex-none items-center justify-center rounded-lg bg-ink-2 text-white"
          >
            <MenuIcon size={20} />
          </button>
          {showText && <span className="text-lg font-extrabold text-white">{brand}</span>}
        </div>

        {nav.map((item) => {
          const Icon = icons[item.icon];
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 font-medium",
                !showText && "justify-center",
                active ? "bg-teal text-white" : "text-[#CBD5E1] hover:bg-ink-2",
              )}
            >
              <Icon size={20} className="flex-none" />
              {showText && item.label}
            </Link>
          );
        })}

        <div className="mt-auto flex flex-col gap-1 border-t border-ink-2 pt-3">
          {showText && <span className="px-3 text-xs text-slate-400">{userLabel}</span>}
          <form action={signOutAction}>
            <button
              title="Log out"
              className={cn(
                "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[#CBD5E1] hover:bg-ink-2",
                !showText && "justify-center",
              )}
            >
              <LogoutIcon size={20} />
              {showText && "Log out"}
            </button>
          </form>
        </div>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-line bg-white px-4 py-2 md:hidden">
          <button onClick={toggle} aria-label="Open menu" className="flex size-11 items-center justify-center rounded-lg bg-ink text-white">
            <MenuIcon size={20} />
          </button>
          <span className="font-extrabold">{brand}</span>
        </div>
        <main className="flex min-w-0 flex-1 flex-col gap-5 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
