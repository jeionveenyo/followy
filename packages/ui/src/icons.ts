/**
 * Icons used in menus. Menus are built on the server, and components can't be
 * sent to the browser, so menus refer to icons by these names.
 */
import {
  BarChart3, Building2, CreditCard, FileText, Headphones, LayoutDashboard, LogOut, Menu, Settings2, Truck, Users,
} from "lucide-react";

export const icons = {
  dashboard: LayoutDashboard,
  customers: Users,
  agents: Headphones,
  couriers: Truck,
  reports: BarChart3,
  billing: CreditCard,
  settings: Settings2,
  vendors: Building2,
  invoices: FileText,
  logout: LogOut,
  menu: Menu,
} as const;

export type IconName = keyof typeof icons;
