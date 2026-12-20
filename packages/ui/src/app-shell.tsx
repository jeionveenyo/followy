"use client";
/**
 * Page frame for the vendor panel and owner console (UI canvas design):
 * - Desktop: dark side menu with icons and labels; ☰ collapses it to icons
 *   only (76px), and the choice is remembered in this browser.
 * - Phone: the menu sits on top as a bar; ☰ opens the links below it.
 * Content always uses the full width that's left.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "./cn.ts";
import { icons, type IconName } from "./icons.ts";
import { FollowyIcon, FollowyWordmark } from "./logo.tsx";

export type NavItem = { href: string; label: string; icon: IconName };

type Props = {
  /** Small line under the wordmark: the vendor's name or "Owner console". */
  subtitle: string;
  nav: NavItem[];
  userLabel: string;
  signOutAction: () => Promise<void>;
  children: ReactNode;
};

const STORAGE_KEY = "followy-nav";

export function AppShell({ subtitle, nav, userLabel, signOutAction, children }: Props) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => setCollapsed(localStorage.getItem(STORAGE_KEY) === "1"), []);
  useEffect(() => setMobileOpen(false), [pathname]);

  function toggle() {
    if (window.matchMedia("(max-width: 719px)").matches) return setMobileOpen((o) => !o);
    setCollapsed((c) => {
      localStorage.setItem(STORAGE_KEY, c ? "0" : "1");
      return !c;
    });
  }

  const MenuIcon = icons.menu;
  const LogoutIcon = icons.logout;

  return (
    <div className="flex min-h-screen w-full flex-col text-[14px] min-[720px]:flex-row">
      <nav
        aria-label="Main menu"
        className={cn(
          "flex flex-col gap-1.5 bg-ink px-4 py-3 text-[#E9E3D8] print:hidden min-[720px]:sticky min-[720px]:top-0 min-[720px]:h-screen min-[720px]:flex-none min-[720px]:self-start min-[720px]:overflow-y-auto min-[720px]:py-4",
          collapsed ? "min-[720px]:w-[76px] min-[720px]:px-4" : "min-[720px]:w-[240px] min-[720px]:px-3.5",
        )}
      >
        <div className={cn("flex items-center gap-2.5 min-[720px]:pb-3.5", collapsed && "min-[720px]:justify-center")}>
          <button
            type="button"
            onClick={toggle}
            aria-label="Menu"
            aria-expanded={!collapsed}
            title="Collapse or expand menu"
            className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-[10px] bg-ink-2 text-white"
          >
            <MenuIcon size={20} strokeWidth={2.2} />
          </button>
          <div className={cn("flex min-w-0 items-center gap-2.5", collapsed && "min-[720px]:hidden")}>
            <FollowyIcon size={36} />
            <div className="min-w-0">
              <FollowyWordmark height={19} color="#FFFFFF" />
              <div className="truncate text-xs text-slate-400">{subtitle}</div>
            </div>
          </div>
        </div>

        <div className={cn("flex-1 flex-col gap-1.5", mobileOpen ? "flex" : "hidden", "min-[720px]:flex")}>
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
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 py-[11px] no-underline",
                  collapsed && "min-[720px]:justify-center",
                  active ? "bg-ink-2 font-semibold text-white" : "text-[#CBD5E1] hover:bg-ink-2 hover:text-white",
                )}
              >
                <Icon size={20} className="flex-none" />
                <span className={cn(collapsed && "min-[720px]:hidden")}>{item.label}</span>
              </Link>
            );
          })}

          <div className="mt-auto flex flex-col gap-1.5 border-t border-ink-2 pt-3.5">
            <span className={cn("px-3 text-xs text-slate-400", collapsed && "min-[720px]:hidden")}>{userLabel}</span>
            <form action={signOutAction}>
              <button
                title="Log out"
                className={cn(
                  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-[11px] text-[#CBD5E1] hover:bg-ink-2 hover:text-white",
                  collapsed && "min-[720px]:justify-center",
                )}
              >
                <LogoutIcon size={20} />
                <span className={cn(collapsed && "min-[720px]:hidden")}>Log out</span>
              </button>
            </form>
          </div>
        </div>
      </nav>

      <main className="flex min-w-0 flex-1 flex-col gap-5 p-4 min-[720px]:p-6">{children}</main>
    </div>
  );
}
