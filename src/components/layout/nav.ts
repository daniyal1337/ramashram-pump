import {
  BarChart3,
  Banknote,
  Boxes,
  CalendarClock,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  Fuel,
  Gauge,
  LayoutDashboard,
  Receipt,
  Settings,
  Smartphone,
  Truck,
  Upload,
  UserCog,
  Users,
  UsersRound,
  Droplets,
  FileText,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/data/types";

export interface NavItem {
  key: string;
  label: string;
  short: string;
  to: string;
  icon: LucideIcon;
  group: "Operations" | "Money" | "People" | "Insights" | "Admin";
  roles: Role[];
}

const ALL: Role[] = ["owner", "manager", "cashier", "ca"];

export const NAV: NavItem[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    short: "Home",
    to: "/",
    icon: LayoutDashboard,
    group: "Operations",
    roles: ALL,
  },
  {
    key: "stock",
    label: "Stock & Tanks",
    short: "Stock",
    to: "/stock",
    icon: Droplets,
    group: "Operations",
    roles: ["owner", "manager"],
  },
  {
    key: "pumps",
    label: "Pump Stations",
    short: "Pumps",
    to: "/pumps",
    icon: Fuel,
    group: "Operations",
    roles: ["owner", "manager"],
  },
  {
    key: "assign",
    label: "Assign CA",
    short: "Assign",
    to: "/assign",
    icon: UserCog,
    group: "Operations",
    roles: ["owner", "manager"],
  },
  {
    key: "sales",
    label: "Day Sales",
    short: "Sales",
    to: "/sales",
    icon: Gauge,
    group: "Operations",
    roles: ALL,
  },
  {
    key: "cash",
    label: "Cash & Deposits",
    short: "Cash",
    to: "/cash",
    icon: Banknote,
    group: "Money",
    roles: ["owner", "cashier", "ca"],
  },
  {
    key: "digital",
    label: "Digital Payments",
    short: "Digital",
    to: "/digital-payments",
    icon: Smartphone,
    group: "Money",
    roles: ["owner", "manager", "cashier"],
  },
  {
    key: "credit",
    label: "Credit / Udhar",
    short: "Credit",
    to: "/credit",
    icon: CreditCard,
    group: "Money",
    roles: ["owner", "manager", "cashier"],
  },
  {
    key: "expenses",
    label: "Expenses",
    short: "Expenses",
    to: "/expenses",
    icon: Receipt,
    group: "Money",
    roles: ["owner", "manager", "cashier"],
  },
  {
    key: "purchases",
    label: "Purchases & Suppliers",
    short: "Purchases",
    to: "/purchases",
    icon: Truck,
    group: "Money",
    roles: ["owner", "manager"],
  },
  {
    key: "ca",
    label: "CA Members",
    short: "CAs",
    to: "/ca",
    icon: UsersRound,
    group: "People",
    roles: ["owner", "manager", "ca"],
  },
  {
    key: "employees",
    label: "Employees & Salary",
    short: "Staff",
    to: "/employees",
    icon: Users,
    group: "People",
    roles: ["owner"],
  },
  {
    key: "daily-sheet",
    label: "Daily Sheet",
    short: "Sheet",
    to: "/daily-sheet",
    icon: FileSpreadsheet,
    group: "Insights",
    roles: ["owner", "manager", "cashier"],
  },
  {
    key: "reports",
    label: "Reports",
    short: "Reports",
    to: "/reports",
    icon: FileText,
    group: "Insights",
    roles: ["owner", "manager", "cashier"],
  },
  {
    key: "analytics",
    label: "Sales Analytics",
    short: "Analytics",
    to: "/analytics",
    icon: BarChart3,
    group: "Insights",
    roles: ["owner", "manager"],
  },
  {
    key: "reminders",
    label: "Reminders",
    short: "Reminders",
    to: "/reminders",
    icon: CalendarClock,
    group: "Admin",
    roles: ["owner", "manager", "cashier"],
  },
  {
    key: "tasks",
    label: "Daily Tasks",
    short: "Tasks",
    to: "/tasks",
    icon: ClipboardCheck,
    group: "Admin",
    roles: ALL,
  },
  {
    key: "upload",
    label: "Upload Data",
    short: "Upload",
    to: "/upload",
    icon: Upload,
    group: "Admin",
    roles: ["owner", "manager"],
  },
  {
    key: "settings",
    label: "Settings",
    short: "Settings",
    to: "/settings",
    icon: Settings,
    group: "Admin",
    roles: ["owner"],
  },
];

export const GROUPS: NavItem["group"][] = ["Operations", "Money", "People", "Insights", "Admin"];

export function navFor(role: Role): NavItem[] {
  return NAV.filter((n) => n.roles.includes(role));
}

/** Module that owns a pathname ("/stock/ms1" -> stock). */
export function moduleFor(pathname: string): NavItem | undefined {
  if (pathname === "/" || pathname === "") return NAV[0];
  const seg = `/${pathname.split("/")[1] ?? ""}`;
  return NAV.find((n) => n.to === seg);
}

export function canAccess(role: Role, pathname: string, caSelfId: string): boolean {
  if (pathname === "/more") return true;
  const m = moduleFor(pathname);
  if (!m) return true;
  if (!m.roles.includes(role)) return false;
  // A CA may only open their own profile.
  if (role === "ca" && m.key === "ca") return pathname === `/ca/${caSelfId}`;
  return true;
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  cashier: "Cashier",
  ca: "CA",
};

export const BOTTOM_NAV: Record<Role, string[]> = {
  owner: ["dashboard", "stock", "pumps", "sales"],
  manager: ["dashboard", "stock", "pumps", "sales"],
  cashier: ["dashboard", "cash", "sales", "credit"],
  ca: ["dashboard", "sales", "cash", "tasks"],
};

export { Boxes };
