import {
  Activity,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  CreditCard,
  Heart,
  Inbox,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Users,
  WalletCards,
} from "lucide-react";

export const DASHBOARD_HOME_PATHS = {
  PATIENT: "/dashboard/patient",
  OPERATOR: "/dashboard/operator",
  ADMIN: "/dashboard/admin",
} as const;

export type DashboardRole = keyof typeof DASHBOARD_HOME_PATHS;

export const DASHBOARD_NAVIGATION = {
  PATIENT: [
    { label: "Overview", href: "/dashboard/patient", Icon: LayoutDashboard },
    {
      label: "My Appointments",
      href: "/dashboard/patient/appointments",
      Icon: CalendarDays,
    },
    {
      label: "Payment History",
      href: "/dashboard/patient/payments",
      Icon: WalletCards,
    },
    {
      label: "Saved Specialists",
      href: "/dashboard/patient/wishlist",
      Icon: Heart,
    },
    {
      label: "AI Health Assistant",
      href: "/dashboard/patient/ai-assistant",
      Icon: Activity,
    },
    {
      label: "Profile Settings",
      href: "/dashboard/patient/settings",
      Icon: Settings,
    },
  ],
  OPERATOR: [
    { label: "Overview", href: "/dashboard/operator", Icon: LayoutDashboard },
    { label: "Patient Queue", href: "/dashboard/operator/queue", Icon: Users },
    {
      label: "Slot Management",
      href: "/dashboard/operator/slots",
      Icon: CalendarDays,
    },
    {
      label: "Analytics",
      href: "/dashboard/operator/analytics",
      Icon: ChartNoAxesCombined,
    },
    {
      label: "Profile Settings",
      href: "/dashboard/operator/profile",
      Icon: Settings,
    },
  ],
  ADMIN: [
    {
      label: "Overview & Revenue",
      href: "/dashboard/admin",
      Icon: LayoutDashboard,
    },
    {
      label: "User Management",
      href: "/dashboard/admin/users",
      Icon: Users,
    },
    {
      label: "Doctor Verification",
      href: "/dashboard/admin/doctors",
      Icon: ShieldCheck,
    },
    {
      label: "Clinics & Departments",
      href: "/dashboard/admin/departments",
      Icon: Building2,
    },
    {
      label: "Transaction Audit",
      href: "/dashboard/admin/transactions",
      Icon: CreditCard,
    },
    { label: "Ticket Inbox", href: "/dashboard/admin/tickets", Icon: Inbox },
    {
      label: "Profile & System Settings",
      href: "/dashboard/admin/settings",
      Icon: Settings,
    },
  ],
} satisfies Record<
  DashboardRole,
  Array<{ label: string; href: string; Icon: typeof LayoutDashboard }>
>;

const legacyPathMappings = [
  { legacy: "/patient/appointments", canonical: "/dashboard/patient/appointments" },
  { legacy: "/patient/profile", canonical: "/dashboard/patient/profile" },
  { legacy: "/patient/settings", canonical: "/dashboard/patient/settings" },
  { legacy: "/patient/history", canonical: "/dashboard/patient/payments" },
  { legacy: "/patient/ai-assistant", canonical: "/dashboard/patient/ai-assistant" },
  { legacy: "/operator/patients", canonical: "/dashboard/operator/queue" },
  { legacy: "/operator/queue", canonical: "/dashboard/operator/queue" },
  { legacy: "/operator/slots", canonical: "/dashboard/operator/slots" },
  { legacy: "/operator/analytics", canonical: "/dashboard/operator/analytics" },
  { legacy: "/operator/profile", canonical: "/dashboard/operator/profile" },
  { legacy: "/admin/analytics", canonical: "/dashboard/admin/analytics" },
  { legacy: "/admin/doctors", canonical: "/dashboard/admin/doctors" },
  { legacy: "/admin/transactions", canonical: "/dashboard/admin/transactions" },
  { legacy: "/admin/tickets", canonical: "/dashboard/admin/tickets" },
  { legacy: "/admin/users", canonical: "/dashboard/admin/users" },
  { legacy: "/patient", canonical: DASHBOARD_HOME_PATHS.PATIENT },
  { legacy: "/operator", canonical: DASHBOARD_HOME_PATHS.OPERATOR },
  { legacy: "/admin", canonical: DASHBOARD_HOME_PATHS.ADMIN },
] as const;

export function isDashboardRole(role: unknown): role is DashboardRole {
  return role === "PATIENT" || role === "OPERATOR" || role === "ADMIN";
}

export function getDashboardHomePath(role: unknown) {
  return isDashboardRole(role) ? DASHBOARD_HOME_PATHS[role] : null;
}

export function getCanonicalDashboardPath(pathname: string) {
  const mapping = legacyPathMappings.find(
    ({ legacy }) => pathname === legacy || pathname.startsWith(`${legacy}/`),
  );

  return mapping
    ? `${mapping.canonical}${pathname.slice(mapping.legacy.length)}`
    : pathname;
}

export function getRoleForDashboardPath(pathname: string) {
  const canonicalPath = getCanonicalDashboardPath(pathname);

  for (const role of Object.keys(DASHBOARD_HOME_PATHS) as DashboardRole[]) {
    const homePath = DASHBOARD_HOME_PATHS[role];
    if (canonicalPath === homePath || canonicalPath.startsWith(`${homePath}/`)) {
      return role;
    }
  }

  return null;
}
